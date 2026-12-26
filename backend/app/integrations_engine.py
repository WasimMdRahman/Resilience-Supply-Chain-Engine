"""Live Integrations Engine: Shopify Admin Token Auto-Sync & Google Sheets Live CSV Sync."""

from datetime import datetime, timedelta, timezone
import re
import httpx
from sqlalchemy.orm import Session

from .csv_utils import _coords_for, import_store_csv
from .models import Product, ShippingRoute, Supplier, SyncIntegration, User


def _normalize_google_sheet_csv_url(raw_url: str) -> str:
    url = raw_url.strip()
    if "docs.google.com/spreadsheets/d/" in url:
        match = re.search(r"/spreadsheets/d/([a-zA-Z0-9-_]+)", url)
        if not match:
            raise ValueError("Could not read Google Sheet ID from that link.")
        sheet_id = match.group(1)
        gid_match = re.search(r"[#&?]gid=(\d+)", url)
        gid_param = f"&gid={gid_match.group(1)}" if gid_match else ""
        return f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv{gid_param}"
    return url


def _mask_token(token: str | None) -> str | None:
    if not token:
        return None
    if len(token) <= 8:
        return "••••••••"
    return f"{token[:6]}••••{token[-4:]}"


def serialize_integration(integ: SyncIntegration) -> dict:
    return {
        "id": integ.id,
        "provider": integ.provider,
        "source_url": integ.source_url,
        "masked_token": _mask_token(integ.access_token),
        "default_supplier_name": integ.default_supplier_name,
        "default_country": integ.default_country,
        "default_city": integ.default_city,
        "default_port": integ.default_port,
        "last_synced_at": integ.last_synced_at,
        "last_status": integ.last_status,
    }


async def sync_google_sheets(
    db: Session,
    user: User,
    sheet_url: str,
    replace_existing: bool = True,
) -> dict:
    csv_url = _normalize_google_sheet_csv_url(sheet_url)

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        try:
            resp = await client.get(csv_url)
        except Exception as exc:
            raise ValueError(f"Could not reach Google Sheets: {exc}")

    if resp.status_code != 200:
        raise ValueError(
            "Google Sheet could not be read. Make sure sharing is set to 'Anyone with the link can view'."
        )

    text = resp.text.strip()
    if text.startswith("<!DOCTYPE html") or "<html" in text[:200].lower():
        raise ValueError(
            "That Google Sheet is private. Set sharing to 'Anyone with the link can view' and try again."
        )

    result = import_store_csv(db, user, text, replace_existing=replace_existing)

    integ = (
        db.query(SyncIntegration)
        .filter(SyncIntegration.user_id == user.id, SyncIntegration.provider == "google_sheets")
        .first()
    )
    status_msg = f"Synced {result['imported_products']} products & {result['imported_suppliers']} factories"
    if not integ:
        integ = SyncIntegration(
            user_id=user.id,
            provider="google_sheets",
            source_url=sheet_url.strip(),
            last_synced_at=datetime.now(timezone.utc),
            last_status=status_msg,
        )
        db.add(integ)
    else:
        integ.source_url = sheet_url.strip()
        integ.last_synced_at = datetime.now(timezone.utc)
        integ.last_status = status_msg

    db.commit()
    db.refresh(integ)
    return {
        "message": f"Google Sheet synced! {status_msg}.",
        "integration": serialize_integration(integ),
        **result,
    }


