"""The yeast catalog: a read-only file in the repo, validated when this module is imported."""

from pathlib import Path
from typing import Annotated

from pydantic import Field, TypeAdapter

from app.models import Yeast

_FILE = Path(__file__).parents[1] / "catalog" / "yeasts.json"
_ADAPTER = TypeAdapter(Annotated[list[Yeast], Field(max_length=200)])


def parse_catalog(raw: bytes) -> list[Yeast]:
    """Raises ValueError on a bad entry or a repeated id."""
    strains = _ADAPTER.validate_json(raw)
    if len({s.id for s in strains}) != len(strains):
        raise ValueError("duplicate yeast id")
    return strains


CATALOG = parse_catalog(_FILE.read_bytes())


def is_known_strain(yeast_id: str) -> bool:
    return any(s.id == yeast_id for s in CATALOG)
