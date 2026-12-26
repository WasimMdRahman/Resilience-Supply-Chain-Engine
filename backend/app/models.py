from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    store_name = Column(String(255), nullable=False, default="My Store")
    operation_scope = Column(String(24), nullable=False, default="global")  # global | country
    operation_country = Column(String(120), nullable=True)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    suppliers = relationship("Supplier", back_populates="user", cascade="all, delete-orphan")
    routes = relationship("ShippingRoute", back_populates="user", cascade="all, delete-orphan")
    products = relationship("Product", back_populates="user", cascade="all, delete-orphan")
    alerts = relationship("DisruptionAlert", back_populates="user", cascade="all, delete-orphan")
    simulations = relationship("SimulationRun", back_populates="user", cascade="all, delete-orphan")
    playbooks = relationship("ApprovedPlaybook", back_populates="user", cascade="all, delete-orphan")
    integrations = relationship("SyncIntegration", back_populates="user", cascade="all, delete-orphan")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    country = Column(String(120), nullable=False)
    city = Column(String(120), nullable=False)
    port_name = Column(String(160), nullable=False)
    latitude = Column(Float, nullable=False, default=22.5431)
    longitude = Column(Float, nullable=False, default=114.0579)
    lead_time_days = Column(Integer, nullable=False, default=18)
    reliability_score = Column(Float, nullable=False, default=85.0)  # 0 to 100
    is_backup = Column(Boolean, default=False)
    unit_cost_multiplier = Column(Float, default=1.0)

    user = relationship("User", back_populates="suppliers")
    routes = relationship("ShippingRoute", back_populates="supplier", cascade="all, delete-orphan")


class ShippingRoute(Base):
    __tablename__ = "shipping_routes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    origin_port = Column(String(160), nullable=False)
    destination_port = Column(String(160), nullable=False, default="Los Angeles Port")
    transport_mode = Column(String(32), nullable=False, default="sea")  # sea | air | rail
    transit_days = Column(Integer, nullable=False, default=21)
    sea_freight_cost_per_unit = Column(Float, nullable=False, default=1.8)
    air_freight_cost_per_unit = Column(Float, nullable=False, default=6.5)
    congestion_index = Column(Float, nullable=False, default=30.0)  # 0 to 100

    user = relationship("User", back_populates="routes")
    supplier = relationship("Supplier", back_populates="routes")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    sku = Column(String(100), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    category = Column(String(120), nullable=False, default="General")
    current_stock = Column(Integer, nullable=False, default=500)
    daily_sales_rate = Column(Float, nullable=False, default=25.0)
    unit_cost = Column(Float, nullable=False, default=12.0)
    selling_price = Column(Float, nullable=False, default=39.0)
    safety_stock_days = Column(Integer, nullable=False, default=10)
    primary_supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    backup_supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=True)
    warehouse_name = Column(String(160), nullable=False, default="US West Fulfillment Hub")

    user = relationship("User", back_populates="products")


class DisruptionAlert(Base):
    __tablename__ = "disruption_alerts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    title = Column(String(300), nullable=False)
    source = Column(String(120), nullable=False, default="Global Trade Feed")
    region = Column(String(120), nullable=False)
    port_name = Column(String(160), nullable=True)
    category = Column(String(64), nullable=False)  # weather | port_congestion | tariff_geopolitics | labor_strike | supplier_failure
    severity = Column(Float, nullable=False, default=5.0)  # 1 to 10
    confidence = Column(Float, nullable=False, default=0.85)
    summary = Column(Text, nullable=False)
    is_active = Column(Boolean, default=True)
    detected_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="alerts")


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    trigger_type = Column(String(32), nullable=False, default="what_if")  # live_alert | what_if
    alert_id = Column(Integer, ForeignKey("disruption_alerts.id"), nullable=True)
    disruption_category = Column(String(64), nullable=False)
    affected_region = Column(String(120), nullable=False)
    severity = Column(Float, nullable=False, default=7.0)
    demand_multiplier = Column(Float, nullable=False, default=1.0)
    predicted_delay_days = Column(Float, nullable=False, default=0.0)
    total_revenue_at_risk = Column(Float, nullable=False, default=0.0)
    total_profit_at_risk = Column(Float, nullable=False, default=0.0)
    affected_skus_count = Column(Integer, nullable=False, default=0)
    result_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="simulations")


class ApprovedPlaybook(Base):
    __tablename__ = "approved_playbooks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    simulation_id = Column(Integer, ForeignKey("simulation_runs.id"), nullable=True)
    playbook_title = Column(String(255), nullable=False)
    strategy_type = Column(String(64), nullable=False)
    extra_cost = Column(Float, nullable=False, default=0.0)
    days_saved = Column(Float, nullable=False, default=0.0)
    profit_protected = Column(Float, nullable=False, default=0.0)
    action_steps_json = Column(Text, nullable=False)
    status = Column(String(32), nullable=False, default="approved")  # approved | completed
    approved_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="playbooks")


class SyncIntegration(Base):
    __tablename__ = "sync_integrations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    provider = Column(String(32), nullable=False)  # shopify | google_sheets
    source_url = Column(String(500), nullable=False)
    access_token = Column(String(500), nullable=True)
    default_supplier_name = Column(String(200), nullable=True)
    default_country = Column(String(120), nullable=True)
    default_city = Column(String(120), nullable=True)
    default_port = Column(String(160), nullable=True)
    last_synced_at = Column(DateTime(timezone=True), default=utcnow)
    last_status = Column(String(300), nullable=False, default="Connected")

    user = relationship("User", back_populates="integrations")
