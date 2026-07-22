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
    strategy_runner_enabled: bool = Field(default=True, validation_alias="STRATEGY_RUNNER_ENABLED")
    strategy_runner_interval_seconds: int = Field(default=60, validation_alias="STRATEGY_RUNNER_INTERVAL_SECONDS")
    market_data_provider: str = Field(default="twelve_data", validation_alias="MARKET_DATA_PROVIDER")
    finnhub_api_key: str = Field(default="", validation_alias="FINNHUB_API_KEY")
    alpha_vantage_api_key: str = Field(default="", validation_alias="ALPHA_VANTAGE_API_KEY")
    twelve_data_api_key: str = Field(default="", validation_alias="TWELVE_DATA_API_KEY")
    market_data_allow_synthetic: bool = Field(default=False, validation_alias="MARKET_DATA_ALLOW_SYNTHETIC")
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3002"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
