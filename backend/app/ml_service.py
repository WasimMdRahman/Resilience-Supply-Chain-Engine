"""Local ML inference service ($0 paid API cost) with plain-English SHAP explanations."""

import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import shap

from .config import MODELS_DIR

CATEGORY_WEIGHTS = {
    "weather": 1.15,
    "port_congestion": 1.35,
    "tariff_geopolitics": 1.25,
    "labor_strike": 1.40,
    "supplier_failure": 1.45,
}

CATEGORY_LABELS = {
    "weather": "Extreme Weather",
    "port_congestion": "Port Congestion",
    "tariff_geopolitics": "Tariff / Trade Policy",
    "labor_strike": "Labor Strike",
    "supplier_failure": "Factory / Supplier Issue",
}

FEATURE_PLAIN_LABELS = {
    "severity": "Disruption intensity",
    "port_congestion_index": "Port congestion level",
    "supplier_reliability": "Factory reliability score",
    "base_lead_time_days": "Factory production lead time",
    "base_transit_days": "Normal shipping transit time",
    "is_sea_freight": "Ocean freight exposure",
    "category_risk_weight": "Disruption type impact",
    "demand_multiplier": "Extra sales demand pressure",
}


class LocalMLService:
    def __init__(self):
        self.cat_model = None
        self.sev_model = None
        self.delay_model = None
        self.feature_names = []
        self.explainer = None
        self.metrics = {}
        self._loaded = False

    def load(self):
        if self._loaded:
            return
        cat_path = MODELS_DIR / "disruption_category_model.joblib"
        sev_path = MODELS_DIR / "disruption_severity_model.joblib"
        delay_path = MODELS_DIR / "delay_xgb_model.joblib"
        metrics_path = MODELS_DIR / "metrics.json"

        if not (cat_path.exists() and sev_path.exists() and delay_path.exists()):
            # Auto-train on first run if artifacts are missing
            from ml.train_models import main as train_main
            train_main()

        self.cat_model = joblib.load(cat_path)
        self.sev_model = joblib.load(sev_path)
        delay_bundle = joblib.load(delay_path)
        self.delay_model = delay_bundle["model"]
        self.feature_names = delay_bundle["feature_names"]
        self.explainer = shap.TreeExplainer(self.delay_model)
        if metrics_path.exists():
            self.metrics = json.loads(metrics_path.read_text())
        self._loaded = True

    def classify_headline(self, text: str) -> dict:
        self.load()
        probs = self.cat_model.predict_proba([text])[0]
        classes = self.cat_model.classes_
        best_idx = int(np.argmax(probs))
        category = str(classes[best_idx])
        confidence = float(probs[best_idx])
        severity = float(np.clip(self.sev_model.predict([text])[0], 1.5, 9.8))
        return {
            "category": category,
            "category_label": CATEGORY_LABELS.get(category, category),
            "confidence": round(confidence, 3),
            "severity": round(severity, 1),
        }

    def predict_delay_with_explanation(
        self,
        severity: float,
        port_congestion_index: float,
        supplier_reliability: float,
        base_lead_time_days: float,
        base_transit_days: float,
        is_sea_freight: bool,
        disruption_category: str,
        demand_multiplier: float = 1.0,
    ) -> dict:
        self.load()
        cat_weight = CATEGORY_WEIGHTS.get(disruption_category, 1.2)
        row = pd.DataFrame([{
            "severity": float(severity),
            "port_congestion_index": float(port_congestion_index),
            "supplier_reliability": float(supplier_reliability),
            "base_lead_time_days": float(base_lead_time_days),
            "base_transit_days": float(base_transit_days),
            "is_sea_freight": 1.0 if is_sea_freight else 0.0,
            "category_risk_weight": float(cat_weight),
            "demand_multiplier": float(demand_multiplier),
        }])[self.feature_names]

        pred_days = float(np.clip(self.delay_model.predict(row)[0], 0.5, 45.0))
        shap_vals = self.explainer.shap_values(row)[0]

        contributions = []
        for feat, val in zip(self.feature_names, shap_vals):
            impact = round(float(val), 1)
            if abs(impact) < 0.2:
                continue
            direction = "+" if impact > 0 else ""
            plain_label = FEATURE_PLAIN_LABELS.get(feat, feat)
            contributions.append({
                "feature": feat,
                "label": plain_label,
                "impact_days": impact,
                "summary": f"{direction}{impact} days — {plain_label}",
            })

        contributions.sort(key=lambda x: abs(x["impact_days"]), reverse=True)

        return {
            "predicted_delay_days": round(pred_days, 1),
            "explanations": contributions[:4],
        }


ml_service = LocalMLService()
