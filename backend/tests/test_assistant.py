from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app
from tests.conftest import AUDIENCE, FakeIssuer


@pytest.mark.parametrize(
    ("key", "available"),
    [(None, False), ("", False), ("sk-test", True)],
)
def test_reports_whether_the_assistant_is_available(
    client: TestClient,
    issuer: FakeIssuer,
    make_user_token: Callable[..., str],
    key: str | None,
    available: bool,
) -> None:
    # Keeps the `issuer` fixture's sign-in values; only the key differs.
    app.dependency_overrides[get_settings] = lambda: Settings(
        environment="test",
        auth_issuer=issuer.url,
        auth_audience=AUDIENCE,
        anthropic_api_key=key,
    )
    res = client.get("/api/v1/assistant", headers={"Authorization": f"Bearer {make_user_token()}"})
    assert (res.status_code, res.json()) == (200, {"available": available})
