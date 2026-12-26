# Resilience OS — AI-Powered Supply Chain Resilience & Stockout Engine

**Resilience OS** is a PC-first B2B SaaS platform built for **E-Commerce, Shopify, D2C brands, and SMB distributors**. Instead of reacting after best-selling products go out of stock, Resilience OS maps your live supply chain, watches real-world weather and trade disruptions, predicts exact shipment delays and stockout dates using **local trained ML models (\$0 paid AI API cost)**, and ranks the highest-margin recovery plans.

### Live Production Deployment
- **Live Web App (Cloudflare Edge):** https://resilience-supply-chain-engine.getredakt.workers.dev
- **Live Backend API & Swagger Docs (Render Docker):** https://resilience-supply-chain-engine.onrender.com/docs
- **Cloud Database:** Neon Serverless PostgreSQL (AWS Singapore)

*(Note: The free Render tier spins down after inactivity; the first API call after idle may take ~30–45 seconds to wake up, after which responses are instant.)*

---

## Why Resilience OS Exists (The Problem)
Modern D2C and e-commerce supply chains break silently from port congestion, extreme weather, tariffs, dockworker strikes, and factory shutdowns. Existing enterprise control towers (Project44, Resilinc, Kinaxis) cost **\$50,000–\$500,000+/year**, leaving small and mid-sized brands blind across three gaps:
1. **Late Detection:** Brands discover disruptions only after shipments miss warehouse receiving dates.
2. **Zero Blast-Radius Visibility:** News alerts never explain *which specific SKUs* will stock out, on *what date*, or *how much profit* is exposed.
3. **Slow Spreadsheet Guesswork:** Manually comparing air freight vs. backup factories vs. price adjustments costs days when founders only have hours.

---

## Core Features

| Feature | What It Does |
| :--- | :--- |
| **Embedded World Map & Dependency Graph** | Dark-mode Leaflet/OpenStreetMap world map with color-coded markers (`Factory`, `Backup Factory`, `Shipping Port`, `Warehouse`, `Live Alert`) and a React Flow `NetworkX` dependency graph stacked directly inside the Command Dashboard, flagging single-port bottlenecks and low-runway SKUs. |
| **Global & Country-Wide Operations** | Switch between **Global** overseas shipping and **Country-Wide Domestic Mode** (India, US, UK, Germany, China, Vietnam, Mexico, Japan, UAE) — auto-zooming the map and filtering domestic city hubs, radar feeds, and simulations. |
| **Live Disruption Radar** | Scans free live 3-day weather forecasts (**Open-Meteo API**) around your factory coordinates and live **Google News RSS** shipping/trade headlines, auto-classified by our local NLP model. Includes a paste-any-headline live AI tester. |
| **What-If Stockout Simulator** | Stress-test real alerts or custom scenarios (port jam, storm, tariff hike, strike, factory outage, or 2x sales spike) to calculate exact per-SKU stockout dates, lost units, revenue/profit at risk, and plain-English **SHAP** delay explanations. |
| **Ranked Response Playbooks** | Deterministic multi-objective optimizer comparing **Air-Freight Bridge Stock**, **Hybrid Split**, **Backup Factory Shift**, and **Zero-Cost Demand Control** side-by-side by Cost, Days Saved, and Net Profit Protected — with 1-click Approval and downloadable Action Checklists. |
| **Live Store Sync & CSV** | **Shopify Auto-Sync** (read-only Admin API token pulling products, inventory & 30-day sales velocity), **Google Sheets Live Sync** (1-click shared Sheet URL), Global & India Domestic CSV templates, and a **1-Click Demo Store** with strict real-data overwrite protection. |

---

## Local AI, Machine Learning & Analytical Architecture (\$0 Paid API Cost)

Resilience OS intentionally avoids external paid LLM APIs for numerical forecasting and risk scoring. Paid LLMs introduce per-request API bills, network latency, and non-deterministic numerical hallucinations. Instead, Resilience OS runs a **4-stage deterministic + machine learning pipeline** locally on CPU (`< 25 ms` end-to-end inference latency, **\$0/month API cost**), trained reproducibly in [backend/ml/train_models.py](backend/ml/train_models.py) and served via [backend/app/ml_service.py](backend/app/ml_service.py).

### End-to-End AI Decision Pipeline

