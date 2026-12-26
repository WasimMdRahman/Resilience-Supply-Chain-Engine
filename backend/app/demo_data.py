"""1-Click Demo Store seeder: realistic D2C consumer electronics & lifestyle brand."""

from sqlalchemy.orm import Session
from .models import ApprovedPlaybook, DisruptionAlert, Product, ShippingRoute, SimulationRun, Supplier, User

DEMO_SUPPLIER_NAMES = {
    "Shenzhen Apex Electronics",
    "Saigon Precision Backup Mfg",
    "Tiruppur Loom & Pack Co.",
    "Guadalajara Nearshore Assembly",
}

DEMO_SKUS = {
    "AP-MAG-001",
    "AP-GAN-002",
    "AP-POD-003",
    "AP-SLG-004",
    "AP-MAT-005",
    "AP-STD-006",
}

DEMO_ALERT_TITLES = {
    "Typhoon warning & container yard slowdown at Yantian Port",
    "Proposed 15% electronics component tariff review on China exports",
    "Monsoon flooding slows highway freight into Chennai Port",
}


def clear_demo_data(db: Session, user: User) -> dict:
    """Clears only demo store records; never deletes real/actual user data."""
    demo_products = (
        db.query(Product)
        .filter(Product.user_id == user.id, Product.sku.in_(DEMO_SKUS))
        .all()
    )
    demo_suppliers = (
        db.query(Supplier)
        .filter(Supplier.user_id == user.id, Supplier.name.in_(DEMO_SUPPLIER_NAMES))
        .all()
    )
    demo_alerts = (
        db.query(DisruptionAlert)
        .filter(DisruptionAlert.user_id == user.id, DisruptionAlert.title.in_(DEMO_ALERT_TITLES))
        .all()
    )

    if not demo_products and not demo_suppliers and not demo_alerts:
        return {"cleared": False, "message": "No demo data found."}

    for p in demo_products:
        db.delete(p)
    db.flush()

    # Check if any non-demo (actual) products still reference a demo supplier
    remaining_products = db.query(Product).filter(Product.user_id == user.id).all()
    used_supplier_ids = set()
    for p in remaining_products:
        used_supplier_ids.add(p.primary_supplier_id)
        if p.backup_supplier_id:
            used_supplier_ids.add(p.backup_supplier_id)

    for s in demo_suppliers:
        if s.id not in used_supplier_ids:
            db.query(ShippingRoute).filter(
                ShippingRoute.user_id == user.id, ShippingRoute.supplier_id == s.id
            ).delete()
            db.delete(s)

    for a in demo_alerts:
        db.delete(a)

    # If no actual products remain, also clear demo simulations & approved playbooks
    if not remaining_products:
        db.query(ApprovedPlaybook).filter(ApprovedPlaybook.user_id == user.id).delete()
        db.query(SimulationRun).filter(SimulationRun.user_id == user.id).delete()
        if user.store_name == "AeroPeak D2C Gear":
            user.store_name = "My D2C Store"
            db.add(user)

    db.commit()
    return {
        "cleared": True,
        "message": "Demo data cleared. You can now upload your real store CSV or add products.",
    }


