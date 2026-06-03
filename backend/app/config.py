"""
Application settings using pydantic-settings.
Reads from environment variables or .env file.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Database
    DATABASE_URL: str = "postgresql+psycopg2://opsoft:opsoft@localhost:5432/opsoft_db"

    # App
    APP_NAME: str = "OpSoft Backend API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # CORS - Frontend origin
    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://localhost:3001"]


settings = Settings()
