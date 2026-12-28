"""Resilience OS FastAPI Application — Locked v1 Backend."""

from collections import defaultdict
from datetime import datetime, timezone
import json
import time
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from .auth import create_access_token, get_current_user, hash_password, verify_password
from .config import ALLOWED_ORIGINS, DATABASE_URL
from .csv_utils import SAMPLE_CSV, SAMPLE_INDIA_CSV, import_store_csv
from .database import Base, engine, get_db
from .demo_data import DEMO_SKUS, clear_demo_data, seed_demo_store
from .graph_engine import build_supply_chain_graph
from .integrations_engine import serialize_integration, sync_google_sheets, sync_shopify_store
from .ml_service import ml_service
from .models import ApprovedPlaybook, DisruptionAlert, Product, ShippingRoute, SimulationRun, Supplier, SyncIntegration, User
from .radar_engine import scan_live_disruptions
from .schemas import (
    AlertOut,
    ApprovePlaybookRequest,
    AuthResponse,
    ChangePasswordRequest,
    CopilotQuestionRequest,
    CustomHeadlineClassifyRequest,
    DraftEmailRequest,
    GoogleSheetsSyncRequest,
    LoginRequest,
    OperationModeUpdate,
    PlaybookOut,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    ProfileUpdateRequest,
    RegisterRequest,
    ShopifySyncRequest,
    SimulationRequest,
    SimulationSummaryOut,
    SupplierCreate,
    SupplierOut,
    UserOut,
    WipeDataRequest,
)
from .simulator_engine import run_simulation
from .slm_engine import answer_copilot_question, draft_supplier_email

DEMO_EMAIL = "demo@resilienceos.app"
MAX_CSV_BYTES = 2 * 1024 * 1024  # 2 MB safety cap
_AUTH_ATTEMPTS: dict[str, list[float]] = defaultdict(list)
_SLM_ATTEMPTS: dict[str, list[float]] = defaultdict(list)


def _is_demo_user(user: User) -> bool:
    return (user.email or "").lower() == DEMO_EMAIL


def _serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        store_name=user.store_name,
        operation_scope=getattr(user, "operation_scope", "global") or "global",
        operation_country=getattr(user, "operation_country", None),
        is_demo=_is_demo_user(user),
    )


def _reject_if_demo(user: User, action_desc: str = "modify store data"):
    if _is_demo_user(user):
        raise HTTPException(
            status_code=403,
            detail=f"Demo workspace is read-only. Create a free account to {action_desc}.",
        )


def _check_auth_rate_limit(request: Request):
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    now = time.time()
    window = [t for t in _AUTH_ATTEMPTS[ip] if now - t < 300]
    if len(window) >= 15:
        raise HTTPException(status_code=429, detail="Too many authentication attempts. Please wait 5 minutes.")
    window.append(now)
    _AUTH_ATTEMPTS[ip] = window


def _check_slm_rate_limit(request: Request):
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    now = time.time()
    window = [t for t in _SLM_ATTEMPTS[ip] if now - t < 600]
    if len(window) >= 12:
        raise HTTPException(status_code=429, detail="AI copilot rate limit reached. Please wait a few minutes.")
    window.append(now)
    _SLM_ATTEMPTS[ip] = window

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Resilience OS API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(ALLOWED_ORIGINS)),
    allow_origin_regex=r"https://.*\.(pages|workers)\.dev",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.on_event("startup")
