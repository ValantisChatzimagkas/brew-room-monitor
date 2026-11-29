from functools import lru_cache
from typing import Literal, Self

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All config comes from env vars (locally the root .env, loaded by make).

    Never read os.environ elsewhere.
    """

    # hide_input_in_errors: otherwise a validation error prints the raw env values (secrets).
    model_config = SettingsConfigDict(extra="ignore", hide_input_in_errors=True)

    environment: Literal["local", "test", "production"] = "local"
    database_url: str = "postgresql+psycopg://brew:brew@localhost:5432/brew"
    # User sign-in (docs/decisions/0001): the issuer must equal the token's `iss` exactly.
    # Unset (or empty) means user routes return 401, never "skip verification".
    auth_issuer: str | None = None
    auth_audience: str | None = None
    # Optional: unset (or empty) turns the batch assistant off. SecretStr keeps it out of reprs.
    anthropic_api_key: SecretStr | None = None

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def assistant_available(self) -> bool:
        return bool(self.anthropic_api_key and self.anthropic_api_key.get_secret_value())

    @model_validator(mode="after")
    def _auth_config(self) -> Self:
        # Messages never echo the values.
        if bool(self.auth_issuer) != bool(self.auth_audience):
            raise ValueError("AUTH_ISSUER and AUTH_AUDIENCE must be set together")
        if self.is_production:
            if not self.auth_issuer:
                raise ValueError("AUTH_ISSUER and AUTH_AUDIENCE are required in production")
            if not self.auth_issuer.startswith("https://"):
                raise ValueError("AUTH_ISSUER must start with https:// in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # values come from env
