from typing import Any

import pytest
from fastapi.testclient import TestClient

TOLERANCE = {
    "original_gravity": 0.001,
    "final_gravity": 0.001,
    "abv_pct": 0.15,
    "color_srm": 0.2,
    "ibu": 0.5,
}


def _fermentable(
    amount_g: float, yield_pct: float, color_lovibond: float, type_: str = "grain"
) -> dict[str, Any]:
    return {
        "name": "malt",
        "type": type_,
        "color_lovibond": color_lovibond,
        "yield_pct": yield_pct,
        "amount_g": amount_g,
    }


def _hop(amount_g: float, alpha_acid_pct: float, boil_time_min: float) -> dict[str, Any]:
    return {
        "name": "hop",
        "alpha_acid_pct": alpha_acid_pct,
        "amount_g": amount_g,
        "boil_time_min": boil_time_min,
    }


def _recipe(**fields: Any) -> dict[str, Any]:
    """A valid recipe body; `fields` override it."""
    return {
        "name": "pale ale",
        "volume_l": 20,
        "brewhouse_efficiency_pct": 70,
        "fermentable_additions": [_fermentable(4000, 80, 2)],
        "hop_additions": [_hop(30, 6, 60)],
        "yeast": {"name": "ale yeast", "attenuation_pct": 75},
        **fields,
    }


def _create_and_read(
    client: TestClient, headers: dict[str, str], body: dict[str, Any]
) -> dict[str, Any]:
    created = client.post("/api/v1/recipes", json=body, headers=headers)
    assert created.status_code == 201, created.text
    res = client.get(f"/api/v1/recipes/{created.json()['id']}", headers=headers)
    assert res.status_code == 200, res.text
    detail: dict[str, Any] = res.json()
    return detail


_JOE_ALE_HOPS = [_hop(42.52, 6.4, 60), _hop(28.35, 4.6, 15)]

# Inputs converted with 1 gal = 3.785411784 L, 1 lb = 453.59237 g, 1 oz = 28.3495 g, and
# yield_pct = published points per lb per gal / 46 * 100.
# Brewer's Friend adds 10 % to Tinseth for pellet hops (docs.brewersfriend.com/recipe-builder/hops),
# which this model does not. Every hop in its three recipes is a pellet, so their published boil
# IBU is divided by 1.1.
_REFERENCE_RECIPES = [
    # Palmer "Joe Ale", partial boil: https://howtobrew.com/section-1/chapter-5
    pytest.param(
        _recipe(
            volume_l=18.927,
            boil_volume_l=11.356,
            brewhouse_efficiency_pct=75,
            fermentable_additions=[_fermentable(2721.55, 86.96, 10, "dry extract")],
            hop_additions=_JOE_ALE_HOPS,
            yeast={"name": "ale yeast", "attenuation_pct": 75},
        ),
        {"original_gravity": 1.048, "ibu": 31},
        id="joe-ale",
    ),
    # https://brewersfriend.com/homebrew/recipe/print/1555395
    pytest.param(
        _recipe(
            volume_l=18.927,
            boil_volume_l=24.605,
            brewhouse_efficiency_pct=65,
            fermentable_additions=[
                _fermentable(1043.26, 82.61, 1.9),
                _fermentable(2267.96, 83.04, 2),
                _fermentable(226.8, 80.43, 8),
                _fermentable(1224.7, 81.09, 1.7),
            ],
            hop_additions=[_hop(14.17, 3.75, 60), _hop(14.17, 3.75, 30)],
            yeast={"name": "weizen yeast", "attenuation_pct": 74},
        ),
        {
            "original_gravity": 1.052,
            "final_gravity": 1.013,
            "abv_pct": 5.0,
            "color_srm": 4.3,
            "ibu": 13.8 / 1.1,
        },
        id="weizen",
    ),
    # https://brewersfriend.com/homebrew/recipe/print/1617501
    pytest.param(
        _recipe(
            volume_l=21,
            boil_volume_l=27.35,
            brewhouse_efficiency_pct=73,
            fermentable_additions=[
                _fermentable(450, 71.96, 300),
                _fermentable(900, 69.57, 2.2),
                _fermentable(2500, 80.43, 2),
            ],
            hop_additions=[_hop(70, 4, 60)],
            yeast={"name": "ale yeast", "attenuation_pct": 80},
        ),
        {
            "original_gravity": 1.040,
            "final_gravity": 1.008,
            "abv_pct": 4.2,
            "color_srm": 23.7,
            "ibu": 40.4 / 1.1,
        },
        id="dry-stout",
    ),
    # https://brewersfriend.com/homebrew/recipe/print/1361410, boil hops only (21.9 + 11.22 + 7.24)
    pytest.param(
        _recipe(
            volume_l=250,
            boil_volume_l=258.68,
            brewhouse_efficiency_pct=70,
            fermentable_additions=[
                _fermentable(20000, 82.61, 3),
                _fermentable(40000, 81.52, 1.87),
                _fermentable(1000, 73.91, 57),
                _fermentable(4000, 80.43, 3.5),
            ],
            hop_additions=[_hop(150, 15.1, 60), _hop(100, 15.1, 30), _hop(100, 15.1, 15)],
            yeast={"name": "ale yeast", "attenuation_pct": 81},
        ),
        {
            "original_gravity": 1.057,
            "final_gravity": 1.010,
            "abv_pct": 6.2,
            "color_srm": 5.6,
            "ibu": 40.36 / 1.1,
        },
        id="ipa",
    ),
]


