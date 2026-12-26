from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    postgres_dsn: str = "postgresql://admin:adminpassword@localhost:5432/mymovielib"
    mongo_uri: str = "mongodb://admin:adminpassword@localhost:27017/"
    mongo_db: str = "mymovielib"
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "adminpassword"

    # Auth & JWT
    jwt_secret: str = "dev-mymovielib-change-me-in-production"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days

    # Google OAuth (optional in local dev; enables real Google Identity Services when set)
    google_client_id: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