def seed_demo_store(db: Session, user: User) -> dict:
    # Clear existing store data for this user cleanly
    db.query(ApprovedPlaybook).filter(ApprovedPlaybook.user_id == user.id).delete()
    db.query(SimulationRun).filter(SimulationRun.user_id == user.id).delete()
    db.query(DisruptionAlert).filter(DisruptionAlert.user_id == user.id).delete()
    db.query(Product).filter(Product.user_id == user.id).delete()
    db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).delete()
    db.query(Supplier).filter(Supplier.user_id == user.id).delete()
    db.commit()

    user.store_name = "AeroPeak D2C Gear"
    db.add(user)

    # Suppliers (Primary + Backups across China, Vietnam, India, Mexico)
    s_shenzhen = Supplier(
        user_id=user.id,
        name="Shenzhen Apex Electronics",
        country="China",
        city="Shenzhen",
        port_name="Yantian Port",
        latitude=22.5431,
        longitude=114.0579,
        lead_time_days=16,
        reliability_score=84.0,
        is_backup=False,
        unit_cost_multiplier=1.0,
    )
    s_vietnam = Supplier(
        user_id=user.id,
        name="Saigon Precision Backup Mfg",
        country="Vietnam",
        city="Ho Chi Minh City",
        port_name="Cat Lai Port",
        latitude=10.8231,
        longitude=106.6297,
        lead_time_days=19,
        reliability_score=88.0,
        is_backup=True,
        unit_cost_multiplier=1.10,
    )
    s_tiruppur = Supplier(
        user_id=user.id,
        name="Tiruppur Loom & Pack Co.",
        country="India",
        city="Tiruppur",
        port_name="Chennai Port",
        latitude=11.1085,
        longitude=77.3411,
        lead_time_days=20,
        reliability_score=82.0,
        is_backup=False,
        unit_cost_multiplier=1.0,
    )
    s_guadalajara = Supplier(
        user_id=user.id,
        name="Guadalajara Nearshore Assembly",
        country="Mexico",
        city="Guadalajara",
        port_name="Manzanillo Port",
        latitude=20.6597,
        longitude=-103.3496,
        lead_time_days=9,
        reliability_score=91.0,
        is_backup=True,
        unit_cost_multiplier=1.18,
    )

    db.add_all([s_shenzhen, s_vietnam, s_tiruppur, s_guadalajara])
    db.flush()

    # Shipping Routes
    routes = [
        ShippingRoute(
            user_id=user.id,
            supplier_id=s_shenzhen.id,
            origin_port="Yantian Port",
            destination_port="Los Angeles Port",
            transport_mode="sea",
            transit_days=18,
            sea_freight_cost_per_unit=2.10,
            air_freight_cost_per_unit=7.80,
            congestion_index=62.0,
        ),
        ShippingRoute(
            user_id=user.id,
            supplier_id=s_vietnam.id,
            origin_port="Cat Lai Port",
            destination_port="Los Angeles Port",
            transport_mode="sea",
            transit_days=21,
            sea_freight_cost_per_unit=2.35,
            air_freight_cost_per_unit=8.20,
            congestion_index=34.0,
        ),
        ShippingRoute(
            user_id=user.id,
            supplier_id=s_tiruppur.id,
            origin_port="Chennai Port",
            destination_port="Newark Port",
            transport_mode="sea",
            transit_days=26,
            sea_freight_cost_per_unit=1.95,
            air_freight_cost_per_unit=6.90,
            congestion_index=41.0,
        ),
        ShippingRoute(
            user_id=user.id,
            supplier_id=s_guadalajara.id,
            origin_port="Manzanillo Port",
            destination_port="Laredo Hub",
            transport_mode="rail",
            transit_days=6,
            sea_freight_cost_per_unit=1.60,
            air_freight_cost_per_unit=4.50,
            congestion_index=22.0,
        ),
    ]
    db.add_all(routes)

    # Products (realistic Shopify D2C catalog with varying stock runways)
    products = [
        Product(
            user_id=user.id,
            sku="AP-MAG-001",
            name="MagSafe Carbon Pro Case",
            category="Phone Accessories",
            current_stock=620,
            daily_sales_rate=42.0,
            unit_cost=8.50,
            selling_price=44.00,
            safety_stock_days=10,
            primary_supplier_id=s_shenzhen.id,
            backup_supplier_id=s_vietnam.id,
            warehouse_name="Los Angeles 3PL Hub",
        ),
        Product(
            user_id=user.id,
            sku="AP-GAN-002",
            name="100W GaN Travel Charger",
            category="Power & Charging",
            current_stock=410,
            daily_sales_rate=31.0,
            unit_cost=16.00,
            selling_price=69.00,
            safety_stock_days=12,
            primary_supplier_id=s_shenzhen.id,
            backup_supplier_id=s_vietnam.id,
            warehouse_name="Los Angeles 3PL Hub",
        ),
        Product(
            user_id=user.id,
            sku="AP-POD-003",
            name="ANC Studio Earbuds V2",
            category="Audio",
            current_stock=340,
            daily_sales_rate=22.0,
            unit_cost=24.00,
            selling_price=119.00,
            safety_stock_days=14,
            primary_supplier_id=s_shenzhen.id,
            backup_supplier_id=s_guadalajara.id,
            warehouse_name="Los Angeles 3PL Hub",
        ),
        Product(
            user_id=user.id,
            sku="AP-SLG-004",
            name="Weatherproof Tech Sling Bag",
            category="Carry & Bags",
            current_stock=520,
            daily_sales_rate=18.0,
            unit_cost=14.50,
            selling_price=74.00,
            safety_stock_days=10,
            primary_supplier_id=s_tiruppur.id,
            backup_supplier_id=s_vietnam.id,
            warehouse_name="New Jersey 3PL Hub",
        ),
        Product(
            user_id=user.id,
            sku="AP-MAT-005",
            name="Merino Wool Desk Mat",
            category="Workspace",
            current_stock=780,
            daily_sales_rate=16.0,
            unit_cost=11.00,
            selling_price=58.00,
            safety_stock_days=10,
            primary_supplier_id=s_tiruppur.id,
            backup_supplier_id=s_guadalajara.id,
            warehouse_name="New Jersey 3PL Hub",
        ),
        Product(
            user_id=user.id,
            sku="AP-STD-006",
            name="CNC Aluminum Laptop Stand",
            category="Workspace",
            current_stock=290,
            daily_sales_rate=14.0,
            unit_cost=18.00,
            selling_price=82.00,
            safety_stock_days=12,
            primary_supplier_id=s_shenzhen.id,
            backup_supplier_id=s_guadalajara.id,
            warehouse_name="Los Angeles 3PL Hub",
        ),
    ]
    db.add_all(products)

    # Initial realistic alerts relevant to the Demo Store's active ports/regions
    alerts = [
        DisruptionAlert(
            user_id=user.id,
            title="Typhoon warning & container yard slowdown at Yantian Port",
            source="Live Port & Weather Radar",
            region="Shenzhen",
            port_name="Yantian Port",
            category="port_congestion",
            severity=8.2,
            confidence=0.92,
            summary="Heavy coastal winds and vessel bunching outside Yantian Port are extending container dwell times by 6 to 11 days for trans-Pacific shipments.",
            is_active=True,
        ),
        DisruptionAlert(
            user_id=user.id,
            title="Proposed 15% electronics component tariff review on China exports",
            source="Global Trade Policy Feed",
            region="China",
            port_name="Yantian Port",
            category="tariff_geopolitics",
            severity=7.4,
            confidence=0.87,
            summary="New customs inspections and tariff adjustments on consumer electronics accessories may slow customs clearance and raise landed unit costs.",
            is_active=True,
        ),
        DisruptionAlert(
            user_id=user.id,
            title="Monsoon flooding slows highway freight into Chennai Port",
            source="Open-Meteo Weather Radar",
            region="Tiruppur",
            port_name="Chennai Port",
            category="weather",
            severity=6.1,
            confidence=0.89,
            summary="Sustained heavy rainfall across Tamil Nadu industrial corridors is delaying inland trucking between Tiruppur factories and Chennai container terminals.",
            is_active=True,
        ),
    ]
    db.add_all(alerts)
    db.commit()

    return {
        "store_name": user.store_name,
        "suppliers": 4,
        "routes": 4,
        "products": 6,
        "alerts": 3,
    }
