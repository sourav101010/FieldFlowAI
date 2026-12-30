from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# FieldFlow's own "Web application" client. Not a secret: every website with a Google button shows its Client ID.
GOOGLE_CLIENT_ID = "710697606460-a929ffpoukjcm79rhr4ad9qva5naq6ha.apps.googleusercontent.com"
INSECURE_SECRETS = {"dev-only-change-me", "change-me-to-a-long-random-string", "change-me-to-a-long-string"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://fieldflow:fieldflow@localhost:5432/fieldflow"
    secret_key: str = "dev-only-change-me"
    access_token_minutes: int = 60
    environment: str = "development"  # development | production
    auto_create_tables: bool = False  # prefer Alembic: `alembic upgrade head`
    login_max_attempts: int = 5
    login_window_seconds: int = 300
    invite_expire_hours: int = 72
    # For "Continue with Google". The website and the app both read it from the backend.
    google_client_id: str = GOOGLE_CLIENT_ID
    # The AI assistant and AI quote drafts stay off while this is empty. Free key: https://aistudio.google.com/apikey
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"  # AI quotes; also questions when the fast one doesn't answer
    gemini_fast_model: str = "gemini-3.5-flash-lite"  # questions; also AI quotes when the other one doesn't answer
    gemini_url: str = "https://generativelanguage.googleapis.com/v1beta"
    ai_chat_max: int = 20  # questions one person can ask within ai_chat_window_seconds
    ai_chat_window_seconds: int = 300
    # Finds the address of a point on the map. Empty: only the district is filled in.
    geocode_url: str = "https://nominatim.openstreetmap.org"
    map_tiles_url: str = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"  # the pictures the map is made of
    # Invitations are also emailed when these are set. Gmail: your address and an "app password"
    # (https://myaccount.google.com/apppasswords), not the normal password. Empty: the owner sends the code.
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    vat_percent: float = 15  # added to plan prices ("BDT + VAT")
    # Web addresses allowed to call the API from a browser, comma separated.
    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    # Online payment. Without a store ID and password only the practice payment page works.
    # The admin can type both on the website (Google, AI and payment).
    sslcommerz_store_id: str = ""
    sslcommerz_store_password: str = ""
    sslcommerz_url: str = "https://sandbox.sslcommerz.com"  # real money: https://securepay.sslcommerz.com
    # Where the payer's browser comes back to.
    api_url: str = "http://localhost:8000"
    web_url: str = "http://localhost:5173"

    @field_validator("google_client_id")
    @classmethod
    def own_client_when_empty(cls, value: str) -> str:
        return value.strip() or GOOGLE_CLIENT_ID  # older .env files have an empty GOOGLE_CLIENT_ID line

    @property
    def online_payment(self) -> bool:
        return bool(self.sslcommerz_store_id and self.sslcommerz_store_password)

    @property
    def practice_payment(self) -> bool:
        """Without a store, payments can be tried out with a page of our own. No money moves, so never on a real site."""
        return not self.online_payment and self.environment.lower() != "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    def validate_runtime(self) -> None:
        """Refuse to boot in production with a weak or default secret key."""
        if self.environment.lower() == "production":
            if self.secret_key in INSECURE_SECRETS or len(self.secret_key) < 32:
                raise RuntimeError(
                    "SECRET_KEY is missing, default, or shorter than 32 characters. "
                    "Set a long random SECRET_KEY before running in production."
                )


settings = Settings()
