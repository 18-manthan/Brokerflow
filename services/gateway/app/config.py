from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    api_gateway_port: int = 3000
    identity_service_url: str = "http://localhost:3001"
    broker_service_url: str = "http://localhost:3003"
    marketplace_service_url: str = "http://localhost:3004"
    execution_service_url: str = "http://localhost:3005"
    portfolio_service_url: str = "http://localhost:3006"
    risk_service_url: str = "http://localhost:3007"
    notification_service_url: str = "http://localhost:3008"
    billing_service_url: str = "http://localhost:3009"
    ai_service_url: str = "http://localhost:3010"
    admin_service_url: str = "http://localhost:3011"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
