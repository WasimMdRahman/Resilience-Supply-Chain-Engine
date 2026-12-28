import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
ML_DIR = BASE_DIR / "ml"
MODELS_DIR = ML_DIR / "artifacts"

# Load Neon / local env files if present (never overrides explicit environment variables)
load_dotenv(REPO_ROOT / ".env.local", override=False)
load_dotenv(BASE_DIR / ".env", override=False)

_raw_db_url = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'resilience_os.db'}")
# Normalize postgres:// (used by some cloud providers) to postgresql:// for SQLAlchemy 2.0
if _raw_db_url.startswith("postgres://"):
    _raw_db_url = _raw_db_url.replace("postgres://", "postgresql://", 1)

DATABASE_URL = _raw_db_url
SECRET_KEY = os.getenv("SECRET_KEY", "resilience-os-dev-secret-change-in-prod-9f8e7d6c5b4a")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 72

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in FRONTEND_ORIGIN.split(",")
    if origin.strip()
] + ["http://localhost:3000", "http://127.0.0.1:3000"]

# Cloudflare Workers AI (Optional Hybrid SLM Layer — $0/mo free tier: 10,000 Neurons/day)
CF_ACCOUNT_ID = os.getenv("CF_ACCOUNT_ID", "").strip()
CF_API_TOKEN = os.getenv("CF_API_TOKEN", "").strip()
CF_SLM_MODEL = os.getenv("CF_SLM_MODEL", "@cf/meta/llama-3.2-3b-instruct").strip()
