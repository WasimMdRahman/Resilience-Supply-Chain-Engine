"""Shopify-compatible CSV template & importer for Resilience OS."""

import csv
import io
from sqlalchemy.orm import Session

from .models import Product, ShippingRoute, Supplier, User

CITY_COORDS = {
    # China & East Asia
    "shenzhen": (22.5431, 114.0579),
    "shanghai": (31.2304, 121.4737),
    "guangzhou": (23.1291, 113.2644),
    "ningbo": (29.8683, 121.5440),
    "taipei": (25.0330, 121.5654),
    "tokyo": (35.6762, 139.6503),
    "seoul": (37.5665, 126.9780),
    # Southeast Asia
    "ho chi minh city": (10.8231, 106.6297),
    "hanoi": (21.0278, 105.8342),
    "singapore": (1.3521, 103.8198),
    "bangkok": (13.7563, 100.5018),
    # India (Domestic & Export Hubs)
    "chennai": (13.0827, 80.2707),
    "tiruppur": (11.1085, 77.3411),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "new delhi": (28.6139, 77.2090),
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "hyderabad": (17.3850, 78.4867),
    "kolkata": (22.5726, 88.3639),
    "pune": (18.5204, 73.8567),
    "ahmedabad": (23.0225, 72.5714),
    "surat": (21.1702, 72.8311),
    "jaipur": (26.9124, 75.7873),
    "kochi": (9.9312, 76.2673),
    "nagpur": (21.1458, 79.0882),
    "ludhiana": (30.9010, 75.8573),
    "visakhapatnam": (17.6868, 83.2185),
    "noida": (28.5355, 77.3910),
    "gurugram": (28.4595, 77.0266),
    # North America & Europe & Middle East
    "los angeles": (34.0522, -118.2437),
    "new york": (40.7128, -74.0060),
    "chicago": (41.8781, -87.6298),
    "dallas": (32.7767, -96.7970),
    "atlanta": (33.7490, -84.3880),
    "guadalajara": (20.6597, -103.3496),
    "monterrey": (25.6866, -100.3161),
    "london": (51.5072, -0.1276),
    "manchester": (53.4808, -2.2426),
    "berlin": (52.5200, 13.4050),
    "hamburg": (53.5511, 9.9937),
    "munich": (48.1351, 11.5820),
    "dhaka": (23.8103, 90.4125),
    "istanbul": (41.0082, 28.9784),
    "dubai": (25.2048, 55.2708),
}

SAMPLE_INDIA_CSV = """sku,product_name,category,current_stock,daily_sales_rate,unit_cost,selling_price,safety_stock_days,supplier_name,supplier_country,supplier_city,origin_port,destination_port,lead_time_days,transit_days,reliability_score,backup_supplier_name,backup_country,backup_city,backup_port,warehouse_name
IND-TEE-001,Combed Cotton Oversized Tee,Apparel,850,45,4.20,18.00,8,Chennai Knitwear Plant,India,Chennai,Chennai Logistics Hub,Bengaluru Hub,7,3,88,Surat Textile Backup,India,Surat,Mumbai Freight Hub,Bengaluru Warehouse
IND-BAG-002,Canvas Commuter Backpack,Bags,420,24,7.50,32.00,10,Chennai Knitwear Plant,India,Chennai,Chennai Logistics Hub,Delhi NCR Hub,9,5,86,Pune Stitch Backup,India,Pune,Mumbai Freight Hub,Delhi NCR Warehouse
IND-BOT-003,Copper Insulated Flask,Home & Kitchen,510,30,5.80,24.00,8,Mumbai Metalworks Unit,India,Mumbai,Mumbai Freight Hub,Delhi NCR Hub,8,4,84,Ahmedabad Backup Mfg,India,Ahmedabad,Nagpur Rail Hub,Delhi NCR Warehouse
IND-EAR-004,Wireless Neckband Audio,Electronics,310,22,8.00,29.00,10,Noida Assembly Works,India,Noida,Delhi NCR Hub,Mumbai Freight Hub,6,3,89,Hyderabad Tech Backup,India,Hyderabad,Nagpur Rail Hub,Mumbai Warehouse
"""

