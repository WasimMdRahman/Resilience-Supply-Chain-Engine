"""What-If Damage Simulator & Ranked Action Playbook Optimizer."""

from datetime import datetime, timedelta, timezone
import json
from sqlalchemy.orm import Session

from .ml_service import CATEGORY_LABELS, ml_service
from .models import DisruptionAlert, Product, ShippingRoute, SimulationRun, Supplier, User
from .schemas import SimulationRequest


def run_simulation(db: Session, user: User, req: SimulationRequest) -> SimulationRun:
    suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
    routes = db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).all()
    products = db.query(Product).filter(Product.user_id == user.id).all()

    if not products or not suppliers:
        raise ValueError("Your store has no products or suppliers yet. Load the Demo Store or upload a CSV first.")

    supplier_by_id = {s.id: s for s in suppliers}
    route_by_supplier = {r.supplier_id: r for r in routes}

    # If triggered from a live alert, pull alert details
    alert = None
    if req.alert_id:
        alert = (
            db.query(DisruptionAlert)
            .filter(DisruptionAlert.id == req.alert_id, DisruptionAlert.user_id == user.id)
            .first()
        )
        if alert:
            req.disruption_category = alert.category
            req.affected_region = alert.region
            req.severity = float(alert.severity)

    region_q = req.affected_region.strip().lower()

    # Find matching suppliers (or all suppliers if "all" / global)
    affected_supplier_ids = set()
    for s in suppliers:
        if (
            region_q in ("all", "global", "")
            or region_q in s.city.lower()
            or region_q in s.country.lower()
            or region_q in s.port_name.lower()
            or region_q in s.name.lower()
        ):
            affected_supplier_ids.add(s.id)

    # Fallback: if no direct name match, match primary suppliers so What-If always gives useful feedback
    if not affected_supplier_ids:
        affected_supplier_ids = {s.id for s in suppliers if not s.is_backup} or {s.id for s in suppliers}

    today = datetime.now(timezone.utc).date()
    sku_results = []
    total_rev_risk = 0.0
    total_profit_risk = 0.0
    weighted_delays = []
    top_explanations = []

    for p in products:
        if p.primary_supplier_id not in affected_supplier_ids:
            continue

        sup = supplier_by_id.get(p.primary_supplier_id)
        route = route_by_supplier.get(p.primary_supplier_id)
        if not sup:
            continue

        cong = route.congestion_index if route else 40.0
        transit = route.transit_days if route else 20
        is_sea = (route.transport_mode.lower() == "sea") if route else True

        ml_out = ml_service.predict_delay_with_explanation(
            severity=req.severity,
            port_congestion_index=cong,
            supplier_reliability=sup.reliability_score,
            base_lead_time_days=sup.lead_time_days,
            base_transit_days=transit,
            is_sea_freight=is_sea,
            disruption_category=req.disruption_category,
            demand_multiplier=req.demand_multiplier,
        )

        predicted_delay = round(ml_out["predicted_delay_days"] + req.extra_manual_delay_days, 1)
        weighted_delays.append(predicted_delay)
        if not top_explanations:
            top_explanations = ml_out["explanations"]

        effective_daily_sales = p.daily_sales_rate * req.demand_multiplier
        days_of_stock = p.current_stock / max(0.1, effective_daily_sales)

        # Normal replenishment window vs delayed arrival
        # Assume next shipment was timed to arrive near safety_stock_days buffer
        buffer_days = max(0.0, days_of_stock - (p.safety_stock_days * 0.65))
        stockout_days = max(0.0, round(predicted_delay - max(0.0, buffer_days - 4.0), 1))

        # Ensure high-severity disruptions on low-stock SKUs reflect realistic exposure
        if days_of_stock < predicted_delay + 4:
            stockout_days = max(stockout_days, round((predicted_delay + 4) - days_of_stock, 1))

        stockout_date = (today + timedelta(days=int(max(1, round(days_of_stock))))).isoformat()
        lost_units = int(round(stockout_days * effective_daily_sales))
        unit_margin = max(1.0, p.selling_price - p.unit_cost)
        rev_at_risk = round(lost_units * p.selling_price, 2)
        profit_at_risk = round(lost_units * unit_margin, 2)

        total_rev_risk += rev_at_risk
        total_profit_risk += profit_at_risk

        backup_sup = supplier_by_id.get(p.backup_supplier_id) if p.backup_supplier_id else None

        sku_results.append({
            "product_id": p.id,
            "sku": p.sku,
            "name": p.name,
            "supplier_name": sup.name,
            "port_name": sup.port_name,
            "current_stock": p.current_stock,
            "effective_daily_sales": round(effective_daily_sales, 1),
            "days_of_stock_left": round(days_of_stock, 1),
            "predicted_delay_days": predicted_delay,
            "stockout_days": stockout_days,
            "stockout_date": stockout_date,
            "lost_units": lost_units,
            "revenue_at_risk": rev_at_risk,
            "profit_at_risk": profit_at_risk,
            "unit_cost": p.unit_cost,
            "selling_price": p.selling_price,
            "sea_freight_per_unit": route.sea_freight_cost_per_unit if route else 2.0,
            "air_freight_per_unit": route.air_freight_cost_per_unit if route else 7.5,
            "backup_supplier_name": backup_sup.name if backup_sup else None,
            "backup_cost_multiplier": backup_sup.unit_cost_multiplier if backup_sup else 1.15,
            "explanations": ml_out["explanations"],
        })

    sku_results.sort(key=lambda x: x["profit_at_risk"], reverse=True)
    avg_delay = round(sum(weighted_delays) / len(weighted_delays), 1) if weighted_delays else 0.0

    playbooks = _generate_ranked_playbooks(sku_results, avg_delay, total_profit_risk, total_rev_risk)

    cat_label = CATEGORY_LABELS.get(req.disruption_category, req.disruption_category)
    sim_name = req.name or (
        f"Alert: {alert.title[:60]}" if alert else f"What-If: {cat_label} in {req.affected_region}"
    )

    result_payload = {
        "affected_skus": sku_results,
        "ai_explanations": top_explanations,
        "playbooks": playbooks,
        "summary": {
            "category_label": cat_label,
            "affected_region": req.affected_region,
            "predicted_delay_days": avg_delay,
            "total_revenue_at_risk": round(total_rev_risk, 2),
            "total_profit_at_risk": round(total_profit_risk, 2),
            "affected_skus_count": len(sku_results),
        },
    }

    sim_run = SimulationRun(
        user_id=user.id,
        name=sim_name,
        trigger_type="live_alert" if alert else "what_if",
        alert_id=alert.id if alert else None,
        disruption_category=req.disruption_category,
        affected_region=req.affected_region,
        severity=req.severity,
        demand_multiplier=req.demand_multiplier,
        predicted_delay_days=avg_delay,
        total_revenue_at_risk=round(total_rev_risk, 2),
        total_profit_at_risk=round(total_profit_risk, 2),
        affected_skus_count=len(sku_results),
        result_json=json.dumps(result_payload),
    )
    db.add(sim_run)
    db.commit()
    db.refresh(sim_run)
    return sim_run


