from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = Field(
        default="postgresql+asyncpg://hft:hft_secret@localhost:5433/hft_admin",
        validation_alias="ADMIN_DATABASE_URL",
    )
    jwt_secret: str = Field(
        default="change-me-in-production-use-long-random-string",
        validation_alias="JWT_SECRET",
    )
    jwt_algorithm: str = "HS256"
    admin_service_port: int = 3011
    execution_service_key: str = Field(
        default="dev-execution-service-key-change-me",
        validation_alias="EXECUTION_SERVICE_KEY",
    )
    identity_service_url: str = Field(
        default="http://localhost:3001",
        validation_alias="IDENTITY_SERVICE_URL",
    )
    marketplace_service_url: str = Field(
        default="http://localhost:3004",
        validation_alias="MARKETPLACE_SERVICE_URL",
    )
    # Health probe targets
    broker_service_url: str = "http://localhost:3003"
    execution_service_url: str = "http://localhost:3005"
    portfolio_service_url: str = "http://localhost:3006"
    risk_service_url: str = "http://localhost:3007"
    notification_service_url: str = "http://localhost:3008"
    billing_service_url: str = "http://localhost:3009"
    ai_service_url: str = "http://localhost:3010"
    gateway_url: str = "http://localhost:3000"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
