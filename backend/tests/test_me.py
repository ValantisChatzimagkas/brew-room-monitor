import base64
import hashlib
import hmac
import json
import threading
import time
from collections.abc import Callable, Iterator
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit

import anyio.to_thread
import pytest
from cryptography.hazmat.primitives import serialization
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlmodel import Session, func, select

from app import oidc
from app.config import Settings, get_settings
from app.db import engine, get_session
from app.main import app
from app.models import User
from tests.conftest import AUDIENCE, LEFTOVER_ADMIN_TOKEN, FakeIssuer, post_readings

ME = "/api/v1/me"


def _count_users(session: Session) -> int:
    return session.exec(select(func.count()).select_from(User)).one()


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _hand_built(
    header: dict[str, Any], claims: dict[str, Any], sign: Callable[[bytes], bytes]
) -> str:
    signing_input = f"{_b64(json.dumps(header).encode())}.{_b64(json.dumps(claims).encode())}"
    return f"{signing_input}.{_b64(sign(signing_input.encode()))}"


def test_me_returns_the_callers_user_id(client: TestClient, user_headers: dict[str, str]) -> None:
    first = client.get(ME, headers=user_headers)
    assert first.status_code == 200
    assert first.json() == {"id": first.json()["id"]}
    assert isinstance(first.json()["id"], int)

    assert client.get(ME, headers=user_headers).json() == first.json()


def test_one_user_row_per_identity(
    client: TestClient, session: Session, make_user_token: Callable[..., str]
) -> None:
    def call(sub: str) -> int:
        res = client.get(ME, headers={"Authorization": f"Bearer {make_user_token(sub)}"})
        assert res.status_code == 200
        return int(res.json()["id"])

    alice = call("auth0|alice")
    assert call("auth0|alice") == alice
    assert _count_users(session) == 1

    assert call("auth0|bob") != alice
    assert _count_users(session) == 2


@pytest.mark.parametrize(
    "claims",
    [
        {"aud": [AUDIENCE, "https://tenant.auth0.com/userinfo"]},  # Auth0 issues both
        {"sub": "x" * 255},
    ],
)
def test_accepts_valid_token_variants(
    client: TestClient, make_user_token: Callable[..., str], claims: dict[str, Any]
) -> None:
    res = client.get(ME, headers={"Authorization": f"Bearer {make_user_token(**claims)}"})
    assert res.status_code == 200


def _bad_authorization(
    issuer: FakeIssuer,
    make_user_token: Callable[..., str],
    device_headers: dict[str, str],
) -> dict[str, dict[str, str]]:
    now = int(time.time())
    public_pem = issuer.key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    claims: dict[str, Any] = {
        "iss": issuer.url,
        "aud": AUDIENCE,
        "sub": "auth0|alice",
        "iat": now,
        "exp": now + 300,
    }
    # Hand-built with the real kid, so they reach jwt.decode and fail only on the RS256 pin.
    none_alg = _hand_built({"alg": "none", "typ": "JWT", "kid": issuer.kid}, claims, lambda _: b"")
    hs256 = _hand_built(
        {"alg": "HS256", "typ": "JWT", "kid": issuer.kid},
        claims,
        lambda data: hmac.new(public_pem, data, hashlib.sha256).digest(),
    )
    tokens = {
        "expired": make_user_token(exp=now - 3600),
        "wrong issuer": make_user_token(iss="https://evil.example/"),
        "wrong audience": make_user_token(aud="https://other.example"),
        "other key, real kid": issuer.sign(claims, key=issuer.other_key),
        "unknown kid": issuer.sign(claims, kid="nope"),
        "alg none": none_alg,
        "hs256 with public key": hs256,
        "missing exp": make_user_token(exp=None),
        "missing sub": make_user_token(sub=None),
        "empty sub": make_user_token(sub=""),
        "256-char sub": make_user_token(sub="x" * 256),
        "former admin token": LEFTOVER_ADMIN_TOKEN,
        "not a jwt": "nope",
    }
    headers = {name: {"Authorization": f"Bearer {token}"} for name, token in tokens.items()}
    return {"no header": {}, "device token": device_headers, **headers}


