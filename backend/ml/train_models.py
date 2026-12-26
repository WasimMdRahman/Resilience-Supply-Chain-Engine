"""
Train and save Resilience OS's two local AI models ($0 paid API cost):
1. Disruption News/Alert NLP Classifier + Severity Estimator (TF-IDF + LogisticRegression + Ridge)
2. Shipment Delay Predictor (XGBoost Regressor + SHAP Explainability)
"""

import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import accuracy_score, mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from xgboost import XGBRegressor

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)


def build_nlp_dataset() -> pd.DataFrame:
    """Curated, realistic supply-chain disruption headline dataset across 5 categories."""
    templates = {
        "port_congestion": [
            ("Container vessel backlog builds outside {port} with {n}-day anchorage waits", 7.8),
            ("Severe terminal congestion at {port} slows container unloading", 8.4),
            ("Vessel bunching and yard density spike at {port} container terminal", 7.2),
            ("Canal transit restrictions create major shipping bottleneck for {region} cargo", 8.8),
            ("Crane maintenance outage slows berth operations at {port}", 6.3),
            ("Blank sailings and equipment shortage delay ocean freight from {port}", 7.0),
            ("Port dwell times climb 40% at {port} ahead of peak season", 6.8),
            ("Minor vessel queue reported at {port}, modest 2-day delay expected", 4.2),
            ("Gridlock at {port} gate terminals stalls drayage trucks and containers", 7.9),
            ("Trans-Pacific container ships divert due to extreme {port} congestion", 8.6),
            ("Container chassis shortage worsens freight backlog at {port}", 6.5),
            ("Shipping lane bottleneck slows export shipments leaving {region}", 7.1),
        ],
        "weather": [
            ("Super typhoon forces full closure of {port} and coastal factories in {region}", 9.2),
            ("Heavy monsoon flooding disrupts highway freight corridors around {region}", 7.4),
            ("Tropical cyclone warning suspends maritime loading at {port}", 8.5),
            ("Severe coastal storm and high winds halt crane operations at {port}", 7.8),
            ("Earthquake near {region} industrial zone triggers safety inspections at plants", 8.9),
            ("Torrential rainfall causes landslides blocking trucking routes from {region}", 7.1),
            ("Extreme heatwave strains power grid across {region} manufacturing belt", 6.4),
            ("Dense fog briefly delays morning vessel departures at {port}", 3.8),
            ("Hurricane approaching shipping corridor threatens {port} operations", 8.6),
            ("Flash floods submerge warehouse access roads outside {region}", 7.3),
            ("Seasonal storm surge slows coastal barge traffic into {port}", 6.0),
            ("Severe thunderstorm delays air cargo departures from {region}", 5.4),
        ],
        "tariff_geopolitics": [
            ("Government announces 25% tariff hike on consumer goods imported from {region}", 8.7),
            ("New customs inspections slow export clearance for {region} electronics", 6.9),
            ("Trade restrictions and export controls imposed on components from {region}", 8.5),
            ("Red Sea geopolitical tensions force container ships to reroute around Africa", 9.0),
            ("Sudden import duty increase raises landed costs on {region} apparel and gear", 7.6),
            ("Border security checks extend cross-border freight transit times in {region}", 6.2),
            ("Sanctions update triggers compliance holds on shipments originating in {region}", 8.1),
            ("Proposed tariff review creates customs uncertainty for {region} exporters", 6.5),
            ("Maritime security advisory raises war-risk surcharges on {region} shipping lanes", 7.9),
            ("Trade policy shift requires new origin certificates at {port} customs", 5.8),
            ("Embargo threat disrupts sourcing contracts with {region} manufacturers", 8.8),
            ("Customs system upgrade causes minor paperwork delays at {port}", 4.1),
        ],
        "labor_strike": [
            ("Dockworkers union launches indefinite strike shutting down {port}", 9.1),
            ("Port terminal workers walk out over wage dispute at {port}", 8.3),
            ("Trucking union strike halts inland container transport across {region}", 7.9),
            ("Rail freight workers announce 72-hour strike disrupting {region} cargo", 7.4),
            ("Warehouse staff picket slows order fulfillment and container stuffing in {region}", 6.7),
            ("Customs officers work-to-rule protest slows clearance at {port}", 6.4),
            ("Labor negotiations stall at {port}, raising risk of weekend walkout", 5.6),
            ("Factory workers strike halts assembly lines in {region} industrial park", 8.0),
            ("Brief 24-hour union demonstration slows gate traffic at {port}", 4.8),
            ("Port pilots refuse overtime amid contract talks at {port}", 6.1),
            ("Logistics drivers protest fuel costs blocking highways into {port}", 7.2),
            ("Stevedore strike forces ocean carriers to skip calls at {port}", 8.7),
        ],
        "supplier_failure": [
            ("Major fire halts production at key electronics factory in {region}", 9.3),
            ("Industrial power outage forces 5-day manufacturing shutdown in {region}", 7.9),
            ("Component shortage stalls assembly lines for {region} suppliers", 7.5),
            ("Key Tier-1 manufacturer in {region} files for bankruptcy protection", 9.0),
            ("Quality defect recall forces batch rework and shipping halt in {region}", 7.1),
            ("Raw material shortage delays fabric and packaging production in {region}", 6.8),
            ("Equipment breakdown slows injection molding output at {region} plant", 5.9),
            ("Factory audit suspension pauses export shipments from {region} vendor", 7.4),
            ("Sudden energy rationing cuts factory shifts by 40% in {region}", 7.6),
            ("Minor machinery maintenance causes 2-day production slip in {region}", 3.9),
            ("Sub-supplier insolvency disrupts battery and chip deliveries in {region}", 8.2),
            ("Water supply shortage slows textile dyeing mills in {region}", 6.6),
        ],
    }

    places = [
        ("Shenzhen", "Yantian Port"),
        ("Shanghai", "Shanghai Port"),
        ("Vietnam", "Cat Lai Port"),
        ("Tiruppur", "Chennai Port"),
        ("India", "Nhava Sheva Port"),
        ("Mexico", "Manzanillo Port"),
        ("China", "Ningbo Port"),
        ("Taiwan", "Kaohsiung Port"),
        ("Los Angeles", "Los Angeles Port"),
        ("Europe", "Rotterdam Port"),
    ]

    rows = []
    rng = np.random.default_rng(42)
    for category, items in templates.items():
        for template, base_sev in items:
            for region, port in places:
                n = int(rng.integers(4, 14))
                text = template.format(region=region, port=port, n=n)
                sev = float(np.clip(base_sev + rng.normal(0, 0.35), 1.5, 9.8))
                rows.append({"text": text, "category": category, "severity": round(sev, 2)})

    return pd.DataFrame(rows)


