"""The yeast catalog: a read-only file in the repo, validated when this module is imported."""

from pathlib import Path
from typing import Annotated

from pydantic import Field, TypeAdapter

from app.models import Yeast
from app.services.catalog import parse_entries

_FILE = Path(__file__).parents[1] / "catalog" / "yeasts.json"
_ADAPTER = TypeAdapter(Annotated[list[Yeast], Field(max_length=200)])


def parse_catalog(raw: bytes) -> list[Yeast]:
    """Raises ValueError on a bad entry or a repeated id."""
    return parse_entries(_ADAPTER, raw)


CATALOG = parse_catalog(_FILE.read_bytes())


def is_known_strain(yeast_id: str) -> bool:
    return any(s.id == yeast_id for s in CATALOG)
