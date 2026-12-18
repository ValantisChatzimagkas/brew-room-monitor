import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Yeast
from app.services.yeasts import parse_catalog

_GOOD: dict[str, Any] = {
    "id": "lab-strain-1",
    "producer": "Lab",
    "product_id": "S1",
    "name": "Lab Strain 1",
    "type": "ale",
    "form": "dry",
    "temperature_min_c": 18,
    "temperature_max_c": 22,
    "attenuation_min_pct": 70,
    "attenuation_max_pct": 75,
    "flocculation": "medium low",
    "alcohol_tolerance_min_pct": 9,
    "alcohol_tolerance_max_pct": 11,
    "pof": False,
    "sta1": None,
    "notes": "Clean.",
    "best_for": ["Pale Ale"],
    "source_url": "https://example.com/strain",
    "source_checked_on": "2026-11-29",
}

_FIELDS = {
    "id",
    "producer",
    "product_id",
    "name",
    "type",
    "form",
    "temperature_min_c",
    "temperature_max_c",
    "attenuation_min_pct",
    "attenuation_max_pct",
    "flocculation",
    "alcohol_tolerance_min_pct",
    "alcohol_tolerance_max_pct",
    "pof",
    "sta1",
    "notes",
    "best_for",
    "source_url",
    "source_checked_on",
}


def _parse(*entries: dict[str, Any]) -> list[Yeast]:
    return parse_catalog(json.dumps(entries).encode())


def test_list_yeasts(client: TestClient, user_headers: dict[str, str]) -> None:
    res = client.get("/api/v1/yeasts", headers=user_headers)
    assert res.status_code == 200
    strains = {s["id"]: s for s in res.json()}
    assert len(strains) == len(res.json()) >= 25  # ids are unique
    for strain in strains.values():
        assert set(strain) == _FIELDS, strain["id"]
        assert strain["source_url"].startswith("https://"), strain["id"]
    us05 = strains["fermentis-us-05"]
    assert (us05["temperature_min_c"], us05["temperature_max_c"]) == (18, 26)


@pytest.mark.parametrize(
    "changes",
    [
        {"source_url": None},
        {"notes": "  "},
        {"temperature_min_c": 23},  # above max
        {"attenuation_min_pct": 76},
        {"alcohol_tolerance_min_pct": 12},
        {"alcohol_tolerance_min_pct": None},  # max without min
        {"temperature_max_c": 125.1},  # outside the sensor range
        {"name": "x" * 65},
        {"id": "Lab Strain"},  # not a slug
        {"best_for": []},
        {"surprise": 1},
    ],
)
def test_catalog_rejects_bad_entries(changes: dict[str, Any]) -> None:
    assert _parse(_GOOD)  # the unmutated entry is valid, so only the change can fail
    with pytest.raises(ValueError):
        _parse({**_GOOD, **changes})


def test_catalog_rejects_a_missing_source_and_a_duplicate_id() -> None:
    without_source = {k: v for k, v in _GOOD.items() if k != "source_url"}
    for entries in ([without_source], [_GOOD, _GOOD]):
        with pytest.raises(ValueError):
            _parse(*entries)
