"""What the read-only catalogs share: validating a file's entries."""

from pydantic import TypeAdapter

from app.models import Hop, Yeast


def parse_entries[T: Yeast | Hop](adapter: TypeAdapter[list[T]], raw: bytes) -> list[T]:
    """Raises ValueError on a bad entry or a repeated id."""
    entries = adapter.validate_json(raw)
    if len({e.id for e in entries}) != len(entries):
        raise ValueError("duplicate catalog id")
    return entries