def _generate_ranked_playbooks(sku_results: list[dict], avg_delay: float, total_profit_risk: float, total_rev_risk: float) -> list[dict]:
    """Deterministic multi-objective optimizer comparing 4 concrete D2C response strategies."""
    if not sku_results:
        return []

    at_risk_skus = [s for s in sku_results if s["lost_units"] > 0] or sku_results[:2]
    top_skus = at_risk_skus[:3]
    total_lost_units = sum(max(20, s["lost_units"]) for s in top_skus)

    # Option 1: Air-Freight Urgent Bridge Stock
    air_extra_cost = round(
        sum(max(20, s["lost_units"]) * max(2.5, (s["air_freight_per_unit"] - s["sea_freight_per_unit"])) for s in top_skus),
        2,
    )
    air_days_saved = round(min(avg_delay, max(3.0, avg_delay * 0.82)), 1)
    air_profit_saved = round(total_profit_risk * 0.88, 2)
    air_net_benefit = round(air_profit_saved - air_extra_cost, 2)

    # Option 2: Split Order to Backup Factory
    backup_skus = [s for s in at_risk_skus if s["backup_supplier_name"]]
    backup_names = list({s["backup_supplier_name"] for s in backup_skus})
    backup_extra_cost = round(
        sum(max(20, s["lost_units"]) * s["unit_cost"] * max(0.06, s["backup_cost_multiplier"] - 1.0) for s in (backup_skus or top_skus)),
        2,
    )
    backup_days_saved = round(max(2.0, avg_delay * 0.62), 1)
    backup_profit_saved = round(total_profit_risk * (0.72 if backup_skus else 0.50), 2)
    backup_net_benefit = round(backup_profit_saved - backup_extra_cost, 2)

    # Option 3: Smart Demand Control (+8% Price / Trim Ad Spend)
    demand_extra_cost = 0.0
    demand_days_saved = round(max(1.5, avg_delay * 0.38), 1)
    demand_profit_saved = round(total_profit_risk * 0.44, 2)
    demand_net_benefit = round(demand_profit_saved - demand_extra_cost, 2)

    # Option 4: Hybrid — Air-Freight #1 Hero SKU + Backup Factory for Rest
    hero = top_skus[0]
    rest = top_skus[1:]
    hybrid_cost = round(
        max(20, hero["lost_units"]) * max(2.5, hero["air_freight_per_unit"] - hero["sea_freight_per_unit"])
        + sum(max(15, s["lost_units"]) * s["unit_cost"] * 0.10 for s in rest),
        2,
    )
    hybrid_days_saved = round(min(avg_delay, max(3.5, avg_delay * 0.78)), 1)
    hybrid_profit_saved = round(total_profit_risk * 0.82, 2)
    hybrid_net_benefit = round(hybrid_profit_saved - hybrid_cost, 2)

    sku_names_str = ", ".join(f"{s['name']} ({max(20, s['lost_units'])} units)" for s in top_skus[:2])

    candidates = [
        {
            "strategy_type": "air_freight_bridge",
            "title": "Air-Freight Urgent Bridge Stock",
            "tagline": "Fastest recovery — prevents almost all stockouts on top sellers.",
            "extra_cost": air_extra_cost,
            "days_saved": air_days_saved,
            "profit_protected": air_profit_saved,
            "net_value": air_net_benefit,
            "risk_level": "Low",
            "action_steps": [
                f"Book express air cargo for {total_lost_units} urgent bridge units covering: {sku_names_str}.",
                "Keep the rest of your bulk purchase order on standard ocean freight to protect margins.",
                "Alert your 3PL warehouse to prioritize inbound receiving for these air cartons on arrival.",
            ],
        },
        {
            "strategy_type": "hybrid_split",
            "title": "Hybrid: Air-Freight #1 Hero SKU + Backup Rest",
            "tagline": "Balanced cash outlay — protects your highest-margin product immediately.",
            "extra_cost": hybrid_cost,
            "days_saved": hybrid_days_saved,
            "profit_protected": hybrid_profit_saved,
            "net_value": hybrid_net_benefit,
            "risk_level": "Low",
            "action_steps": [
                f"Air-freight {max(20, hero['lost_units'])} units of your #1 profit driver: {hero['name']}.",
                f"Shift secondary SKUs to backup production ({', '.join(backup_names) if backup_names else 'secondary vendor'}).",
                "Hold 5% safety buffer on Shopify storefront until ocean shipment clears customs.",
            ],
        },
        {
            "strategy_type": "backup_supplier",
            "title": f"Shift 50% Order to Backup Factory ({backup_names[0] if backup_names else 'Secondary Hub'})",
            "tagline": "Lower freight cost — diversifies away from the disrupted port.",
            "extra_cost": backup_extra_cost,
            "days_saved": backup_days_saved,
            "profit_protected": backup_profit_saved,
            "net_value": backup_net_benefit,
            "risk_level": "Medium",
            "action_steps": [
                f"Issue split PO to {backup_names[0] if backup_names else 'your backup factory'} for 50% of affected SKU volume.",
                "Confirm alternative port departure schedule to bypass the congested terminal.",
                "Update expected restock dates on product pages if any 2–3 day gap remains.",
            ],
        },
        {
            "strategy_type": "demand_throttle",
            "title": "Zero-Cost Demand Control (+8% Price / Pause Low-ROAS Ads)",
            "tagline": "$0 extra shipping spend — stretches current stock runway safely.",
            "extra_cost": demand_extra_cost,
            "days_saved": demand_days_saved,
            "profit_protected": demand_profit_saved,
            "net_value": demand_net_benefit,
            "risk_level": "Medium",
            "action_steps": [
                f"Temporarily raise storefront price by 8% on {', '.join(s['sku'] for s in top_skus[:2])} to slow sell-through while boosting margin.",
                "Pause bottom-performing paid ad sets pointing to low-runway SKUs until restock arrives.",
                "Enable 'Back in Stock' email capture on any SKU dropping below 5 days of inventory.",
            ],
        },
    ]

    candidates.sort(key=lambda x: x["net_value"], reverse=True)
    for idx, c in enumerate(candidates, start=1):
        c["rank"] = idx
        c["recommended"] = idx == 1

    return candidates
