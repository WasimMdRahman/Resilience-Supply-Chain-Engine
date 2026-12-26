"""Digital Twin Supply Chain Graph & Single-Point-of-Failure Detector (NetworkX)."""

import networkx as nx
from sqlalchemy.orm import Session

from .models import DisruptionAlert, Product, ShippingRoute, Supplier, User

KNOWN_GEO_COORDS: dict[str, tuple[float, float]] = {
    # Major Ocean Ports
    "yantian port": (22.5700, 114.2700),
    "shanghai port": (31.3600, 121.6200),
    "ningbo port": (29.9300, 121.8500),
    "cat lai port": (10.7650, 106.7900),
    "chennai port": (13.0950, 80.2950),
    "nhava sheva port": (18.9500, 72.9500),
    "manzanillo port": (19.0540, -104.3188),
    "los angeles port": (33.7405, -118.2718),
    "long beach port": (33.7542, -118.2165),
    "newark port": (40.6895, -74.1490),
    "laredo hub": (27.5306, -99.4803),
    "rotterdam port": (51.9244, 4.4777),
    "singapore port": (1.2644, 103.8220),
    "kaohsiung port": (22.6163, 120.2833),
    # India Domestic Logistics Hubs & Warehouses
    "chennai logistics hub": (13.0827, 80.2707),
    "chennai": (13.0827, 80.2707),
    "tiruppur": (11.1085, 77.3411),
    "mumbai freight hub": (19.0760, 72.8777),
    "mumbai warehouse": (19.1136, 72.8697),
    "mumbai": (19.0760, 72.8777),
    "delhi ncr hub": (28.6139, 77.2090),
    "delhi ncr warehouse": (28.5355, 77.3910),
    "delhi": (28.6139, 77.2090),
    "noida": (28.5355, 77.3910),
    "gurugram": (28.4595, 77.0266),
    "bengaluru hub": (12.9716, 77.5946),
    "bengaluru warehouse": (13.0200, 77.6400),
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "hyderabad": (17.3850, 78.4867),
    "kolkata": (22.5726, 88.3639),
    "pune": (18.5204, 73.8567),
    "ahmedabad": (23.0225, 72.5714),
    "surat": (21.1702, 72.8311),
    "jaipur": (26.9124, 75.7873),
    "kochi": (9.9312, 76.2673),
    "nagpur rail hub": (21.1458, 79.0882),
    "nagpur": (21.1458, 79.0882),
    "ludhiana": (30.9010, 75.8573),
    "visakhapatnam": (17.6868, 83.2185),
    # US / Global Warehouses & Cities
    "los angeles 3pl hub": (34.0522, -118.2437),
    "new jersey 3pl hub": (40.7357, -74.1724),
    "us west fulfillment hub": (34.0522, -118.2437),
    "shopify main hub": (39.8283, -98.5795),
    "shenzhen": (22.5431, 114.0579),
    "china": (31.2304, 121.4737),
    "india": (20.5937, 78.9629),
    "ho chi minh city": (10.8231, 106.6297),
    "vietnam": (14.0583, 108.2772),
    "guadalajara": (20.6597, -103.3496),
    "mexico": (23.6345, -102.5528),
    "united states": (39.8283, -98.5795),
    "united kingdom": (54.5000, -2.5000),
    "germany": (51.1657, 10.4515),
    "london": (51.5072, -0.1276),
    "berlin": (52.5200, 13.4050),
    "dubai": (25.2048, 55.2708),
}

COUNTRY_VIEWPORTS: dict[str, dict] = {
    "india": {"center": [21.0, 78.9], "zoom": 5},
    "united states": {"center": [39.5, -98.35], "zoom": 4},
    "usa": {"center": [39.5, -98.35], "zoom": 4},
    "china": {"center": [33.0, 105.0], "zoom": 4},
    "vietnam": {"center": [15.9, 106.5], "zoom": 6},
    "mexico": {"center": [23.6, -102.5], "zoom": 5},
    "united kingdom": {"center": [54.2, -2.5], "zoom": 6},
    "germany": {"center": [51.2, 10.4], "zoom": 6},
    "japan": {"center": [36.2, 138.2], "zoom": 5},
    "uae": {"center": [24.4, 54.4], "zoom": 7},
}


