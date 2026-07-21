from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = Field(
        default="postgresql+asyncpg://hft:hft_secret@localhost:5433/hft_execution",
        validation_alias="EXECUTION_DATABASE_URL",
    )
    jwt_secret: str = "change-me-in-production-use-long-random-string"
    jwt_algorithm: str = "HS256"
    execution_service_port: int = 3005
    broker_service_url: str = "http://localhost:3003"
    marketplace_service_url: str = "http://localhost:3004"
    risk_service_url: str = "http://localhost:3007"
    notification_service_url: str = "http://localhost:3008"
    execution_service_key: str = Field(
        default="dev-execution-service-key-change-me",
        validation_alias="EXECUTION_SERVICE_KEY",
    )
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
