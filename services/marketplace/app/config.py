from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = Field(
        default="postgresql+asyncpg://hft:hft_secret@localhost:5433/hft_marketplace",
        validation_alias="MARKETPLACE_DATABASE_URL",
    )
    jwt_secret: str = "change-me-in-production-use-long-random-string"
    jwt_algorithm: str = "HS256"
    marketplace_service_port: int = 3004
    billing_service_url: str = "http://localhost:3009"
    identity_service_url: str = Field(
        default="http://localhost:3001",
        validation_alias="IDENTITY_SERVICE_URL",
    )
    execution_service_key: str = Field(
        default="dev-execution-service-key-change-me",
        validation_alias="EXECUTION_SERVICE_KEY",
    )
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
