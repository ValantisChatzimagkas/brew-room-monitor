from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from tests.conftest import FakeIssuer, issuer_settings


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
    settings = issuer_settings(issuer, anthropic_api_key=key)
    app.dependency_overrides[get_settings] = lambda: settings
    res = client.get("/api/v1/assistant", headers={"Authorization": f"Bearer {make_user_token()}"})
    assert (res.status_code, res.json()) == (200, {"available": available})
