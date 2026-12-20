import math
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, Row, func
from sqlalchemy import select as select_columns  # sqlmodel's `select` types at most 4 columns
from sqlmodel import Session, col

from app.models import Batch, Metric, Reading, utcnow

# Fixed, not the batch start or `since`: buckets stay on clock boundaries across refreshes.
BUCKET_ORIGIN = datetime(2000, 1, 1, tzinfo=UTC)


def batch_readings_filter(batch: Batch) -> tuple[ColumnElement[bool], ...]:
    """Conditions selecting a batch's readings: its device within [started_at, ended_at).

    Membership is derived, not stamped. Start is inclusive, end exclusive, and an open batch
    runs to now.
    """
    return (
        col(Reading.device_id) == batch.device_id,
        col(Reading.recorded_at) >= batch.started_at,
        col(Reading.recorded_at) < (batch.ended_at or utcnow()),
    )


def reading_buckets(
    session: Session,
    batch: Batch,
    metric: Metric,
    size: timedelta,
    *,
    since: datetime | None = None,
    until: datetime | None = None,
    origin: datetime = BUCKET_ORIGIN,
) -> Sequence[Row[datetime, float, float, float]]:
    """`(bucket start, avg, min, max)` of the batch's readings per non-empty bucket, oldest first.

    `since` (inclusive) and `until` (exclusive) narrow the batch's window.
    """
    value = col(Reading.value)
    # Built once and reused: psycopg binds each copy's params separately, and Postgres would
    # then reject the select as not in GROUP BY.
    bucket_start = func.date_bin(size, col(Reading.recorded_at), origin)
    query = (
        select_columns(bucket_start, func.avg(value), func.min(value), func.max(value))
        .where(*batch_readings_filter(batch), col(Reading.metric) == metric)
        .group_by(bucket_start)
        .order_by(bucket_start)
    )
    if since is not None:
        query = query.where(col(Reading.recorded_at) >= since)
    if until is not None:
        query = query.where(col(Reading.recorded_at) < until)
    return session.execute(query).all()


def bucket_count(start: datetime, end: datetime, size: timedelta) -> int:
    """The most grid-aligned buckets a window of this span can touch."""
    if end <= start:
        return 0
    return math.ceil((end - start) / size) + 1
