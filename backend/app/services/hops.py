"""The hop catalog: a read-only file in the repo, validated when this module is imported."""

from pathlib import Path
from typing import Annotated

from pydantic import Field, TypeAdapter

from app.models import Hop
from app.services.catalog import parse_entries

_FILE = Path(__file__).parents[1] / "catalog" / "hops.json"
_ADAPTER = TypeAdapter(Annotated[list[Hop], Field(max_length=200)])


def parse_catalog(raw: bytes) -> list[Hop]:
    """Raises ValueError on a bad entry, a repeated id or name, or an unknown substitute."""
    hops = parse_entries(_ADAPTER, raw)
    names = {h.name for h in hops}
    if len({name.casefold() for name in names}) != len(hops):
        raise ValueError("duplicate hop name")
    for hop in hops:
        if not set(hop.substitutes) <= names - {hop.name}:
            raise ValueError(f"{hop.id}: a substitute is not another hop's name")
    return hops


CATALOG = parse_catalog(_FILE.read_bytes())