def _lookup_geo(name: str, fallback: tuple[float, float] = (34.0522, -118.2437)) -> tuple[float, float]:
    key = (name or "").strip().lower()
    if key in KNOWN_GEO_COORDS:
        return KNOWN_GEO_COORDS[key]
    for k, coords in KNOWN_GEO_COORDS.items():
        if k in key or key in k:
            return coords
    return fallback


def build_supply_chain_graph(db: Session, user: User) -> dict:
    suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
    routes = db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).all()
    products = db.query(Product).filter(Product.user_id == user.id).all()
    alerts = (
        db.query(DisruptionAlert)
        .filter(DisruptionAlert.user_id == user.id, DisruptionAlert.is_active == True)
        .all()
    )

    op_scope = (getattr(user, "operation_scope", "global") or "global").lower()
    op_country = (getattr(user, "operation_country", None) or "").strip()

    # In Country-Wide Mode, filter supply chain view to suppliers/products/alerts in that country
    if op_scope == "country" and op_country:
        c_low = op_country.lower()
        country_suppliers = [s for s in suppliers if c_low in (s.country or "").lower()]
        country_sup_ids = {s.id for s in country_suppliers}
        suppliers = country_suppliers
        routes = [r for r in routes if r.supplier_id in country_sup_ids]
        products = [p for p in products if p.primary_supplier_id in country_sup_ids]
        country_cities = {(s.city or "").lower() for s in suppliers}
        country_ports = {(s.port_name or "").lower() for s in suppliers}
        alerts = [
            a for a in alerts
            if c_low in (a.region or "").lower()
            or (a.region or "").lower() in country_cities
            or (a.port_name or "").lower() in country_ports
        ]

    G = nx.DiGraph()
    route_by_supplier = {r.supplier_id: r for r in routes}
    supplier_by_id = {s.id: s for s in suppliers}

    # Map alerts to regions/ports
    alert_severity_by_key: dict[str, float] = {}
    for a in alerts:
        for key in [a.region, a.port_name]:
            if key:
                k = key.strip().lower()
                alert_severity_by_key[k] = max(alert_severity_by_key.get(k, 0.0), float(a.severity))

    def risk_level_from_score(score: float) -> str:
        if score >= 7.0:
            return "danger"
        if score >= 4.5:
            return "warning"
        return "safe"

    total_monthly_revenue = sum(p.daily_sales_rate * p.selling_price * 30.0 for p in products) or 1.0

    # Track revenue flowing through each port & supplier
    revenue_by_supplier: dict[int, float] = {}
    revenue_by_port: dict[str, float] = {}
    warehouses: dict[str, float] = {}

    for p in products:
        monthly_rev = p.daily_sales_rate * p.selling_price * 30.0
        revenue_by_supplier[p.primary_supplier_id] = revenue_by_supplier.get(p.primary_supplier_id, 0.0) + monthly_rev
        sup = supplier_by_id.get(p.primary_supplier_id)
        if sup:
            revenue_by_port[sup.port_name] = revenue_by_port.get(sup.port_name, 0.0) + monthly_rev
        warehouses[p.warehouse_name] = warehouses.get(p.warehouse_name, 0.0) + monthly_rev

    nodes = []
    edges = []

    # Column 1: Suppliers
    for idx, s in enumerate(suppliers):
        sev = max(
            alert_severity_by_key.get(s.city.lower(), 0.0),
            alert_severity_by_key.get(s.country.lower(), 0.0),
            alert_severity_by_key.get(s.port_name.lower(), 0.0),
        )
        status = risk_level_from_score(sev)
        rev_share = round((revenue_by_supplier.get(s.id, 0.0) / total_monthly_revenue) * 100.0, 1)
        node_id = f"supplier-{s.id}"
        G.add_node(node_id, kind="supplier", status=status)
        nodes.append({
            "id": node_id,
            "type": "supplier",
            "label": s.name,
            "subtitle": f"{s.city}, {s.country}" + (" (Backup)" if s.is_backup else ""),
            "status": status,
            "metrics": {
                "lead_time_days": s.lead_time_days,
                "reliability_score": s.reliability_score,
                "revenue_share_pct": rev_share,
                "is_backup": s.is_backup,
            },
            "position": {"x": 40, "y": 60 + idx * 145},
        })

    # Column 2: Ports / Routes
    unique_ports = []
    seen_ports = set()
    for s in suppliers:
        if s.port_name not in seen_ports:
            seen_ports.add(s.port_name)
            unique_ports.append(s.port_name)

    for idx, port_name in enumerate(unique_ports):
        sev = alert_severity_by_key.get(port_name.lower(), 0.0)
        matching_routes = [r for r in routes if r.origin_port == port_name]
        avg_cong = round(sum(r.congestion_index for r in matching_routes) / len(matching_routes), 1) if matching_routes else 30.0
        dest = matching_routes[0].destination_port if matching_routes else "US Port"
        status = risk_level_from_score(max(sev, 5.5 if avg_cong >= 60 else 0.0))
        rev_share = round((revenue_by_port.get(port_name, 0.0) / total_monthly_revenue) * 100.0, 1)
        node_id = f"port-{port_name}"
        G.add_node(node_id, kind="port", status=status)
        nodes.append({
            "id": node_id,
            "type": "port",
            "label": port_name,
            "subtitle": f"→ {dest}",
            "status": status,
            "metrics": {
                "congestion_index": avg_cong,
                "revenue_share_pct": rev_share,
            },
            "position": {"x": 380, "y": 75 + idx * 145},
        })

    # Connect Suppliers -> Ports
    for s in suppliers:
        r = route_by_supplier.get(s.id)
        sev = max(
            alert_severity_by_key.get(s.city.lower(), 0.0),
            alert_severity_by_key.get(s.port_name.lower(), 0.0),
        )
        edges.append({
            "id": f"e-sup-{s.id}-port",
            "source": f"supplier-{s.id}",
            "target": f"port-{s.port_name}",
            "label": f"{r.transit_days if r else 20}d {r.transport_mode if r else 'sea'}",
            "status": risk_level_from_score(sev),
            "animated": sev >= 6.5,
        })
        G.add_edge(f"supplier-{s.id}", f"port-{s.port_name}")

    # Column 3: Warehouses
    warehouse_list = list(warehouses.keys())
    for idx, wh in enumerate(warehouse_list):
        wh_products = [p for p in products if p.warehouse_name == wh]
        wh_sev = 0.0
        for p in wh_products:
            sup = supplier_by_id.get(p.primary_supplier_id)
            if sup:
                wh_sev = max(
                    wh_sev,
                    alert_severity_by_key.get(sup.city.lower(), 0.0),
                    alert_severity_by_key.get(sup.country.lower(), 0.0),
                    alert_severity_by_key.get(sup.port_name.lower(), 0.0),
                )
        status = risk_level_from_score(wh_sev)
        rev_share = round((warehouses[wh] / total_monthly_revenue) * 100.0, 1)
        node_id = f"warehouse-{wh}"
        G.add_node(node_id, kind="warehouse", status=status)
        nodes.append({
            "id": node_id,
            "type": "warehouse",
            "label": wh,
            "subtitle": f"{len(wh_products)} active SKUs",
            "status": status,
            "metrics": {
                "sku_count": len(wh_products),
                "revenue_share_pct": rev_share,
            },
            "position": {"x": 720, "y": 110 + idx * 180},
        })

    # Connect Ports -> Warehouses
    seen_port_wh = set()
    for p in products:
        sup = supplier_by_id.get(p.primary_supplier_id)
        if not sup:
            continue
        pair = (sup.port_name, p.warehouse_name)
        if pair in seen_port_wh:
            continue
        seen_port_wh.add(pair)
        sev = max(
            alert_severity_by_key.get(sup.port_name.lower(), 0.0),
            alert_severity_by_key.get(sup.country.lower(), 0.0),
        )
        edges.append({
            "id": f"e-port-{sup.port_name}-wh-{p.warehouse_name}",
            "source": f"port-{sup.port_name}",
            "target": f"warehouse-{p.warehouse_name}",
            "label": "freight",
            "status": risk_level_from_score(sev),
            "animated": sev >= 6.5,
        })
        G.add_edge(f"port-{sup.port_name}", f"warehouse-{p.warehouse_name}")

    # Column 4: Products (SKUs)
    for idx, p in enumerate(products):
        sup = supplier_by_id.get(p.primary_supplier_id)
        sev = 0.0
        if sup:
            sev = max(
                alert_severity_by_key.get(sup.city.lower(), 0.0),
                alert_severity_by_key.get(sup.country.lower(), 0.0),
                alert_severity_by_key.get(sup.port_name.lower(), 0.0),
            )
        days_of_stock = round(p.current_stock / max(0.1, p.daily_sales_rate), 1)
        if days_of_stock <= p.safety_stock_days + 4 and sev >= 5.0:
            status = "danger"
        elif days_of_stock <= p.safety_stock_days + 8 or sev >= 6.5:
            status = "warning"
        else:
            status = "safe"

        node_id = f"product-{p.id}"
        G.add_node(node_id, kind="product", status=status)
        nodes.append({
            "id": node_id,
            "type": "product",
            "label": p.name,
            "subtitle": f"{p.sku} • {days_of_stock}d stock left",
            "status": status,
            "metrics": {
                "sku": p.sku,
                "current_stock": p.current_stock,
                "daily_sales_rate": p.daily_sales_rate,
                "days_of_stock": days_of_stock,
                "monthly_revenue": round(p.daily_sales_rate * p.selling_price * 30.0, 2),
                "has_backup": p.backup_supplier_id is not None,
            },
            "position": {"x": 1060, "y": 40 + idx * 120},
        })
        edges.append({
            "id": f"e-wh-{p.warehouse_name}-prod-{p.id}",
            "source": f"warehouse-{p.warehouse_name}",
            "target": node_id,
            "label": f"{int(p.daily_sales_rate)}/day",
            "status": status,
            "animated": status == "danger",
        })
        G.add_edge(f"warehouse-{p.warehouse_name}", node_id)

    # Automatic Weak-Spot / Single-Point-of-Failure Warnings
    weak_spots = []
    for port_name, rev in sorted(revenue_by_port.items(), key=lambda x: x[1], reverse=True):
        pct = round((rev / total_monthly_revenue) * 100.0, 1)
        if pct >= 45.0:
            weak_spots.append({
                "level": "danger" if pct >= 60.0 else "warning",
                "title": f"Single Port Concentration: {port_name}",
                "detail": f"{pct}% of your monthly store revenue flows through {port_name}. Any jam here hits most of your catalog.",
            })

    no_backup_skus = [p for p in products if not p.backup_supplier_id]
    if no_backup_skus:
        weak_spots.append({
            "level": "warning",
            "title": f"{len(no_backup_skus)} Product(s) Missing a Backup Factory",
            "detail": f"Products without a backup supplier: {', '.join(p.sku for p in no_backup_skus[:4])}.",
        })

    low_runway = [p for p in products if (p.current_stock / max(0.1, p.daily_sales_rate)) < 16]
    if low_runway:
        weak_spots.append({
            "level": "danger",
            "title": f"{len(low_runway)} Product(s) Have Under 16 Days of Stock Left",
            "detail": f"Tight inventory runway on {', '.join(p.name for p in low_runway[:3])}. Even a 1-week shipping delay causes stockouts.",
        })

    # Build Geo World Map markers & shipping route lines
    geo_markers = []
    geo_routes = []
    port_coords_map: dict[str, tuple[float, float]] = {}

    for s in suppliers:
        sev = max(
            alert_severity_by_key.get(s.city.lower(), 0.0),
            alert_severity_by_key.get(s.country.lower(), 0.0),
            alert_severity_by_key.get(s.port_name.lower(), 0.0),
        )
        status = risk_level_from_score(sev)
        rev_share = round((revenue_by_supplier.get(s.id, 0.0) / total_monthly_revenue) * 100.0, 1)
        sup_lat, sup_lng = float(s.latitude), float(s.longitude)
        geo_markers.append({
            "id": f"geo-sup-{s.id}",
            "kind": "backup_factory" if s.is_backup else "factory",
            "label": s.name,
            "subtitle": f"{s.city}, {s.country}",
            "lat": sup_lat,
            "lng": sup_lng,
            "status": status,
            "details": f"Lead time: {s.lead_time_days}d • Reliability: {s.reliability_score}% • Revenue share: {rev_share}%",
        })

        # Offset origin port slightly if identical to factory coords so both markers stay visible
        p_lat, p_lng = _lookup_geo(s.port_name, fallback=(sup_lat + 0.35, sup_lng + 0.45))
        if abs(p_lat - sup_lat) < 0.15 and abs(p_lng - sup_lng) < 0.15:
            p_lat += 0.25
            p_lng += 0.35
        port_coords_map[s.port_name] = (p_lat, p_lng)

        geo_routes.append({
            "id": f"georoute-sup-port-{s.id}",
            "from": [sup_lat, sup_lng],
            "to": [p_lat, p_lng],
            "status": status,
            "label": f"{s.name} → {s.port_name}",
            "mode": "inland",
        })

    # Port markers + Port -> Destination Warehouse routes
    for port_name in unique_ports:
        p_lat, p_lng = port_coords_map.get(port_name, _lookup_geo(port_name))
        sev = alert_severity_by_key.get(port_name.lower(), 0.0)
        matching_routes = [r for r in routes if r.origin_port == port_name]
        avg_cong = round(sum(r.congestion_index for r in matching_routes) / len(matching_routes), 1) if matching_routes else 30.0
        dest = matching_routes[0].destination_port if matching_routes else "Los Angeles Port"
        status = risk_level_from_score(max(sev, 5.5 if avg_cong >= 60 else 0.0))
        rev_share = round((revenue_by_port.get(port_name, 0.0) / total_monthly_revenue) * 100.0, 1)
        geo_markers.append({
            "id": f"geo-port-{port_name}",
            "kind": "port",
            "label": port_name,
            "subtitle": f"Shipping to {dest}",
            "lat": p_lat,
            "lng": p_lng,
            "status": status,
            "details": f"Congestion: {avg_cong}% • Revenue flowing through port: {rev_share}%",
        })

    # Warehouse markers + Sea/Freight route lines
    wh_coords_map: dict[str, tuple[float, float]] = {}
    for idx, wh in enumerate(warehouse_list):
        w_lat, w_lng = _lookup_geo(wh, fallback=(34.0522 + idx * 3.0, -118.2437 + idx * 15.0))
        wh_coords_map[wh] = (w_lat, w_lng)
        wh_products = [p for p in products if p.warehouse_name == wh]
        rev_share = round((warehouses[wh] / total_monthly_revenue) * 100.0, 1)
        geo_markers.append({
            "id": f"geo-wh-{wh}",
            "kind": "warehouse",
            "label": wh,
            "subtitle": f"{len(wh_products)} active SKUs",
            "lat": w_lat,
            "lng": w_lng,
            "status": "safe",
            "details": f"Fulfillment hub handling {rev_share}% of monthly store revenue",
        })

    for port_name, wh in seen_port_wh:
        p_lat, p_lng = port_coords_map.get(port_name, _lookup_geo(port_name))
        w_lat, w_lng = wh_coords_map.get(wh, _lookup_geo(wh))
        sev = alert_severity_by_key.get(port_name.lower(), 0.0)
        geo_routes.append({
            "id": f"georoute-port-wh-{port_name}-{wh}",
            "from": [p_lat, p_lng],
            "to": [w_lat, w_lng],
            "status": risk_level_from_score(sev),
            "label": f"{port_name} → {wh}",
            "mode": "ocean",
        })

    # Active Disruption Alert markers
    for a in alerts:
        a_lat, a_lng = _lookup_geo(a.port_name or a.region, fallback=_lookup_geo(a.region))
        geo_markers.append({
            "id": f"geo-alert-{a.id}",
            "kind": "alert",
            "label": a.title,
            "subtitle": f"Alert • Severity {a.severity}/10 • {a.region}",
            "lat": a_lat + 0.55,
            "lng": a_lng - 0.55,
            "status": "danger" if a.severity >= 7.0 else "warning",
            "details": a.summary,
        })

    viewport = None
    if op_scope == "country" and op_country:
        viewport = COUNTRY_VIEWPORTS.get(op_country.lower())

    return {
        "nodes": nodes,
        "edges": edges,
        "weak_spots": weak_spots,
        "operation_scope": op_scope,
        "operation_country": op_country or None,
        "geo_map": {
            "markers": geo_markers,
            "routes": geo_routes,
            "viewport": viewport,
        },
        "stats": {
            "total_nodes": G.number_of_nodes(),
            "total_edges": G.number_of_edges(),
            "monthly_revenue": round(total_monthly_revenue, 2),
        },
    }
