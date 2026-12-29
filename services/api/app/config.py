from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    database_url: str
    redis_url: str = "redis://127.0.0.1:6379/0"
    secret_key: str
    minio_endpoint: str = "127.0.0.1:9000"
    minio_access_key: str
    minio_secret_key: str
    minio_bucket: str = "danesh"
    runner_url: str = "http://127.0.0.1:8100"
    runner_token: str = ""
    renderer_url: str = "http://127.0.0.1:8200"
    renderer_token: str = ""
    allowed_origins: str = "http://localhost:8080"
    cookie_secure: bool = True
    access_minutes: int = 15
    refresh_days: int = 30
    admin_username: str = ""
    admin_password: str = ""
    rate_limit_factor: int = 1  # raise only for load tests

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


settings = Settings()  # type: ignore[call-arg]
if len(settings.secret_key) < 32:
    raise RuntimeError("SECRET_KEY must be at least 32 characters")
