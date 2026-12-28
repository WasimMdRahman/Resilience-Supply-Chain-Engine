from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)
    store_name: str = Field(default="My D2C Store", max_length=160)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    store_name: str
    operation_scope: str = "global"
    operation_country: Optional[str] = None
    is_demo: bool = False

    model_config = {"from_attributes": True}


class OperationModeUpdate(BaseModel):
    operation_scope: str = Field(pattern="^(global|country)$")
    operation_country: Optional[str] = None


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    store_name: str = Field(min_length=1, max_length=160)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class WipeDataRequest(BaseModel):
    confirmation: str = Field(min_length=1, max_length=40)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Store Entities ---
class SupplierCreate(BaseModel):
    name: str
    country: str
    city: str
    port_name: str
    latitude: float = 22.5431
    longitude: float = 114.0579
    lead_time_days: int = Field(ge=1, le=120, default=18)
    reliability_score: float = Field(ge=10, le=100, default=85.0)
    is_backup: bool = False
    unit_cost_multiplier: float = Field(ge=0.5, le=3.0, default=1.0)
    destination_port: str = "Los Angeles Port"
    transport_mode: str = "sea"
    transit_days: int = Field(ge=1, le=90, default=20)
    sea_freight_cost_per_unit: float = Field(ge=0.1, default=2.0)
    air_freight_cost_per_unit: float = Field(ge=0.5, default=7.5)
    congestion_index: float = Field(ge=0, le=100, default=35.0)


class SupplierOut(BaseModel):
    id: int
    name: str
    country: str
    city: str
    port_name: str
    latitude: float
    longitude: float
    lead_time_days: int
    reliability_score: float
    is_backup: bool
    unit_cost_multiplier: float

    model_config = {"from_attributes": True}


class ProductCreate(BaseModel):
    sku: str
    name: str
    category: str = "General"
    current_stock: int = Field(ge=0)
    daily_sales_rate: float = Field(gt=0)
    unit_cost: float = Field(gt=0)
    selling_price: float = Field(gt=0)
    safety_stock_days: int = Field(ge=0, le=90, default=10)
    primary_supplier_id: int
    backup_supplier_id: Optional[int] = None
    warehouse_name: str = "US West Fulfillment Hub"


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    current_stock: Optional[int] = Field(default=None, ge=0)
    daily_sales_rate: Optional[float] = Field(default=None, gt=0)
    unit_cost: Optional[float] = Field(default=None, gt=0)
    selling_price: Optional[float] = Field(default=None, gt=0)
    safety_stock_days: Optional[int] = Field(default=None, ge=0, le=90)
    primary_supplier_id: Optional[int] = None
    backup_supplier_id: Optional[int] = None
    warehouse_name: Optional[str] = None


class ProductOut(BaseModel):
    id: int
    sku: str
    name: str
    category: str
    current_stock: int
    daily_sales_rate: float
    unit_cost: float
    selling_price: float
    safety_stock_days: int
    primary_supplier_id: int
    backup_supplier_id: Optional[int]
    warehouse_name: str

    model_config = {"from_attributes": True}


# --- Alerts ---
class AlertOut(BaseModel):
    id: int
    title: str
    source: str
    region: str
    port_name: Optional[str]
    category: str
    severity: float
    confidence: float
    summary: str
    is_active: bool
    detected_at: datetime

    model_config = {"from_attributes": True}


class CustomHeadlineClassifyRequest(BaseModel):
    headline: str = Field(min_length=5, max_length=400)
    region: str = "Shenzhen"
    port_name: Optional[str] = None


# --- Simulation & Playbooks ---
class SimulationRequest(BaseModel):
    name: Optional[str] = None
    trigger_type: str = "what_if"  # live_alert | what_if
    alert_id: Optional[int] = None
    disruption_category: str = "port_congestion"  # weather | port_congestion | tariff_geopolitics | labor_strike | supplier_failure
    affected_region: str = "Shenzhen"
    severity: float = Field(ge=1.0, le=10.0, default=7.5)
    demand_multiplier: float = Field(ge=0.5, le=4.0, default=1.0)
    extra_manual_delay_days: float = Field(ge=0.0, le=60.0, default=0.0)


class ApprovePlaybookRequest(BaseModel):
    simulation_id: Optional[int] = None
    playbook_title: str
    strategy_type: str
    extra_cost: float
    days_saved: float
    profit_protected: float
    action_steps: List[str]


class PlaybookOut(BaseModel):
    id: int
    simulation_id: Optional[int]
    playbook_title: str
    strategy_type: str
    extra_cost: float
    days_saved: float
    profit_protected: float
    action_steps: List[str]
    status: str
    approved_at: datetime


class SimulationSummaryOut(BaseModel):
    id: int
    name: str
    trigger_type: str
    disruption_category: str
    affected_region: str
    severity: float
    demand_multiplier: float
    predicted_delay_days: float
    total_revenue_at_risk: float
    total_profit_at_risk: float
    affected_skus_count: int
    created_at: datetime
    details: dict[str, Any]


# --- Integrations (V2: Shopify & Google Sheets) ---
class GoogleSheetsSyncRequest(BaseModel):
    sheet_url: str = Field(min_length=10, max_length=500)
    replace_existing: bool = True


class ShopifySyncRequest(BaseModel):
    shop_domain: str = Field(min_length=3, max_length=255)
    access_token: Optional[str] = None
    default_supplier_name: str = "Primary Overseas Factory"
    default_country: str = "China"
    default_city: str = "Shenzhen"
    default_port: str = "Yantian Port"
    replace_existing: bool = False


# --- Hybrid SLM (Cloudflare Workers AI) ---
class DraftEmailRequest(BaseModel):
    simulation_id: int
    strategy_type: str = Field(min_length=2, max_length=64)


class CopilotQuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=400)
    history: Optional[List[dict[str, str]]] = None