@pytest.mark.parametrize(("body", "published"), _REFERENCE_RECIPES)
def test_reference_recipes(
    client: TestClient,
    user_headers: dict[str, str],
    body: dict[str, Any],
    published: dict[str, float],
) -> None:
    detail = _create_and_read(client, user_headers, body)

    assert {key: detail[key] for key in body} == body
    for number, expected in published.items():
        actual = detail["numbers"][number]
        assert actual == pytest.approx(expected, abs=TOLERANCE[number]), number


def test_ibu_uses_og_without_a_boil_volume(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    # Palmer's utilizations at gravity 1.080 (0.176 and 0.087) give 25 + 6 IBU for Joe Ale's hops.
    body = _recipe(
        volume_l=18.927,
        fermentable_additions=[_fermentable(4535.92, 86.96, 10, "dry extract")],
        hop_additions=_JOE_ALE_HOPS,
    )
    numbers = _create_and_read(client, user_headers, body)["numbers"]
    assert numbers["original_gravity"] == pytest.approx(1.080, abs=0.001)
    assert numbers["ibu"] == pytest.approx(31, abs=0.5)


def test_efficiency_applies_to_grain_only(client: TestClient, user_headers: dict[str, str]) -> None:
    def points(type_: str) -> float:
        body = _recipe(
            brewhouse_efficiency_pct=50,
            fermentable_additions=[_fermentable(4000, 80, 2, type_)],
        )
        og: float = _create_and_read(client, user_headers, body)["numbers"]["original_gravity"]
        return og - 1

    grain = points("grain")
    for type_ in ("sugar", "dry extract"):
        assert grain == pytest.approx(points(type_) / 2), type_


def test_create_rejects_out_of_bounds(client: TestClient, user_headers: dict[str, str]) -> None:
    def fermentable(**fields: Any) -> dict[str, Any]:
        return _recipe(fermentable_additions=[{**_fermentable(4000, 80, 2), **fields}])

    def hop(**fields: Any) -> dict[str, Any]:
        return _recipe(hop_additions=[{**_hop(30, 6, 60), **fields}])

    def yeast(**fields: Any) -> dict[str, Any]:
        return _recipe(yeast={"name": "ale yeast", "attenuation_pct": 75, **fields})

    def without(key: str) -> dict[str, Any]:
        return {k: v for k, v in _recipe().items() if k != key}

    bad_bodies = [
        *(_recipe(**{f: v}) for f in ("volume_l", "boil_volume_l") for v in (0, -1, 0.05, 10001)),
        *(fermentable(amount_g=v) for v in (0, -1, 10_000_001)),
        *(hop(amount_g=v) for v in (0, -1, 100_001)),
        *(hop(boil_time_min=v) for v in (0, -1, 601)),
        *(fermentable(color_lovibond=v) for v in (-1, 2001)),
        *(_recipe(brewhouse_efficiency_pct=v) for v in (-1, 101)),
        *(yeast(attenuation_pct=v) for v in (-1, 101)),
        *(fermentable(yield_pct=v) for v in (-1, 101)),
        *(hop(alpha_acid_pct=v) for v in (-1, 101)),
        _recipe(fermentable_additions=[]),
        without("fermentable_additions"),
        _recipe(fermentable_additions=[_fermentable(100, 80, 2)] * 31),
        _recipe(hop_additions=[_hop(1, 6, 60)] * 31),
        *(_recipe(name=v) for v in (" ", "x" * 65)),
        *(fermentable(name=v) for v in (" ", "x" * 65)),
        *(hop(name=v) for v in (" ", "x" * 65)),
        *(yeast(name=v) for v in (" ", "x" * 65)),
        fermentable(type="malt"),
        _recipe(volume_l="NaN"),
        hop(amount_g="NaN"),
        without("yeast"),
    ]
    for body in bad_bodies:
        res = client.post("/api/v1/recipes", json=body, headers=user_headers)
        assert res.status_code == 422, body


def test_accepts_boundary_values(client: TestClient, user_headers: dict[str, str]) -> None:
    def numbers(body: dict[str, Any]) -> dict[str, float]:
        result: dict[str, float] = _create_and_read(client, user_headers, body)["numbers"]
        return result

    no_sugars = numbers(_recipe(brewhouse_efficiency_pct=0, boil_volume_l=None))
    assert no_sugars["original_gravity"] == no_sugars["final_gravity"] == 1
    numbers(_recipe(brewhouse_efficiency_pct=100))
    unfermented = numbers(_recipe(yeast={"name": "none", "attenuation_pct": 0}))
    assert unfermented["final_gravity"] == unfermented["original_gravity"]
    numbers(_recipe(yeast={"name": "all", "attenuation_pct": 100}))

    no_hops = _recipe(fermentable_additions=[_fermentable(4000, 80, 0)])
    del no_hops["hop_additions"]
    result = numbers(no_hops)
    assert result["ibu"] == 0
    assert result["color_srm"] == 0


def test_other_users_recipe_is_404(
    client: TestClient, user_headers: dict[str, str], other_user_headers: dict[str, str]
) -> None:
    recipe_id = client.post("/api/v1/recipes", json=_recipe(), headers=user_headers).json()["id"]

    for url, headers in (
        (f"/api/v1/recipes/{recipe_id}", other_user_headers),
        (f"/api/v1/recipes/{recipe_id + 1}", user_headers),
    ):
        res = client.get(url, headers=headers)
        assert res.status_code == 404, url
        assert res.json() == {"detail": "Recipe not found"}


def test_list_recipes(
    client: TestClient, user_headers: dict[str, str], other_user_headers: dict[str, str]
) -> None:
    def names(**params: int) -> list[str]:
        res = client.get("/api/v1/recipes", params=params, headers=user_headers)
        assert res.status_code == 200, res.text
        return [r["name"] for r in res.json()]

    assert names() == []
    for name, headers in (
        ("first", user_headers),
        ("second", user_headers),
        ("bob's", other_user_headers),
    ):
        client.post("/api/v1/recipes", json=_recipe(name=name), headers=headers)

    assert names() == ["second", "first"]
    assert names(limit=1) == ["second"]
    for limit in (0, 501):
        res = client.get("/api/v1/recipes", params={"limit": limit}, headers=user_headers)
        assert res.status_code == 422, limit