def train_nlp_models() -> dict:
    df = build_nlp_dataset()
    X_train, X_test, y_cat_train, y_cat_test, y_sev_train, y_sev_test = train_test_split(
        df["text"], df["category"], df["severity"], test_size=0.2, random_state=42, stratify=df["category"]
    )

    cat_pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=4000, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=1000, C=3.0)),
    ])
    cat_pipeline.fit(X_train, y_cat_train)
    cat_preds = cat_pipeline.predict(X_test)
    cat_acc = float(accuracy_score(y_cat_test, cat_preds))

    sev_pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=4000, sublinear_tf=True)),
        ("reg", Ridge(alpha=1.2)),
    ])
    sev_pipeline.fit(X_train, y_sev_train)
    sev_preds = np.clip(sev_pipeline.predict(X_test), 1.0, 10.0)
    sev_mae = float(mean_absolute_error(y_sev_test, sev_preds))

    joblib.dump(cat_pipeline, ARTIFACTS_DIR / "disruption_category_model.joblib")
    joblib.dump(sev_pipeline, ARTIFACTS_DIR / "disruption_severity_model.joblib")

    return {
        "nlp_samples": len(df),
        "nlp_category_accuracy": round(cat_acc, 4),
        "nlp_severity_mae": round(sev_mae, 3),
    }


def train_delay_model() -> dict:
    """Train XGBoost Regressor to predict shipment delay days + support SHAP explainability."""
    rng = np.random.default_rng(42)
    n_samples = 4500

    severity = rng.uniform(1.0, 10.0, n_samples)
    port_congestion = rng.uniform(5.0, 95.0, n_samples)
    supplier_reliability = rng.uniform(45.0, 98.0, n_samples)
    base_lead_time = rng.uniform(7.0, 40.0, n_samples)
    base_transit_days = rng.uniform(4.0, 35.0, n_samples)
    is_sea_freight = rng.integers(0, 2, n_samples).astype(float)
    category_weight = rng.choice([1.0, 1.15, 1.25, 1.35, 1.45], size=n_samples)
    demand_multiplier = rng.uniform(0.8, 2.5, n_samples)

    # Realistic non-linear supply chain delay physics
    delay_days = (
        0.95 * (severity ** 1.18) * category_weight
        + 0.065 * port_congestion * (1.0 + 0.35 * is_sea_freight)
        + 0.12 * (100.0 - supplier_reliability)
        + 0.08 * base_transit_days * (severity / 10.0)
        + 0.04 * base_lead_time * (severity / 10.0)
        + 1.4 * np.maximum(0.0, demand_multiplier - 1.0)
        + 0.015 * severity * port_congestion * is_sea_freight * 0.25
        - 2.2
        + rng.normal(0.0, 0.85, n_samples)
    )
    delay_days = np.clip(delay_days, 0.5, 45.0)

    feature_names = [
        "severity",
        "port_congestion_index",
        "supplier_reliability",
        "base_lead_time_days",
        "base_transit_days",
        "is_sea_freight",
        "category_risk_weight",
        "demand_multiplier",
    ]

    X = pd.DataFrame({
        "severity": severity,
        "port_congestion_index": port_congestion,
        "supplier_reliability": supplier_reliability,
        "base_lead_time_days": base_lead_time,
        "base_transit_days": base_transit_days,
        "is_sea_freight": is_sea_freight,
        "category_risk_weight": category_weight,
        "demand_multiplier": demand_multiplier,
    })

    X_train, X_test, y_train, y_test = train_test_split(X, delay_days, test_size=0.2, random_state=42)

    model = XGBRegressor(
        n_estimators=180,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.9,
        random_state=42,
        n_jobs=2,
    )
    model.fit(X_train, y_train)
    preds = model.predict(X_test)

    mae = float(mean_absolute_error(y_test, preds))
    r2 = float(r2_score(y_test, preds))

    joblib.dump({"model": model, "feature_names": feature_names}, ARTIFACTS_DIR / "delay_xgb_model.joblib")

    return {
        "delay_samples": n_samples,
        "delay_xgb_mae_days": round(mae, 3),
        "delay_xgb_r2": round(r2, 4),
    }


def main():
    print("Training Resilience OS local AI models ($0 API)...")
    nlp_metrics = train_nlp_models()
    delay_metrics = train_delay_model()
    all_metrics = {**nlp_metrics, **delay_metrics}
    (ARTIFACTS_DIR / "metrics.json").write_text(json.dumps(all_metrics, indent=2))
    print("Training complete! Metrics:")
    print(json.dumps(all_metrics, indent=2))


if __name__ == "__main__":
    main()