def startup_event():
    # Lightweight safe migration for existing local SQLite databases (PostgreSQL uses create_all cleanly)
    if DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = [row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
            if "operation_scope" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN operation_scope VARCHAR(24) NOT NULL DEFAULT 'global'"))
            if "operation_country" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN operation_country VARCHAR(120)"))
    ml_service.load()


@app.get("/api/health")
def health():
    return {"status": "ok", "ml_models_loaded": ml_service._loaded, "ml_metrics": ml_service.metrics}


# ==========================
# 1. AUTH & DEMO ACCESS
# ==========================
@app.post("/api/auth/register", response_model=AuthResponse)
def register(req: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    _check_auth_rate_limit(request)
    if req.email.lower() == DEMO_EMAIL:
        raise HTTPException(status_code=400, detail="This email is reserved for the demo workspace.")
    existing = db.query(User).filter(User.email == req.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    user = User(
        email=req.email.lower(),
        full_name=req.full_name.strip(),
        store_name=req.store_name.strip() or "My D2C Store",
        password_hash=hash_password(req.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=_serialize_user(user))


@app.post("/api/auth/login", response_model=AuthResponse)
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    _check_auth_rate_limit(request)
    user = db.query(User).filter(User.email == req.email.lower()).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=_serialize_user(user))


@app.post("/api/auth/demo-login", response_model=AuthResponse)
def demo_login(db: Session = Depends(get_db)):
    """1-click instant read-only demo account."""
    user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if not user:
        user = User(
            email=DEMO_EMAIL,
            full_name="Alex Rivera",
            store_name="AeroPeak D2C Gear",
            password_hash=hash_password("demo123456"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        seed_demo_store(db, user)
    else:
        # Self-heal demo workspace if it was ever cleared prior to read-only lock
        if db.query(Product).filter(Product.user_id == user.id).count() == 0:
            seed_demo_store(db, user)

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=_serialize_user(user))


@app.patch("/api/store/operation-mode", response_model=UserOut)
def update_operation_mode(
    req: OperationModeUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.operation_scope = req.operation_scope
    user.operation_country = req.operation_country.strip() if req.operation_scope == "country" and req.operation_country else None
    db.add(user)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@app.get("/api/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return _serialize_user(user)


@app.patch("/api/account/profile", response_model=UserOut)
def update_profile(
    req: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "update account profile settings")
    user.full_name = req.full_name.strip()
    user.store_name = req.store_name.strip()
    db.add(user)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@app.post("/api/account/change-password")
def change_password(
    req: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "change passwords")
    if not verify_password(req.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    user.password_hash = hash_password(req.new_password)
    db.add(user)
    db.commit()
    return {"message": "Password updated successfully."}


@app.post("/api/account/wipe-data")
def wipe_account_data(
    req: WipeDataRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "wipe workspace data")
    if req.confirmation.strip() != "DELETE DATA":
        raise HTTPException(
            status_code=400,
            detail="Confirmation failed. Please type DELETE DATA exactly to proceed.",
        )
    db.query(ApprovedPlaybook).filter(ApprovedPlaybook.user_id == user.id).delete()
    db.query(SimulationRun).filter(SimulationRun.user_id == user.id).delete()
    db.query(DisruptionAlert).filter(DisruptionAlert.user_id == user.id).delete()
    db.query(Product).filter(Product.user_id == user.id).delete()
    db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).delete()
    db.query(Supplier).filter(Supplier.user_id == user.id).delete()
    db.query(SyncIntegration).filter(SyncIntegration.user_id == user.id).delete()
    db.commit()
    return {"wiped": True, "message": "All workspace data has been permanently cleared."}


# ==========================
# 2. STORE DATA & CSV SETUP
# ==========================
@app.post("/api/store/load-demo")
def load_demo(
    force: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "reload or overwrite store data")
    # Protect real user data from accidental overwrite unless explicitly confirmed (force=true)
    existing_products = db.query(Product).filter(Product.user_id == user.id).all()
    has_real_data = any(p.sku not in DEMO_SKUS for p in existing_products)
    if has_real_data and not force:
        raise HTTPException(
            status_code=409,
            detail="Your store contains real data. Demo data will not overwrite it unless explicitly forced.",
        )
    summary = seed_demo_store(db, user)
    return {"message": "Demo store loaded successfully.", "summary": summary}


@app.post("/api/store/clear-demo")
def clear_demo(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _reject_if_demo(user, "clear demo data")
    return clear_demo_data(db, user)


@app.get("/api/store/csv-template", response_class=PlainTextResponse)
def get_csv_template(scope: str = "global"):
    if scope.lower() == "india":
        return SAMPLE_INDIA_CSV
    return SAMPLE_CSV


@app.post("/api/store/import-csv")
async def upload_csv(
    file: UploadFile = File(...),
    replace_existing: bool = True,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "upload CSV files")
    filename = (file.filename or "").lower()
    if filename and not filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail="CSV file exceeds the 2 MB upload limit.")
    content = raw.decode("utf-8", errors="replace")
    try:
        result = import_store_csv(db, user, content, replace_existing=replace_existing)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"message": "Store CSV imported successfully.", **result}


@app.get("/api/store/suppliers", response_model=list[SupplierOut])
def list_suppliers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Supplier).filter(Supplier.user_id == user.id).all()


@app.post("/api/store/suppliers", response_model=SupplierOut)
def create_supplier(req: SupplierCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _reject_if_demo(user, "add suppliers")
    sup = Supplier(
        user_id=user.id,
        name=req.name,
        country=req.country,
        city=req.city,
        port_name=req.port_name,
        latitude=req.latitude,
        longitude=req.longitude,
        lead_time_days=req.lead_time_days,
        reliability_score=req.reliability_score,
        is_backup=req.is_backup,
        unit_cost_multiplier=req.unit_cost_multiplier,
    )
    db.add(sup)
    db.flush()
    route = ShippingRoute(
        user_id=user.id,
        supplier_id=sup.id,
        origin_port=req.port_name,
        destination_port=req.destination_port,
        transport_mode=req.transport_mode,
        transit_days=req.transit_days,
        sea_freight_cost_per_unit=req.sea_freight_cost_per_unit,
        air_freight_cost_per_unit=req.air_freight_cost_per_unit,
        congestion_index=req.congestion_index,
    )
    db.add(route)
    db.commit()
    db.refresh(sup)
    return sup


@app.get("/api/store/products", response_model=list[ProductOut])
def list_products(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Product).filter(Product.user_id == user.id).all()


@app.post("/api/store/products", response_model=ProductOut)
def create_product(req: ProductCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _reject_if_demo(user, "add products")
    # Strict tenant check (prevent cross-tenant supplier IDOR)
    sup = db.query(Supplier).filter(Supplier.id == req.primary_supplier_id, Supplier.user_id == user.id).first()
    if not sup:
        raise HTTPException(status_code=400, detail="Selected primary supplier not found in your workspace.")
    if req.backup_supplier_id is not None:
        bsup = db.query(Supplier).filter(Supplier.id == req.backup_supplier_id, Supplier.user_id == user.id).first()
        if not bsup:
            raise HTTPException(status_code=400, detail="Selected backup supplier not found in your workspace.")
    prod = Product(user_id=user.id, **req.model_dump())
    db.add(prod)
    db.commit()
    db.refresh(prod)
    return prod


@app.patch("/api/store/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    req: ProductUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "edit products")
    prod = db.query(Product).filter(Product.id == product_id, Product.user_id == user.id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found.")
    updates = req.model_dump(exclude_unset=True)
    if "primary_supplier_id" in updates and updates["primary_supplier_id"] is not None:
        sup = db.query(Supplier).filter(Supplier.id == updates["primary_supplier_id"], Supplier.user_id == user.id).first()
        if not sup:
            raise HTTPException(status_code=400, detail="Selected primary supplier not found in your workspace.")
    if "backup_supplier_id" in updates and updates["backup_supplier_id"] is not None:
        bsup = db.query(Supplier).filter(Supplier.id == updates["backup_supplier_id"], Supplier.user_id == user.id).first()
        if not bsup:
            raise HTTPException(status_code=400, detail="Selected backup supplier not found in your workspace.")
    for field, val in updates.items():
        setattr(prod, field, val)
    db.commit()
    db.refresh(prod)
    return prod


@app.delete("/api/store/products/{product_id}")
def delete_product(product_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _reject_if_demo(user, "delete products")
    prod = db.query(Product).filter(Product.id == product_id, Product.user_id == user.id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found.")
    db.delete(prod)
    db.commit()
    return {"deleted": True}


# ==========================
# 2B. LIVE INTEGRATIONS (SHOPIFY & GOOGLE SHEETS)
# ==========================
@app.get("/api/integrations")
def list_integrations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(SyncIntegration).filter(SyncIntegration.user_id == user.id).all()
    return [serialize_integration(i) for i in items]


@app.post("/api/integrations/google-sheets/sync")
async def trigger_google_sheets_sync(
    req: GoogleSheetsSyncRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "connect Google Sheets")
    try:
        return await sync_google_sheets(db, user, req.sheet_url, replace_existing=req.replace_existing)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/integrations/shopify/sync")
async def trigger_shopify_sync(
    req: ShopifySyncRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "connect Shopify")
    try:
        return await sync_shopify_store(
            db=db,
            user=user,
            shop_domain=req.shop_domain,
            access_token=req.access_token,
            default_supplier_name=req.default_supplier_name,
            default_country=req.default_country,
            default_city=req.default_city,
            default_port=req.default_port,
            replace_existing=req.replace_existing,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/integrations/{provider}")
def disconnect_integration(
    provider: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _reject_if_demo(user, "disconnect integrations")
    item = (
        db.query(SyncIntegration)
        .filter(SyncIntegration.user_id == user.id, SyncIntegration.provider == provider)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Integration not found.")
    db.delete(item)
    db.commit()
    return {"disconnected": True}


# ==========================
# 3. DASHBOARD & DIGITAL TWIN MAP
# ==========================
@app.get("/api/dashboard/overview")
def dashboard_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    products = db.query(Product).filter(Product.user_id == user.id).all()
    suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
    alerts = (
        db.query(DisruptionAlert)
        .filter(DisruptionAlert.user_id == user.id, DisruptionAlert.is_active == True)
        .order_by(DisruptionAlert.severity.desc())
        .all()
    )

    # Strictly filter to selected country when in Country-Wide Mode (never show Country B alerts/predictions)
    op_scope = (getattr(user, "operation_scope", "global") or "global").lower()
    op_country = (getattr(user, "operation_country", None) or "").strip()
    if op_scope == "country" and op_country:
        c_low = op_country.lower()
        suppliers = [s for s in suppliers if c_low in (s.country or "").lower()]
        sup_ids = {s.id for s in suppliers}
        products = [p for p in products if p.primary_supplier_id in sup_ids]
        cities = {(s.city or "").lower() for s in suppliers}
        ports = {(s.port_name or "").lower() for s in suppliers}
        alerts = [
            a for a in alerts
            if c_low in (a.region or "").lower()
            or (a.region or "").lower() in cities
            or (a.port_name or "").lower() in ports
        ]
    playbooks = (
        db.query(ApprovedPlaybook)
        .filter(ApprovedPlaybook.user_id == user.id)
        .order_by(ApprovedPlaybook.approved_at.desc())
        .all()
    )
    sims = (
        db.query(SimulationRun)
        .filter(SimulationRun.user_id == user.id)
        .order_by(SimulationRun.created_at.desc())
        .limit(5)
        .all()
    )

    monthly_revenue = sum(p.daily_sales_rate * p.selling_price * 30.0 for p in products)
    supplier_by_id = {s.id: s for s in suppliers}

    # Estimate immediate revenue at risk from active high-severity alerts
    alert_regions = {(a.region or "").lower() for a in alerts if a.severity >= 6.0}
    alert_ports = {(a.port_name or "").lower() for a in alerts if a.severity >= 6.0}

    products_in_danger = []
    est_revenue_at_risk = 0.0
    for p in products:
        sup = supplier_by_id.get(p.primary_supplier_id)
        days_left = round(p.current_stock / max(0.1, p.daily_sales_rate), 1)
        hit = False
        if sup and (
            sup.city.lower() in alert_regions
            or sup.country.lower() in alert_regions
            or sup.port_name.lower() in alert_ports
        ):
            hit = True
        if hit or days_left <= 15:
            exposure_days = 7.0 if hit else 4.0
            rev_risk = round(p.daily_sales_rate * p.selling_price * exposure_days, 2)
            est_revenue_at_risk += rev_risk
            products_in_danger.append({
                "id": p.id,
                "sku": p.sku,
                "name": p.name,
                "days_left": days_left,
                "supplier": sup.name if sup else "Unknown",
                "port": sup.port_name if sup else "Unknown",
                "estimated_revenue_at_risk": rev_risk,
            })

    products_in_danger.sort(key=lambda x: x["estimated_revenue_at_risk"], reverse=True)
    total_profit_protected = round(sum(pb.profit_protected for pb in playbooks), 2)

    return {
        "store_name": user.store_name,
        "kpis": {
            "monthly_revenue": round(monthly_revenue, 2),
            "estimated_revenue_at_risk": round(est_revenue_at_risk, 2),
            "products_in_danger_count": len(products_in_danger),
            "total_products": len(products),
            "total_suppliers": len(suppliers),
            "active_alerts_count": len(alerts),
            "approved_playbooks_count": len(playbooks),
            "total_profit_protected": total_profit_protected,
        },
        "urgent_products": products_in_danger[:5],
        "top_alerts": [AlertOut.model_validate(a).model_dump() for a in alerts[:4]],
        "recent_simulations": [
            {
                "id": s.id,
                "name": s.name,
                "predicted_delay_days": s.predicted_delay_days,
                "total_revenue_at_risk": s.total_revenue_at_risk,
                "total_profit_at_risk": s.total_profit_at_risk,
                "created_at": s.created_at,
            }
            for s in sims
        ],
        "ml_metrics": ml_service.metrics,
    }


@app.get("/api/graph")
def get_supply_chain_graph(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return build_supply_chain_graph(db, user)


# ==========================
# 4. LIVE DISRUPTION RADAR
# ==========================
@app.get("/api/radar/alerts", response_model=list[AlertOut])
def list_alerts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    alerts = (
        db.query(DisruptionAlert)
        .filter(DisruptionAlert.user_id == user.id)
        .order_by(DisruptionAlert.is_active.desc(), DisruptionAlert.severity.desc(), DisruptionAlert.detected_at.desc())
        .all()
    )
    op_scope = (getattr(user, "operation_scope", "global") or "global").lower()
    op_country = (getattr(user, "operation_country", None) or "").strip()
    if op_scope == "country" and op_country:
        c_low = op_country.lower()
        suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
        country_sups = [s for s in suppliers if c_low in (s.country or "").lower()]
        cities = {(s.city or "").lower() for s in country_sups}
        ports = {(s.port_name or "").lower() for s in country_sups}
        alerts = [
            a for a in alerts
            if c_low in (a.region or "").lower()
            or (a.region or "").lower() in cities
            or (a.port_name or "").lower() in ports
        ]
    return alerts


@app.post("/api/radar/scan")
async def trigger_live_scan(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await scan_live_disruptions(db, user)


@app.post("/api/radar/classify-headline", response_model=AlertOut)
def classify_custom_headline(
    req: CustomHeadlineClassifyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lets users paste any real news headline and let our local AI classify & score it ($0 API)."""
    _reject_if_demo(user, "add custom headlines to the radar")
    cls = ml_service.classify_headline(req.headline)
    alert = DisruptionAlert(
        user_id=user.id,
        title=req.headline.strip(),
        source="Manual AI Headline Scan",
        region=req.region.strip(),
        port_name=req.port_name.strip() if req.port_name else None,
        category=cls["category"],
        severity=cls["severity"],
        confidence=cls["confidence"],
        summary=f"Classified by local AI as {cls['category_label']} (severity {cls['severity']}/10, confidence {int(cls['confidence']*100)}%).",
        is_active=True,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert


@app.patch("/api/radar/alerts/{alert_id}/dismiss")
def dismiss_alert(alert_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _reject_if_demo(user, "dismiss demo alerts")
    alert = db.query(DisruptionAlert).filter(DisruptionAlert.id == alert_id, DisruptionAlert.user_id == user.id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    alert.is_active = False
    db.commit()
    return {"dismissed": True}


# ==========================
# 5. SIMULATOR & PLAYBOOKS
# ==========================
@app.post("/api/simulations/run", response_model=SimulationSummaryOut)
def execute_simulation(
    req: SimulationRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        sim = run_simulation(db, user, req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return SimulationSummaryOut(
        id=sim.id,
        name=sim.name,
        trigger_type=sim.trigger_type,
        disruption_category=sim.disruption_category,
        affected_region=sim.affected_region,
        severity=sim.severity,
        demand_multiplier=sim.demand_multiplier,
        predicted_delay_days=sim.predicted_delay_days,
        total_revenue_at_risk=sim.total_revenue_at_risk,
        total_profit_at_risk=sim.total_profit_at_risk,
        affected_skus_count=sim.affected_skus_count,
        created_at=sim.created_at,
        details=json.loads(sim.result_json),
    )


@app.get("/api/simulations", response_model=list[SimulationSummaryOut])
def list_simulations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sims = (
        db.query(SimulationRun)
        .filter(SimulationRun.user_id == user.id)
        .order_by(SimulationRun.created_at.desc())
        .limit(15)
        .all()
    )
    return [
        SimulationSummaryOut(
            id=s.id,
            name=s.name,
            trigger_type=s.trigger_type,
            disruption_category=s.disruption_category,
            affected_region=s.affected_region,
            severity=s.severity,
            demand_multiplier=s.demand_multiplier,
            predicted_delay_days=s.predicted_delay_days,
            total_revenue_at_risk=s.total_revenue_at_risk,
            total_profit_at_risk=s.total_profit_at_risk,
            affected_skus_count=s.affected_skus_count,
            created_at=s.created_at,
            details=json.loads(s.result_json),
        )
        for s in sims
    ]


@app.post("/api/playbooks/approve", response_model=PlaybookOut)
def approve_playbook(
    req: ApprovePlaybookRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if _is_demo_user(user):
        # Return interactive approval preview without polluting shared demo DB
        return PlaybookOut(
            id=0,
            simulation_id=req.simulation_id,
            playbook_title=req.playbook_title,
            strategy_type=req.strategy_type,
            extra_cost=req.extra_cost,
            days_saved=req.days_saved,
            profit_protected=req.profit_protected,
            action_steps=req.action_steps,
            status="approved",
            approved_at=datetime.now(timezone.utc),
        )
    if req.simulation_id is not None:
        sim = (
            db.query(SimulationRun)
            .filter(SimulationRun.id == req.simulation_id, SimulationRun.user_id == user.id)
            .first()
        )
        if not sim:
            raise HTTPException(status_code=404, detail="Simulation run not found in your workspace.")
    pb = ApprovedPlaybook(
        user_id=user.id,
        simulation_id=req.simulation_id,
        playbook_title=req.playbook_title,
        strategy_type=req.strategy_type,
        extra_cost=req.extra_cost,
        days_saved=req.days_saved,
        profit_protected=req.profit_protected,
        action_steps_json=json.dumps(req.action_steps),
        status="approved",
    )
    db.add(pb)
    db.commit()
    db.refresh(pb)
    return PlaybookOut(
        id=pb.id,
        simulation_id=pb.simulation_id,
        playbook_title=pb.playbook_title,
        strategy_type=pb.strategy_type,
        extra_cost=pb.extra_cost,
        days_saved=pb.days_saved,
        profit_protected=pb.profit_protected,
        action_steps=json.loads(pb.action_steps_json),
        status=pb.status,
        approved_at=pb.approved_at,
    )


@app.get("/api/playbooks", response_model=list[PlaybookOut])
def list_playbooks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pbs = (
        db.query(ApprovedPlaybook)
        .filter(ApprovedPlaybook.user_id == user.id)
        .order_by(ApprovedPlaybook.approved_at.desc())
        .all()
    )
    return [
        PlaybookOut(
            id=pb.id,
            simulation_id=pb.simulation_id,
            playbook_title=pb.playbook_title,
            strategy_type=pb.strategy_type,
            extra_cost=pb.extra_cost,
            days_saved=pb.days_saved,
            profit_protected=pb.profit_protected,
            action_steps=json.loads(pb.action_steps_json),
            status=pb.status,
            approved_at=pb.approved_at,
        )
        for pb in pbs
    ]


# ==========================
# 6. HYBRID SLM COPILOT (CLOUDFLARE WORKERS AI)
# ==========================
@app.post("/api/ai/draft-email")
async def generate_supplier_email(
    req: DraftEmailRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _check_slm_rate_limit(request)
    sim = (
        db.query(SimulationRun)
        .filter(SimulationRun.id == req.simulation_id, SimulationRun.user_id == user.id)
        .first()
    )
    if not sim:
        raise HTTPException(status_code=404, detail="Simulation not found in your workspace.")

    details = json.loads(sim.result_json)
    playbooks = details.get("playbooks") or []
    playbook = next((p for p in playbooks if p.get("strategy_type") == req.strategy_type), None)
    if not playbook:
        raise HTTPException(status_code=404, detail="Recovery playbook not found for this simulation.")

    return await draft_supplier_email(
        store_name=user.store_name,
        sim_name=sim.name,
        predicted_delay_days=sim.predicted_delay_days,
        affected_skus=details.get("affected_skus") or [],
        playbook=playbook,
    )


@app.post("/api/ai/copilot")
async def operations_copilot(
    req: CopilotQuestionRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _check_slm_rate_limit(request)
    overview = dashboard_overview(user=user, db=db)
    suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
    routes = db.query(ShippingRoute).filter(ShippingRoute.user_id == user.id).all()
    products = db.query(Product).filter(Product.user_id == user.id).all()
    sup_by_id = {s.id: s for s in suppliers}
    route_by_sup = {r.supplier_id: r for r in routes}

    product_catalog = []
    for p in products[:15]:
        sup = sup_by_id.get(p.primary_supplier_id)
        rt = route_by_sup.get(p.primary_supplier_id)
        product_catalog.append({
            "sku": p.sku,
            "name": p.name,
            "stock": p.current_stock,
            "daily_sales": p.daily_sales_rate,
            "days_left": round(p.current_stock / max(0.1, p.daily_sales_rate), 1),
            "price": p.selling_price,
            "supplier": sup.name if sup else "Unknown",
            "factory_city": f"{sup.city}, {sup.country}" if sup else "Unknown",
            "route": f"{rt.origin_port} -> {rt.destination_port} ({rt.transport_mode}, {rt.transit_days}d)" if rt else "Unknown",
            "warehouse": p.warehouse_name,
        })

    compact_facts = {
        "store_name": overview.get("store_name"),
        "operation_scope": getattr(user, "operation_scope", "global") or "global",
        "operation_country": getattr(user, "operation_country", None),
        "kpis": overview.get("kpis"),
        "products": product_catalog,
        "urgent_products": overview.get("urgent_products", [])[:5],
        "top_alerts": [
            {
                "title": a.get("title"),
                "region": a.get("region"),
                "port": a.get("port_name"),
                "severity": a.get("severity"),
                "category": a.get("category"),
            }
            for a in overview.get("top_alerts", [])[:4]
        ],
        "recent_simulations": [
            {
                "name": s.get("name"),
                "predicted_delay_days": s.get("predicted_delay_days"),
                "revenue_at_risk": s.get("total_revenue_at_risk"),
            }
            for s in overview.get("recent_simulations", [])[:2]
        ],
    }
    return await answer_copilot_question(
        req.question.strip(),
        compact_facts,
        history=req.history,
    )


@app.get("/api/ai/health")
async def ai_slm_health():
    """Quick live diagnostic to verify Cloudflare Workers AI token & model connectivity."""
    from .slm_engine import _call_cloudflare_slm
    text, engine = await _call_cloudflare_slm(
        "Reply with exactly OK.",
        "Ping",
        max_tokens=10,
    )
    return {"live_slm_active": bool(text), "engine": engine}