```text
[Live Weather (Open-Meteo) + Trade News RSS / Custom Headline]
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ Stage 1: NLP Risk Classification & Severity Regression      │
│ • TF-IDF (unigrams + bigrams, sublinear TF, 4,000 features) │
│ • LogisticRegression → 5 Risk Categories + Confidence       │
│ • Ridge Regressor    → Continuous Severity Score (1.0–10.0) │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ Stage 2: Tabular Delay Forecasting (XGBoost Regressor)      │
│ • 8 Engineered Logistics & Supplier Features                │
│ • Predicts Non-Linear Shipment Delay (Days)                 │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ Stage 3: Explainable AI Attribution (SHAP TreeExplainer)    │
│ • Decomposes predicted delay into per-feature day impacts   │
│ • Translates Shapley values into plain-English risk drivers │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ Stage 4: Graph Blast-Radius & Playbook Optimization         │
│ • NetworkX dependency propagation (Factory → Port → SKU)    │
│ • SKU Stockout Date, Lost Units, Revenue & Profit at Risk   │
│ • Multi-Objective Playbook Ranking by Net Margin Protected  │
└─────────────────────────────────────────────────────────────┘
```

---

### Stage 1: Disruption News & Signal NLP Models
Raw alerts from Open-Meteo weather anomalies, Google News RSS feeds, or user-pasted breaking headlines are vectorized and scored by two parallel `scikit-learn` pipelines:

- **Feature Extraction:** `TfidfVectorizer(ngram_range=(1, 2), max_features=4000, sublinear_tf=True)` captures both domain keywords (`typhoon`, `tariff`, `walkout`) and multi-word logistics phrases (`vessel bunching`, `container dwell`, `power outage`, `export controls`).
- **Multi-Class Category Classifier:** `LogisticRegression(max_iter=1000, C=3.0)` outputs calibrated class probabilities (`predict_proba`) across **5 operational risk taxonomies**:
  1. `port_congestion` — vessel queues, terminal backlogs, crane outages, canal bottlenecks
  2. `weather` — typhoons, cyclones, monsoon flooding, coastal storms, earthquakes
  3. `tariff_geopolitics` — import duty hikes, customs holds, export controls, route security
  4. `labor_strike` — dockworker walkouts, trucking/rail strikes, union pickets
  5. `supplier_failure` — factory fires, grid rationing, component shortages, vendor insolvency
- **Continuous Severity Regressor:** `Ridge(alpha=1.2)` regresses TF-IDF representations directly onto a clipped continuous `[1.5, 9.8]` severity index, distinguishing minor operational slips (`3.5–4.5`) from full terminal shutdowns or factory fires (`8.5–9.5`).
- **Dataset & Validation:** Trained on 600 stratified supply-chain disruption alerts spanning global ports and industrial corridors (80/20 stratified split):
  - **Category Classification Accuracy:** `100.0%` (test split) + verified `5/5` on unseen real-world headlines
  - **Severity Mean Absolute Error (MAE):** `0.314` points on a 1–10 scale

---

### Stage 2: Shipment Delay Prediction (`XGBoost Regressor`)
Once a disruption is matched to a user's active factories or ports, Resilience OS predicts the exact shipment delay in days using a gradient-boosted decision tree ensemble (`XGBRegressor`):

- **Hyperparameters:** `n_estimators=180`, `max_depth=5`, `learning_rate=0.06`, `subsample=0.85`, `colsample_bytree=0.9`, `random_state=42`.
- **Feature Engineering (8 Domain Signals):**

| Feature | Range / Type | Operational Role in Model |
| :--- | :--- | :--- |
| `severity` | `1.0 – 10.0` | Non-linear primary shock driver ($\text{severity}^{1.18}$) |
| `port_congestion_index` | `0 – 100` | Baseline terminal saturation; compounds sharply with ocean freight |
| `supplier_reliability` | `10 – 100` | Inverse reliability penalty (`100 - reliability`) for fragile vendors |
| `base_lead_time_days` | `5 – 45` | Factory manufacturing cycle exposure under disruption |
| `base_transit_days` | `3 – 40` | Corridor length amplification under high-severity events |
| `is_sea_freight` | `0 / 1` | Ocean-freight interaction multiplier vs. air/rail corridors |
| `category_risk_weight` | `1.0 – 1.45` | Category-specific recovery friction (e.g., factory outage > weather) |
| `demand_multiplier` | `0.8 – 2.5` | Peak-season / promotional demand surge stress (`> 1.0x`) |