SAMPLE_CSV = """sku,product_name,category,current_stock,daily_sales_rate,unit_cost,selling_price,safety_stock_days,supplier_name,supplier_country,supplier_city,origin_port,destination_port,lead_time_days,transit_days,reliability_score,backup_supplier_name,backup_country,backup_city,backup_port,warehouse_name
SKU-101,Smart Insulated Water Bottle,Drinkware,540,35,9.50,38.00,10,Shenzhen Hydro Factory,China,Shenzhen,Yantian Port,Los Angeles Port,16,18,85,Saigon Bottle Backup,Vietnam,Ho Chi Minh City,Cat Lai Port,Los Angeles 3PL Hub
SKU-102,Ergonomic Wireless Mouse,Electronics,320,24,14.00,59.00,12,Shenzhen Hydro Factory,China,Shenzhen,Yantian Port,Los Angeles Port,16,18,85,Guadalajara Tech Backup,Mexico,Guadalajara,Manzanillo Port,Los Angeles 3PL Hub
SKU-103,Organic Cotton Hoodie,Apparel,680,28,13.00,64.00,10,Tiruppur Stitch Works,India,Tiruppur,Chennai Port,Newark Port,20,25,82,Saigon Bottle Backup,Vietnam,Ho Chi Minh City,Cat Lai Port,New Jersey 3PL Hub
SKU-104,Travel Tech Organizer,Bags,410,19,8.00,42.00,10,Tiruppur Stitch Works,India,Tiruppur,Chennai Port,Newark Port,20,25,82,Guadalajara Tech Backup,Mexico,Guadalajara,Manzanillo Port,New Jersey 3PL Hub
"""


MAX_CSV_ROWS = 2000


def _coords_for(city: str) -> tuple[float, float]:
    return CITY_COORDS.get(city.strip().lower(), (22.5431, 114.0579))


def _parse_number(raw: str | None, default: float) -> float:
    if raw is None:
        return default
    cleaned = str(raw).strip().replace(",", "").replace("$", "").replace("₹", "").replace("€", "").replace("£", "")
    if not cleaned:
        return default
    try:
        return float(cleaned)
    except ValueError:
        return default


