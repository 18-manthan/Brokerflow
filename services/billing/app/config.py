from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = Field(
        default="postgresql+asyncpg://hft:hft_secret@localhost:5433/hft_billing",
        validation_alias="BILLING_DATABASE_URL",
    )
    jwt_secret: str = "change-me-in-production-use-long-random-string"
    jwt_algorithm: str = "HS256"
    billing_service_port: int = 3009
    execution_service_key: str = Field(
        default="dev-execution-service-key-change-me",
        validation_alias="EXECUTION_SERVICE_KEY",
    )
    # Platform take-rate on strategy subscription revenue (0.20 = 20%)
    platform_commission_rate: float = 0.20
    payment_provider: str = "console"  # console mock — swap for Stripe later
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
