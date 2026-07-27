from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


_REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(
        default="postgresql+asyncpg://hft:hft_secret@localhost:5433/hft_ai",
        validation_alias="AI_DATABASE_URL",
    )
    jwt_secret: str = Field(
        default="change-me-in-production-use-long-random-string",
        validation_alias="JWT_SECRET",
    )
    jwt_algorithm: str = "HS256"
    ai_service_port: int = 3010
    marketplace_service_url: str = Field(
        default="http://localhost:3004",
        validation_alias="MARKETPLACE_SERVICE_URL",
    )
    execution_service_key: str = Field(
        default="dev-execution-service-key-change-me",
        validation_alias="EXECUTION_SERVICE_KEY",
    )
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]
    finnhub_api_key: str = Field(default="", validation_alias="FINNHUB_API_KEY")
    alpha_vantage_api_key: str = Field(default="", validation_alias="ALPHA_VANTAGE_API_KEY")
    twelve_data_api_key: str = Field(default="", validation_alias="TWELVE_DATA_API_KEY")
    market_data_provider: str = Field(default="twelve_data", validation_alias="MARKET_DATA_PROVIDER")
    market_data_allow_synthetic: bool = Field(
        default=False,
        validation_alias="MARKET_DATA_ALLOW_SYNTHETIC",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