async def sync_shopify_store(
    db: Session,
    user: User,
    shop_domain: str,
    access_token: str | None,
    default_supplier_name: str = "Primary Overseas Factory",
    default_country: str = "China",
    default_city: str = "Shenzhen",
    default_port: str = "Yantian Port",
    replace_existing: bool = False,
) -> dict:
    # Clean domain
    domain = shop_domain.strip().lower().replace("https://", "").replace("http://", "").split("/")[0]
    if not domain:
        raise ValueError("Please enter your Shopify store domain (e.g. yourbrand.myshopify.com).")
    if "." not in domain:
        domain = f"{domain}.myshopify.com"

    # Allow re-syncing using previously saved token if user leaves token blank
    existing_integ = (
        db.query(SyncIntegration)
        .filter(SyncIntegration.user_id == user.id, SyncIntegration.provider == "shopify")
        .first()
    )
    token = (access_token or "").strip() or (existing_integ.access_token if existing_integ else "")
    if not token:
        raise ValueError("Please paste your Shopify Read-Only Admin API Token (starts with shpat_).")

    headers = {
        "X-Shopify-Access-Token": token,
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            prod_resp = await client.get(
                f"https://{domain}/admin/api/2024-10/products.json?limit=250",
                headers=headers,
            )
        except Exception as exc:
            raise ValueError(f"Could not connect to Shopify store '{domain}': {exc}")

        if prod_resp.status_code in (401, 403):
            raise ValueError(
                "Shopify rejected the token. Check that your Admin API token has 'read_products' permission."
            )
        if prod_resp.status_code == 404:
            raise ValueError(f"Shopify store '{domain}' was not found. Double-check the .myshopify.com domain.")
        if prod_resp.status_code != 200:
            raise ValueError(f"Shopify API returned status {prod_resp.status_code}.")

        shopify_products = prod_resp.json().get("products", [])
        if not shopify_products:
            raise ValueError("Connected to Shopify, but no products were found in your store.")

        # Optional: fetch last 30 days orders to estimate real daily sales velocity per SKU
        sku_30d_units: dict[str, int] = {}
        try:
            since = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
            ord_resp = await client.get(
                f"https://{domain}/admin/api/2024-10/orders.json?status=any&created_at_min={since}&limit=250",
                headers=headers,
            )
            if ord_resp.status_code == 200:
                for order in ord_resp.json().get("orders", []):
                    for li in order.get("line_items", []):
                        s_sku = (li.get("sku") or "").strip()
                        if s_sku:
                            sku_30d_units[s_sku] = sku_30d_units.get(s_sku, 0) + int(li.get("quantity") or 0)
        except Exception:
            # Non-fatal if read_orders wasn't enabled
            pass

    if replace_existing:
        db.query(Product).filter(Product.user_id == user.id).delete()
        db.commit()

    # Find or create default supplier for synced Shopify products
    sup = (
        db.query(Supplier)
        .filter(Supplier.user_id == user.id, Supplier.name == default_supplier_name.strip())
        .first()
    )
    if not sup:
        lat, lon = _coords_for(default_city)
        sup = Supplier(
            user_id=user.id,
            name=default_supplier_name.strip() or "Primary Overseas Factory",
            country=default_country.strip() or "China",
            city=default_city.strip() or "Shenzhen",
            port_name=default_port.strip() or "Yantian Port",
            latitude=lat,
            longitude=lon,
            lead_time_days=18,
            reliability_score=85.0,
            is_backup=False,
            unit_cost_multiplier=1.0,
        )
        db.add(sup)
        db.flush()
        db.add(
            ShippingRoute(
                user_id=user.id,
                supplier_id=sup.id,
                origin_port=sup.port_name,
                destination_port="Los Angeles Port",
                transport_mode="sea",
                transit_days=20,
                sea_freight_cost_per_unit=2.1,
                air_freight_cost_per_unit=7.5,
                congestion_index=45.0,
            )
        )

    synced_count = 0
    for sp in shopify_products:
        title = (sp.get("title") or "Shopify Product").strip()
        category = (sp.get("product_type") or "Shopify").strip() or "Shopify"
        variants = sp.get("variants") or []
        if not variants:
            continue
        v = variants[0]
        sku = (v.get("sku") or f"SHP-{sp.get('id')}").strip()
        price = float(v.get("price") or 39.0)
        unit_cost = round(max(1.0, price * 0.35), 2)
        stock = max(0, int(v.get("inventory_quantity") or 0))
        daily_sales = round(max(1.0, sku_30d_units.get(sku, 0) / 30.0), 1) if sku in sku_30d_units else 10.0

        existing_prod = (
            db.query(Product).filter(Product.user_id == user.id, Product.sku == sku).first()
        )
        if existing_prod:
            existing_prod.name = title
            existing_prod.category = category
            existing_prod.current_stock = stock
            existing_prod.selling_price = price
            if sku in sku_30d_units:
                existing_prod.daily_sales_rate = daily_sales
        else:
            db.add(
                Product(
                    user_id=user.id,
                    sku=sku,
                    name=title,
                    category=category,
                    current_stock=stock,
                    daily_sales_rate=daily_sales,
                    unit_cost=unit_cost,
                    selling_price=price,
                    safety_stock_days=10,
                    primary_supplier_id=sup.id,
                    warehouse_name="Shopify Main Hub",
                )
            )
        synced_count += 1

    status_msg = f"Synced {synced_count} products from {domain}"
    if not existing_integ:
        existing_integ = SyncIntegration(
            user_id=user.id,
            provider="shopify",
            source_url=domain,
            access_token=token,
            default_supplier_name=sup.name,
            default_country=sup.country,
            default_city=sup.city,
            default_port=sup.port_name,
            last_synced_at=datetime.now(timezone.utc),
            last_status=status_msg,
        )
        db.add(existing_integ)
    else:
        existing_integ.source_url = domain
        existing_integ.access_token = token
        existing_integ.default_supplier_name = sup.name
        existing_integ.default_country = sup.country
        existing_integ.default_city = sup.city
        existing_integ.default_port = sup.port_name
        existing_integ.last_synced_at = datetime.now(timezone.utc)
        existing_integ.last_status = status_msg

    db.commit()
    db.refresh(existing_integ)
    return {
        "message": f"Shopify store synced! {status_msg}.",
        "synced_products": synced_count,
        "integration": serialize_integration(existing_integ),
    }