def import_store_csv(db: Session, user: User, csv_text: str, replace_existing: bool = True) -> dict:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    rows = [r for r in reader if any((v or "").strip() for v in r.values())]
    if not rows:
        raise ValueError("CSV file has no data rows.")
    if len(rows) > MAX_CSV_ROWS:
        raise ValueError(f"CSV exceeds the maximum of {MAX_CSV_ROWS} rows per upload.")

    required_cols = {"sku", "product_name", "current_stock", "daily_sales_rate", "unit_cost", "selling_price", "supplier_name", "supplier_country", "supplier_city", "origin_port"}
    missing = required_cols - set(reader.fieldnames or [])
    if missing:
        raise ValueError(f"Missing required CSV columns: {', '.join(sorted(missing))}")

    if replace_existing:
        db.query(Product).filter(Product.user_id == user.id).delete()
        db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).delete()
        db.query(Supplier).filter(Supplier.user_id == user.id).delete()
        db.flush()

    supplier_cache: dict[str, Supplier] = {}
    for existing in db.query(Supplier).filter(Supplier.user_id == user.id).all():
        supplier_cache[existing.name.strip().lower()] = existing

    created_suppliers = 0
    created_products = 0

    def get_or_create_supplier(
        name: str,
        country: str,
        city: str,
        port_name: str,
        lead_time_days: int,
        reliability_score: float,
        is_backup: bool,
        destination_port: str,
        transit_days: int,
    ) -> Supplier:
        nonlocal created_suppliers
        key = name.strip().lower()
        if key in supplier_cache:
            return supplier_cache[key]
        lat, lon = _coords_for(city)
        sup = Supplier(
            user_id=user.id,
            name=name.strip(),
            country=country.strip() or "Unspecified",
            city=city.strip() or "Unspecified",
            port_name=port_name.strip() or f"{city.strip()} Hub",
            latitude=lat,
            longitude=lon,
            lead_time_days=max(1, lead_time_days),
            reliability_score=min(100.0, max(10.0, reliability_score)),
            is_backup=is_backup,
            unit_cost_multiplier=1.12 if is_backup else 1.0,
        )
        db.add(sup)
        db.flush()

        route = ShippingRoute(
            user_id=user.id,
            supplier_id=sup.id,
            origin_port=sup.port_name,
            destination_port=destination_port.strip() or "Main Fulfillment Hub",
            transport_mode="sea",
            transit_days=max(1, transit_days),
            sea_freight_cost_per_unit=2.1,
            air_freight_cost_per_unit=7.5,
            congestion_index=45.0 if "yantian" in sup.port_name.lower() or "shanghai" in sup.port_name.lower() else 30.0,
        )
        db.add(route)
        supplier_cache[key] = sup
        created_suppliers += 1
        return sup

    for row in rows:
        sku_val = (row.get("sku") or "").strip()
        name_val = (row.get("product_name") or "").strip()
        sup_name = (row.get("supplier_name") or "").strip()
        if not sku_val or not name_val or not sup_name:
            continue

        primary_sup = get_or_create_supplier(
            name=sup_name,
            country=(row.get("supplier_country") or "").strip(),
            city=(row.get("supplier_city") or "").strip(),
            port_name=(row.get("origin_port") or "").strip(),
            lead_time_days=int(_parse_number(row.get("lead_time_days"), 18)),
            reliability_score=_parse_number(row.get("reliability_score"), 85),
            is_backup=False,
            destination_port=(row.get("destination_port") or "Los Angeles Port").strip(),
            transit_days=int(_parse_number(row.get("transit_days"), 20)),
        )

        backup_sup = None
        if (row.get("backup_supplier_name") or "").strip():
            backup_sup = get_or_create_supplier(
                name=(row.get("backup_supplier_name") or "").strip(),
                country=(row.get("backup_country") or "Vietnam").strip(),
                city=(row.get("backup_city") or "Ho Chi Minh City").strip(),
                port_name=(row.get("backup_port") or "Cat Lai Port").strip(),
                lead_time_days=int(_parse_number(row.get("lead_time_days"), 18)) + 2,
                reliability_score=87.0,
                is_backup=True,
                destination_port=(row.get("destination_port") or "Los Angeles Port").strip(),
                transit_days=int(_parse_number(row.get("transit_days"), 20)),
            )

        prod = Product(
            user_id=user.id,
            sku=sku_val,
            name=name_val,
            category=(row.get("category") or "General").strip(),
            current_stock=max(0, int(_parse_number(row.get("current_stock"), 0))),
            daily_sales_rate=max(0.1, _parse_number(row.get("daily_sales_rate"), 1.0)),
            unit_cost=max(0.1, _parse_number(row.get("unit_cost"), 1.0)),
            selling_price=max(0.1, _parse_number(row.get("selling_price"), 5.0)),
            safety_stock_days=max(0, int(_parse_number(row.get("safety_stock_days"), 10))),
            primary_supplier_id=primary_sup.id,
            backup_supplier_id=backup_sup.id if backup_sup else None,
            warehouse_name=(row.get("warehouse_name") or "US West Fulfillment Hub").strip(),
        )
        db.add(prod)
        created_products += 1

    if created_products == 0:
        db.rollback()
        raise ValueError("No valid product rows found in CSV.")

    db.commit()
    return {
        "imported_products": created_products,
        "imported_suppliers": created_suppliers,
    }
