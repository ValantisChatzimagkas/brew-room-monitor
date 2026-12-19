import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Hop
from app.services.hops import parse_catalog

_GOOD: dict[str, Any] = {
    "id": "lab-hop",
    "name": "Lab Hop",
    "aliases": ["LH 1"],
    "origin": "Germany",
    "purpose": "dual",
    "alpha_acid_min_pct": 5,
    "alpha_acid_max_pct": 7,
    "beta_acid_min_pct": 3,
    "beta_acid_max_pct": 4,
    "total_oil_min_ml_per_100g": 0.8,
    "total_oil_max_ml_per_100g": 1.2,
    "aroma_tags": ["floral"],
    "best_for": ["Pilsner"],
    "notes": "Mild.",
    "substitutes": [],
    "source_url": "https://example.com/hop",
    "source_checked_on": "2026-12-19",
}

_OTHER: dict[str, Any] = {**_GOOD, "id": "other-hop", "name": "Other Hop"}


def _parse(*entries: dict[str, Any]) -> list[Hop]:
    return parse_catalog(json.dumps(entries).encode())


def test_list_hops(client: TestClient, user_headers: dict[str, str]) -> None:
    res = client.get("/api/v1/hops", headers=user_headers)
    assert res.status_code == 200
    hops = {h["id"]: h for h in res.json()}
    assert len(hops) == len(res.json()) >= 30  # ids are unique
    for hop in hops.values():
        assert set(hop) == set(_GOOD), hop["id"]
        assert hop["source_url"].startswith("https://"), hop["id"]
    cascade = hops["cascade"]
    assert (cascade["alpha_acid_min_pct"], cascade["alpha_acid_max_pct"]) == (5.1, 8.5)
    motueka = hops["motueka"]
    assert motueka["total_oil_min_ml_per_100g"] is None
    assert motueka["total_oil_max_ml_per_100g"] is None


@pytest.mark.parametrize(
    "changes",
    [
        {"source_url": None},
        {"alpha_acid_min_pct": 8},  # above max
        {"beta_acid_min_pct": 5},
        {"total_oil_min_ml_per_100g": 1.3},
        {"beta_acid_min_pct": None},  # half a range
        {"total_oil_max_ml_per_100g": None},
        {"alpha_acid_min_pct": None, "alpha_acid_max_pct": None},
        {"notes": "  "},
        {"aroma_tags": []},
        {"best_for": []},
        {"purpose": "flavour"},
        {"name": "x" * 65},
        {"id": "Lab Hop"},  # not a slug
        {"surprise": 1},
    ],
)
def test_catalog_rejects_bad_entries(changes: dict[str, Any]) -> None:
    assert _parse(_GOOD)  # the unmutated entry is valid, so only the change can fail
    with pytest.raises(ValueError):
        _parse({**_GOOD, **changes})


def test_catalog_rejects_missing_source_duplicates_and_bad_substitutes() -> None:
    assert _parse(_GOOD, {**_OTHER, "substitutes": ["Lab Hop"]})
    without_source = {k: v for k, v in _GOOD.items() if k != "source_url"}
    for entries in (
        [without_source],
        [_GOOD, {**_OTHER, "id": "lab-hop"}],
        [_GOOD, {**_OTHER, "name": "LAB HOP"}],
        [{**_GOOD, "substitutes": ["Lab Hop"]}],  # itself
        [{**_GOOD, "substitutes": ["Nowhere"]}],
    ):
        with pytest.raises(ValueError):
            _parse(*entries)
