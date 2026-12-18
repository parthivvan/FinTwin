import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent


def _resolve_path(raw_path: str) -> str:
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return str(candidate)
    return str((BASE_DIR / candidate).resolve())


default_cache_dir = Path(_resolve_path(os.getenv("HF_HOME", "artifacts/hf-cache")))
default_cache_dir.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("HF_HOME", str(default_cache_dir))
os.environ.setdefault("TRANSFORMERS_CACHE", str(default_cache_dir / "transformers"))
os.environ.setdefault("HF_DATASETS_CACHE", str(default_cache_dir / "datasets"))
Path(os.environ["TRANSFORMERS_CACHE"]).mkdir(parents=True, exist_ok=True)
Path(os.environ["HF_DATASETS_CACHE"]).mkdir(parents=True, exist_ok=True)


import logging
from dataclasses import dataclass, field
from typing import List, Optional

logger = logging.getLogger(__name__)


def _parse_origins(raw_origins: Optional[str]) -> List[str]:
    if not raw_origins:
        return [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ]
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


@dataclass
class Settings:
    base_model_name: str = os.getenv("BASE_MODEL_NAME", "Qwen/Qwen2.5-1.5B-Instruct")
    personalized_model_dir: str = _resolve_path(os.getenv("PERSONALIZED_MODEL_DIR", "artifacts/personalized-fintwin-model"))
    hf_home: str = os.getenv("HF_HOME", str(default_cache_dir))
    dataset_dir: str = _resolve_path(os.getenv("DATASET_DIR", "Datasets"))
    agent_artifacts_dir: str = _resolve_path(os.getenv("AGENT_ARTIFACTS_DIR", "artifacts/agent_models"))
    db_connection_string: str = os.getenv("DB_CONNECTION_STRING", "sqlite+aiosqlite:///./fintwin.db")
    groq_api_key: str = os.getenv("GROQ_API_KEY", "") if os.getenv("FINTWIN_HOSTED_AI_OPT_IN") == "1" else ""
    usd_to_inr_rate: float = float(os.getenv("USD_TO_INR_RATE", "95.91"))
    jwt_secret: str = os.getenv("JWT_SECRET", "your-secret-key-change-in-production")
    jwt_algorithm: str = "HS256"
    jwt_expiration_minutes: int = 60 * 24 * 7
    allowed_origins: List[str] = field(default_factory=lambda: _parse_origins(os.getenv("ALLOWED_ORIGINS")))
    max_upload_size_bytes: int = int(os.getenv("MAX_UPLOAD_SIZE_BYTES", str(10 * 1024 * 1024)))
    max_upload_pdf_pages: int = int(os.getenv("MAX_UPLOAD_PDF_PAGES", "50"))
    max_upload_csv_rows: int = int(os.getenv("MAX_UPLOAD_CSV_ROWS", "5000"))
    upload_rate_limit_per_minute: int = int(os.getenv("UPLOAD_RATE_LIMIT_PER_MINUTE", "10"))
    export_dir: str = _resolve_path(os.getenv("EXPORT_DIR", "artifacts/exports"))

    def __post_init__(self):
        Path(self.export_dir).mkdir(parents=True, exist_ok=True)
        if os.getenv("FINTWIN_ENV", "local").lower() == "production" and len(self.jwt_secret) < 32:
            raise ValueError("Production JWT_SECRET must be at least 32 characters")
        if self.jwt_secret in ("your-secret-key-change-in-production", "dev-secret-key-change-in-production-1234567890", ""):
            if os.getenv("FINTWIN_ENV", "local").lower() == "production":
                raise ValueError("Production requires a deployment-specific JWT_SECRET")
            logger.warning("SECURITY WARNING: Using default or empty JWT_SECRET. Set a secure secret in production.")


settings = Settings()