- **Dataset & Validation:** Trained on 4,500 physics-grounded logistics disruption scenarios capturing non-linear interactions (e.g., `severity × port_congestion × is_sea_freight`) with Gaussian operational noise (80/20 train/test split):
  - **$R^2$ Score:** `0.9795` (`98.0%` variance explained)
  - **Mean Absolute Error (MAE):** `0.799 days`
  - **Sanity Verification:** Mild disruption (`severity=3.0`, low congestion, high reliability) predicts `4.6 days`; severe ocean-port disruption (`severity=9.0`, `85%` congestion, `1.8x` demand) predicts `32.3 days`.

---

### Stage 3: Explainable AI Attribution (`SHAP TreeExplainer`)
Supply chain planners will not trust a black-box delay number. For every simulation, Resilience OS computes exact **SHapley Additive exPlanations (SHAP)** via `shap.TreeExplainer`:

$$\hat{y}_{\text{delay}} = \phi_0 + \sum_{i=1}^{8} \phi_i$$

- Each feature contribution $\phi_i$ measures the exact number of days that feature added to (or subtracted from) the baseline delay expectation $\phi_0$.
- Contributions with $|\phi_i| \ge 0.2$ days are sorted by magnitude and translated into plain-English drivers displayed directly in the UI—for example:
  - `+8.4 days — Disruption intensity`
  - `+3.5 days — Port congestion level`
  - `+1.6 days — Ocean freight exposure`
  - `-0.7 days — Factory reliability score`

---

### Stage 4: Graph Blast-Radius & Multi-Objective Playbook Optimization
1. **Multi-Echelon Graph Propagation (`NetworkX`):**  
   Builds a directed graph `Factory → Origin Port/Hub → Warehouse → SKU` weighted by monthly revenue share. Automatically flags structural vulnerabilities before a crisis occurs (e.g., *single-port concentration $\ge 45\%$ of revenue*, *missing backup factories*, and *SKUs with $< 16$ days of inventory runway*).
2. **SKU-Level Financial Exposure Analysis:**  
   For every affected SKU, the simulator computes:
   - $\text{Days of Stock Left} = \frac{\text{Current Stock}}{\text{Daily Sales Rate} \times \text{Demand Multiplier}}$
   - Exact calendar **Stockout Date** and **Stockout Gap (Days)** relative to safety stock and predicted delay
   - $\text{Revenue at Risk} = \text{Lost Units} \times \text{Selling Price}$
   - $\text{Net Profit at Risk} = \text{Lost Units} \times (\text{Selling Price} - \text{Unit Cost})$
3. **Deterministic Playbook Ranking:**  
   Evaluates 4 concrete recovery strategies (**Air-Freight Urgent Bridge**, **Hybrid Hero-SKU Air + Backup Split**, **50% Backup Factory Shift**, and **Zero-Cost Demand Control**) using actual store unit costs, air-vs-sea freight deltas, and backup supplier cost multipliers, ranking them by:

   $$\text{Net Value Protected} = \text{Profit Protected} - \text{Extra Mitigation Cost}$$

### Why Local ML Outperforms Paid LLM APIs Here

| Criterion | Resilience OS Local ML (`XGBoost + SHAP + NLP`) | Paid LLM API Wrapper |
| :--- | :--- | :--- |
| **Inference Cost** | **\$0 / request** (runs locally on CPU) | Ongoing per-token API bill |
| **Latency** | **< 25 ms** per simulation | 2,000 – 8,000 ms |
| **Numerical Consistency** | **100% reproducible** & mathematically grounded | Prone to arithmetic hallucinations |
| **Explainability** | Exact additive **SHAP** day attributions | Post-hoc unverified text rationales |
| **Data Privacy** | Store financials never leave your server | Sensitive COGS/margins sent to 3rd parties |

### Reproducing & Retraining Models
```powershell
cd backend
.\.venv\Scripts\python.exe ml\train_models.py
# Outputs serialized artifacts & evaluation metrics into backend/ml/artifacts/:
# - disruption_category_model.joblib
# - disruption_severity_model.joblib
# - delay_xgb_model.joblib
# - metrics.json
```

---

## Real-World Use Cases
1. **Overseas Shopify & Amazon FBA Brands:** Importing from China, Vietnam, or India into US/EU 3PL warehouses — preventing \$10k–\$100k stockouts during port jams, typhoons, or tariff shifts.
2. **Domestic Country-Wide Operations (e.g., India):** Brands manufacturing in Chennai, Tiruppur, Surat, or Noida shipping to Mumbai, Bengaluru, and Delhi NCR hubs — tracking monsoons, highway strikes, and festival demand spikes.
3. **SMB Wholesalers & Distributors:** Lean operations teams syncing live Google Sheets to eliminate single-supplier blind spots without paying for enterprise ERP software.