def test_rejects_bad_tokens(
    client: TestClient,
    session: Session,
    issuer: FakeIssuer,
    make_user_token: Callable[..., str],
    device_headers: dict[str, str],
) -> None:
    normal_401 = client.get("/api/v1/devices")
    assert normal_401.status_code == 401
    users_before = _count_users(session)  # the device fixture's owner

    for case, headers in _bad_authorization(issuer, make_user_token, device_headers).items():
        res = client.get(ME, headers=headers)
        assert res.status_code == 401, case
        assert res.json() == normal_401.json(), case
    assert _count_users(session) == users_before


def test_user_routes_fail_closed_without_auth_config(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        environment="test", auth_issuer=None, auth_audience=None
    )
    assert client.get(ME, headers=user_headers).status_code == 401


def test_provider_outage_returns_503_without_leaking(
    client: TestClient, issuer: FakeIssuer, user_headers: dict[str, str]
) -> None:
    issuer.fail = True
    res = client.get(ME, headers=user_headers)
    assert res.status_code == 503
    assert res.json() == {"detail": "Sign-in provider unavailable"}
    assert issuer.url not in res.text


def test_cached_keys_survive_an_outage(
    client: TestClient,
    issuer: FakeIssuer,
    user_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert client.get(ME, headers=user_headers).status_code == 200
    hits = issuer.discovery_hits
    monkeypatch.setattr(oidc, "JWKS_TTL_SECONDS", 0)  # keys are stale; the cooldown stays
    issuer.fail = True

    for _ in range(5):
        assert client.get(ME, headers=user_headers).status_code == 200
    assert issuer.discovery_hits - hits <= 1


@pytest.mark.parametrize(("failing", "status"), [(False, 401), (True, 503)])
def test_unknown_kid_does_not_hammer_the_issuer(
    failing: bool, status: int, client: TestClient, issuer: FakeIssuer
) -> None:
    issuer.fail = failing
    claims = {"iss": issuer.url, "aud": AUDIENCE, "sub": "auth0|alice", "exp": time.time() + 300}
    for kid in ("nope-1", "nope-2"):
        res = client.get(ME, headers={"Authorization": f"Bearer {issuer.sign(claims, kid=kid)}"})
        assert res.status_code == status
    assert issuer.discovery_hits == 1
    assert issuer.jwks_hits == (0 if failing else 1)


def test_rotated_key_is_picked_up(
    client: TestClient,
    issuer: FakeIssuer,
    make_user_token: Callable[..., str],
    user_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert client.get(ME, headers=user_headers).status_code == 200
    monkeypatch.setattr(oidc, "JWKS_TTL_SECONDS", 0)
    monkeypatch.setattr(oidc, "JWKS_MIN_REFETCH_SECONDS", 0)
    issuer.rotate()

    res = client.get(ME, headers={"Authorization": f"Bearer {make_user_token()}"})
    assert res.status_code == 200


def test_reused_issuer_url_gets_its_own_keys(
    client: TestClient, issuer: FakeIssuer, user_headers: dict[str, str]
) -> None:
    # Guards the suite, not the app: FakeIssuer must start cold, or a reused port gives 401.
    assert client.get(ME, headers=user_headers).status_code == 200
    issuer.close()
    second = FakeIssuer(port=urlsplit(issuer.url).port or 0)
    try:
        assert second.url == issuer.url
        claims = {
            "iss": second.url,
            "aud": AUDIENCE,
            "sub": "auth0|alice",
            "exp": time.time() + 300,
        }
        res = client.get(ME, headers={"Authorization": f"Bearer {second.sign(claims)}"})
        assert res.status_code == 200
    finally:
        second.close()


GUARD_SECONDS = 5  # a failing test must fail, not hang


class _Burst:
    """Runs `GET /me` from several threads at once and counts how many reached the app."""

    def __init__(self, client: TestClient, issuer: FakeIssuer) -> None:
        self._client = client
        self._issuer = issuer
        self._arrived = 0
        self._arrivals = threading.Condition()
        self._installed = False
        # Room for the requests of one burst plus a device's ingest.
        self.pool = ThreadPoolExecutor(max_workers=8)

    def _session_per_request(self) -> Iterator[Session]:
        # The shared `session` fixture is one Session for all requests: not thread-safe.
        with self._arrivals:
            self._arrived += 1
            self._arrivals.notify_all()
        with Session(engine) as s:
            yield s

    def submit(self, headers: dict[str, str]) -> Future[Response]:
        if not self._installed:  # lazily, so set-up requests are not counted as arrivals
            app.dependency_overrides[get_session] = self._session_per_request
            self._installed = True
        return self.pool.submit(lambda: self._client.get(ME, headers=headers))

    def wait_arrived(self, n: int) -> None:
        with self._arrivals:
            assert self._arrivals.wait_for(lambda: self._arrived >= n, GUARD_SECONDS)

    def close(self) -> None:
        self._issuer.open()  # a failing test must not leave a request waiting on the gate
        self.pool.shutdown()


@pytest.fixture
def burst(client: TestClient, issuer: FakeIssuer) -> Iterator[_Burst]:
    b = _Burst(client, issuer)
    yield b
    b.close()


@pytest.mark.parametrize(("provider_down", "expected_status"), [(False, 200), (True, 503)])
def test_parallel_first_requests_wait_for_the_one_fetch(
    provider_down: bool,
    expected_status: int,
    burst: _Burst,
    issuer: FakeIssuer,
    user_headers: dict[str, str],
) -> None:
    issuer.hold()
    futures = [burst.submit(user_headers)]
    assert issuer.fetch_started.wait(GUARD_SECONDS)
    futures += [burst.submit(user_headers) for _ in range(4)]
    burst.wait_arrived(5)
    issuer.fail = provider_down
    issuer.open()

    assert [f.result(GUARD_SECONDS).status_code for f in futures] == [expected_status] * 5
    assert issuer.discovery_hits == 1
    assert issuer.jwks_hits == (0 if provider_down else 1)


def test_slow_provider_answers_503_within_the_wait_bound(
    burst: _Burst,
    issuer: FakeIssuer,
    user_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(oidc, "JWKS_COLD_WAIT_SECONDS", 0.05)
    issuer.hold()
    winner = burst.submit(user_headers)
    assert issuer.fetch_started.wait(GUARD_SECONDS)
    waiters = [burst.submit(user_headers) for _ in range(4)]

    # Below the fetch's own 5 s HTTP timeout, so a wait that ignores the bound fails here.
    assert [w.result(timeout=1).status_code for w in waiters] == [503] * 4
    issuer.open()
    assert winner.result(GUARD_SECONDS).status_code == 200
    assert issuer.discovery_hits == 1


def test_capped_cold_waiters_leave_a_thread_for_ingest(
    client: TestClient,
    burst: _Burst,
    issuer: FakeIssuer,
    user_headers: dict[str, str],
    device_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # A backend restart: the device is registered, then the key cache is cold again.
    oidc._provider.cache_clear()
    fetches_before = issuer.discovery_hits
    monkeypatch.setattr(oidc, "JWKS_MAX_COLD_WAITERS", 2)  # read when the provider is created

    async def shrink_threadpool() -> None:
        # winner + 2 waiters + 1 spare. The limiter belongs to the client's event loop, which
        # ends with the test.
        anyio.to_thread.current_default_thread_limiter().total_tokens = 4

    assert client.portal is not None
    client.portal.call(shrink_threadpool)

    issuer.hold()
    winner = burst.submit(user_headers)
    assert issuer.fetch_started.wait(GUARD_SECONDS)
    others = [burst.submit(user_headers) for _ in range(4)]
    burst.wait_arrived(5)

    # The cap: two requests wait, the other two answer 503 at once, the gate still closed.
    answered = as_completed(others, GUARD_SECONDS)
    rejected = [next(answered), next(answered)]
    assert [f.result().status_code for f in rejected] == [503, 503]
    assert not winner.done()
    assert sum(f.done() for f in others) == 2

    reading = ("temperature_c", 20.0, datetime(2026, 1, 1, tzinfo=UTC))
    burst.pool.submit(post_readings, client, device_headers, [reading]).result(timeout=2)

    issuer.open()
    waiting = [f for f in others if f not in rejected]
    assert [f.result(GUARD_SECONDS).status_code for f in [winner, *waiting]] == [200] * 3
    assert issuer.discovery_hits - fetches_before == 1