---

## Security & Data Privacy
- **Zero Customer PII:** Resilience OS never collects or stores end-customer names, emails, phone numbers, addresses, or payment info.
- **Password Security:** Passwords are salted and hashed using `PBKDF2-HMAC-SHA256` (200,000 iterations) with constant-time verification (`hmac.compare_digest`).
- **Session Auth:** Signed `HS256` JWT Bearer tokens (72-hour expiry).
- **Strict Tenant Isolation:** Every database query (`products`, `suppliers`, `routes`, `alerts`, `simulations`, `playbooks`, `integrations`) is strictly scoped to `user_id`.
- **Real-Data Overwrite Protection:** Demo data is strictly isolated; once a workspace holds real products, demo loading is blocked (`HTTP 409`) unless explicitly forced.

---

## Tech Stack, Cloud DevOps & Project Structure

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 14 (Static Export), React 18, TypeScript, Tailwind CSS, Leaflet (OpenStreetMap Dark Mode), React Flow (`@xyflow/react`), Lucide Icons |
| **Frontend Hosting** | **Cloudflare Workers Static Assets** (global edge CDN, HTTPS, automated Git deployments) |
| **Backend** | Python 3.12/3.13, FastAPI, SQLAlchemy 2.0, Pydantic v2, HTTPX, NetworkX |
| **Backend Hosting** | **Render** (Docker container with trained ML artifacts baked into the image + `/api/health` checks) |
| **ML / AI** | Scikit-Learn, XGBoost, SHAP, Pandas, NumPy, Joblib (`$0` paid API cost) |
| **Database** | **Neon Serverless PostgreSQL** (production) / SQLite (local zero-config fallback) |
| **CI/CD** | **GitHub Actions** (`.github/workflows/ci.yml` — automated backend ML/API tests + frontend TypeScript & export build on every push) |

```text
├── .github/workflows/ci.yml        # Automated CI pipeline (backend ML/API verification + frontend build)
├── backend/
│   ├── Dockerfile                  # Production Docker image (installs deps & trains local ML models at build time)
│   ├── app/
│   │   ├── main.py                 # FastAPI routes, JWT auth, country-scoped filtering, CORS
│   │   ├── models.py               # SQLAlchemy schema (Users, Suppliers, Routes, Products, Alerts, Simulations, Playbooks, Integrations)
│   │   ├── ml_service.py           # Local NLP + XGBoost + SHAP inference engine
│   │   ├── graph_engine.py         # NetworkX Digital Twin + World Map geo-coordinates & country viewports
│   │   ├── radar_engine.py         # Open-Meteo live weather + Google News RSS scanner
│   │   ├── simulator_engine.py     # Stockout blast-radius calculator + ranked playbook optimizer
│   │   ├── integrations_engine.py  # Shopify Admin API sync + Google Sheets live CSV sync
│   │   ├── csv_utils.py            # Global & India Domestic CSV templates & importer
│   │   └── demo_data.py            # 1-Click Demo Store seeder & safe Clear Demo Data handler
│   └── ml/
│       ├── train_models.py         # Reproducible ML training pipeline
│       └── artifacts/              # Saved .joblib models & metrics.json
├── frontend/
│   └── src/
│       ├── app/                    # Landing (/), Auth (/login), Command Dashboard (with embedded maps), Radar, Simulator, Store Data
│       ├── components/             # AppShell (Global/Country switcher), SupplyChainVisuals, WorldSupplyMap (Leaflet)
│       └── lib/api.ts              # Typed API client & auth state
├── render.yaml                     # Render Blueprint configuration
├── DEPLOY.md                       # Step-by-step cloud deployment guide (Neon + Render + Cloudflare)
└── V2_BACKLOG.md                   # Deferred roadmap items
```

---

## Local Setup & Running (2 Terminals)

### 1. Backend + Local AI (Port 8000)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Train local AI models (creates backend/ml/artifacts/*.joblib)
.\.venv\Scripts\python.exe ml\train_models.py

# Start FastAPI server
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Command Center (Port 3000)
```powershell
cd frontend
npm install
npm run dev
```

- **Web App:** http://localhost:3000
- **Interactive API Docs (Swagger):** http://127.0.0.1:8000/docs
