"""Database tables + API schemas.

Convention: `XBase` = shared fields, `X` (table=True) = DB row, `XCreate` / `XPublic` = API in/out.
Never return a table model with secrets (e.g. token_hash) directly from a route.
"""

from datetime import UTC, date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Any, NamedTuple, Self

from pydantic import AwareDatetime, ConfigDict, HttpUrl, StringConstraints, model_validator
from sqlalchemy import Column, DateTime, Index, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB, ExcludeConstraint
from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


def tz_column(*, nullable: bool = False) -> Column[datetime]:
    """Every timestamp is timezone-aware UTC. Naive datetimes are a bug."""
    return Column(DateTime(timezone=True), nullable=nullable)


class DeviceKind(StrEnum):
    AMBIENT = "ambient"  # e.g. ESP32 + SHT/BME sensor on a shelf in the brew room
    IN_VESSEL = "in_vessel"  # capsule-style hydrometer floating in the fermenter


class Metric(StrEnum):
    """Unit is part of the name, so values are never ambiguous."""

    TEMPERATURE_C = "temperature_c"
    HUMIDITY_PCT = "humidity_pct"
    PRESSURE_HPA = "pressure_hpa"
    SPECIFIC_GRAVITY = "specific_gravity"
    BATTERY_V = "battery_v"


class BucketSize(StrEnum):
    """A chart's time-bucket size. A query parameter only, never stored."""

    MIN_5 = "5m"
    MIN_15 = "15m"
    MIN_30 = "30m"
    HOUR_1 = "1h"
    HOUR_3 = "3h"
    HOUR_6 = "6h"
    HOUR_12 = "12h"
    DAY_1 = "1d"


def bucket_duration(size: BucketSize) -> timedelta:
    # No `case _`: mypy then fails here when a BucketSize member has no duration.
    match size:
        case BucketSize.MIN_5:
            return timedelta(minutes=5)
        case BucketSize.MIN_15:
            return timedelta(minutes=15)
        case BucketSize.MIN_30:
            return timedelta(minutes=30)
        case BucketSize.HOUR_1:
            return timedelta(hours=1)
        case BucketSize.HOUR_3:
            return timedelta(hours=3)
        case BucketSize.HOUR_6:
            return timedelta(hours=6)
        case BucketSize.HOUR_12:
            return timedelta(hours=12)
        case BucketSize.DAY_1:
            return timedelta(days=1)


class MetricSpec(NamedTuple):
    kinds: frozenset[DeviceKind]  # which device kinds may send this metric
    min_value: float  # inclusive. Sensor-rated, not brewing, range: a 422 drops the whole batch
    max_value: float  # inclusive


def metric_spec(metric: Metric) -> MetricSpec:
    # No `case _`: mypy then fails here when a Metric member has no spec.
    match metric:
        case Metric.TEMPERATURE_C:
            return MetricSpec(
                kinds=frozenset({DeviceKind.AMBIENT, DeviceKind.IN_VESSEL}),
                min_value=-40,
                max_value=125,
            )
        case Metric.HUMIDITY_PCT:
            return MetricSpec(kinds=frozenset({DeviceKind.AMBIENT}), min_value=0, max_value=100)
        case Metric.PRESSURE_HPA:
            return MetricSpec(kinds=frozenset({DeviceKind.AMBIENT}), min_value=300, max_value=1100)
        case Metric.SPECIFIC_GRAVITY:
            return MetricSpec(
                kinds=frozenset({DeviceKind.IN_VESSEL}), min_value=0.980, max_value=1.200
            )
        case Metric.BATTERY_V:
            return MetricSpec(
                kinds=frozenset({DeviceKind.AMBIENT, DeviceKind.IN_VESSEL}),
                min_value=0,
                max_value=5.5,
            )


def _yeast_bound(*, required: bool = False) -> Any:  # Any: what sqlmodel's Field returns
    """A yeast temperature bound, within the temperature_c sensor's range.

    So a range picked from the catalog is never a 422 on a batch.
    """
    spec = metric_spec(Metric.TEMPERATURE_C)
    return Field(default=... if required else None, ge=spec.min_value, le=spec.max_value)


# --- Yeast catalog --------------------------------------------------------


class YeastType(StrEnum):
    ALE = "ale"
    LAGER = "lager"
    WHEAT = "wheat"
    KVEIK = "kveik"


class YeastForm(StrEnum):
    DRY = "dry"
    LIQUID = "liquid"


class Flocculation(StrEnum):
    """BeerJSON's spelling."""

    VERY_LOW = "very low"
    LOW = "low"
    MEDIUM_LOW = "medium low"
    MEDIUM = "medium"
    MEDIUM_HIGH = "medium high"
    HIGH = "high"
    VERY_HIGH = "very high"


class Yeast(SQLModel):
    """One strain of the read-only catalog (`app/catalog/yeasts.json`). Not a table.

    No field has a default, so the file states every `null`.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)  # type: ignore[assignment]

    # A slug. SQLModel's Field silently drops `regex=`/`pattern`, hence StringConstraints.
    id: Annotated[str, StringConstraints(max_length=64, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]
    producer: str
    product_id: str | None
    name: str = Field(max_length=64)  # the cap of a batch's yeast_name
    type: YeastType
    form: YeastForm
    temperature_min_c: float = _yeast_bound(required=True)
    temperature_max_c: float = _yeast_bound(required=True)
    attenuation_min_pct: float = Field(ge=0, le=100)
    attenuation_max_pct: float = Field(ge=0, le=100)
    flocculation: Flocculation | None
    alcohol_tolerance_min_pct: float | None = Field(ge=0, le=100)
    alcohol_tolerance_max_pct: float | None = Field(ge=0, le=100)  # null: "15+" has no top
    pof: bool | None
    sta1: bool | None
    notes: str = Field(min_length=1)
    best_for: list[Annotated[str, StringConstraints(min_length=1)]] = Field(min_length=1)
    source_url: HttpUrl
    source_checked_on: date

    @model_validator(mode="after")
    def _ranges_in_order(self) -> Self:
        low, high = self.alcohol_tolerance_min_pct, self.alcohol_tolerance_max_pct
        if low is None and high is not None:
            raise ValueError("alcohol tolerance max without a min")
        if (
            self.temperature_min_c > self.temperature_max_c
            or self.attenuation_min_pct > self.attenuation_max_pct
            or (low is not None and high is not None and low > high)
        ):
            raise ValueError(f"{self.id}: a range's min is above its max")
        return self


# --- Hop catalog ----------------------------------------------------------


class HopPurpose(StrEnum):
    BITTERING = "bittering"
    AROMA = "aroma"
    DUAL = "dual"


class Hop(SQLModel):
    """One variety of the read-only catalog (`app/catalog/hops.json`). Not a table.

    No field has a default, so the file states every `null`.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)  # type: ignore[assignment]

    # A slug, as on `Yeast`.
    id: Annotated[str, StringConstraints(max_length=64, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]
    name: str = Field(min_length=1, max_length=64)  # the cap of a recipe hop's name
    aliases: list[Annotated[str, StringConstraints(min_length=1)]]
    origin: str = Field(min_length=1)
    purpose: HopPurpose
    alpha_acid_min_pct: float = Field(ge=0, le=100)
    alpha_acid_max_pct: float = Field(ge=0, le=100)
    beta_acid_min_pct: float | None = Field(ge=0, le=100)
    beta_acid_max_pct: float | None = Field(ge=0, le=100)
    total_oil_min_ml_per_100g: float | None = Field(ge=0, le=10)
    total_oil_max_ml_per_100g: float | None = Field(ge=0, le=10)
    aroma_tags: list[Annotated[str, StringConstraints(min_length=1)]] = Field(min_length=1)
    best_for: list[Annotated[str, StringConstraints(min_length=1)]] = Field(min_length=1)
    notes: str = Field(min_length=1)
    substitutes: list[Annotated[str, StringConstraints(min_length=1)]]  # other hops' names
    source_url: HttpUrl
    source_checked_on: date

    @model_validator(mode="after")
    def _ranges_in_order(self) -> Self:
        for low, high in (
            (self.alpha_acid_min_pct, self.alpha_acid_max_pct),
            (self.beta_acid_min_pct, self.beta_acid_max_pct),
            (self.total_oil_min_ml_per_100g, self.total_oil_max_ml_per_100g),
        ):
            if (low is None) != (high is None):
                raise ValueError(f"{self.id}: half a range")
            if low is not None and high is not None and low > high:
                raise ValueError(f"{self.id}: a range's min is above its max")
        return self


# --- Location -------------------------------------------------------------


class LocationBase(SQLModel):
    name: str = Field(min_length=1, max_length=64)  # a room, e.g. "garage"


class Location(LocationBase, table=True):
    # "Garage" and "garage" are the same room, but two owners may each have one.
    __table_args__ = (
        Index("uq_location_owner_name_lower", "owner_id", func.lower(text("name")), unique=True),
    )

    id: int | None = Field(default=None, primary_key=True)
    # Not on LocationBase: the owner is the caller, never part of a payload or a response.
    owner_id: int = Field(foreign_key="app_user.id", ondelete="RESTRICT")


class LocationCreate(LocationBase):
    model_config = ConfigDict(str_strip_whitespace=True)  # type: ignore[assignment]


class LocationPublic(LocationBase):
    id: int


# --- Device ---------------------------------------------------------------


class DeviceBase(SQLModel):
    name: str = Field(min_length=1, max_length=64)
    kind: DeviceKind = Field(sa_type=String(32))  # str, not PG enum: new values need no migration
    # Nullable in the DB so pre-location ambient rows stay valid; the API requires it on create.
    location_id: int | None = Field(default=None, foreign_key="location.id", ondelete="RESTRICT")


class Device(DeviceBase, table=True):
    __table_args__ = (UniqueConstraint("owner_id", "name", name="uq_device_owner_name"),)

    id: int | None = Field(default=None, primary_key=True)
    owner_id: int = Field(foreign_key="app_user.id", ondelete="RESTRICT")
    token_hash: str = Field(max_length=64, unique=True)
    created_at: datetime = Field(default_factory=utcnow, sa_column=tz_column())
    revoked_at: datetime | None = Field(default=None, sa_column=tz_column(nullable=True))

    location: Location | None = Relationship()


class DeviceCreate(DeviceBase):
    @model_validator(mode="after")
    def _ambient_needs_location(self) -> Self:
        # An ambient device measures a room; an in-vessel one gets its place from the vessel later.
        if self.kind == DeviceKind.AMBIENT and self.location_id is None:
            raise ValueError("ambient devices need a location_id")
        return self


class DeviceUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=64)
    location_id: int | None = None

    @model_validator(mode="after")
    def _name_not_null(self) -> Self:
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null")
        return self


class DevicePublic(DeviceBase):
    id: int
    created_at: datetime
    revoked_at: datetime | None
    location: LocationPublic | None


class DeviceCreated(DevicePublic):
    token: str  # plaintext, returned exactly once at creation


# --- Batch ----------------------------------------------------------------


class BatchBase(SQLModel):
    name: str = Field(min_length=1, max_length=64)  # a brew, e.g. "Summer IPA"
    # The yeast's range; both bounds or neither (checked in the router, which sees the stored row).
    yeast_name: str | None = Field(default=None, min_length=1, max_length=64)
    yeast_min_temperature_c: float | None = _yeast_bound()
    yeast_max_temperature_c: float | None = _yeast_bound()
    # The catalog strain the name and range were copied from, if any. No FK: the catalog is a file.
    yeast_id: str | None = Field(default=None, min_length=1, max_length=64)


class Batch(BatchBase, table=True):
    # One brew per device at a time. Enforced by the DB so no writer can skip the check; an open
    # batch runs to infinity. Needs the `btree_gist` extension (created in the migration).
    __table_args__ = (
        ExcludeConstraint(
            ("device_id", "="),
            (
                text("tstzrange(started_at, coalesce(ended_at, 'infinity'::timestamptz), '[)')"),
                "&&",
            ),
            name="ex_batch_device_no_overlap",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    device_id: int = Field(foreign_key="device.id", ondelete="RESTRICT")
    started_at: datetime = Field(default_factory=utcnow, sa_column=tz_column())
    ended_at: datetime | None = Field(default=None, sa_column=tz_column(nullable=True))


class BatchCreate(BatchBase):
    model_config = ConfigDict(str_strip_whitespace=True)  # type: ignore[assignment]

    device_id: int
    started_at: AwareDatetime | None = None  # default: now. Past values backfill a brew.
    ended_at: AwareDatetime | None = None  # omit for a running batch


class BatchUpdate(SQLModel):
    model_config = ConfigDict(str_strip_whitespace=True)  # type: ignore[assignment]

    name: str | None = Field(default=None, min_length=1, max_length=64)
    started_at: AwareDatetime | None = None
    ended_at: AwareDatetime | None = None  # explicit null reopens the batch
    # Explicit null clears the yeast name, range or catalog strain.
    yeast_name: str | None = Field(default=None, min_length=1, max_length=64)
    yeast_min_temperature_c: float | None = _yeast_bound()
    yeast_max_temperature_c: float | None = _yeast_bound()
    yeast_id: str | None = Field(default=None, min_length=1, max_length=64)

    @model_validator(mode="after")
    def _required_not_null(self) -> Self:
        for field in ("name", "started_at"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class BatchPublic(BatchBase):
    id: int
    device_id: int
    started_at: datetime
    ended_at: datetime | None


class AskTurn(SQLModel):
    """One earlier exchange, as the browser kept it: client-supplied, so two strings and no more."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")  # type: ignore[assignment]

    question: str = Field(min_length=1, max_length=1000)
    answer: str = Field(min_length=1, max_length=20000)


class AskRequest(SQLModel):
    model_config = ConfigDict(str_strip_whitespace=True)  # type: ignore[assignment]

    question: str = Field(min_length=1, max_length=1000)
    history: list[AskTurn] = Field(default_factory=list, max_length=10)  # oldest first


class MetricSummary(SQLModel):
    metric: Metric
    count: int
    min_value: float
    max_value: float
    avg_value: float
    latest_value: float
    latest_recorded_at: datetime


class YeastFit(SQLModel):
    """Whole seconds the batch's temperature_c readings spent below, inside, above its yeast range.

    Each reading spans until the next one in the window, capped at 1 h; the newest counts zero.
    Bounds are inside.
    """

    below_s: int
    inside_s: int
    above_s: int


class NoteCode(StrEnum):
    EARLY_WARM = "early_warm"
    EARLY_HOT = "early_hot"
    LATE_COLD = "late_cold"
    SHARP_DROP = "sharp_drop"
    LATE_WARM = "late_warm"
    IN_RANGE = "in_range"


class TemperatureNote(SQLModel):
    """One finding about a batch's temperature_c history against its yeast range.

    Only the code and its numbers: the wording lives in the frontend. Rules and thresholds are in
    `app/services/insights.py`.
    """

    code: NoteCode
    duration_s: int
    delta_c: float | None  # no default, so OpenAPI marks it required (and nullable)


class BatchDetail(BatchPublic):
    metrics: list[MetricSummary]  # one per metric with a reading in the window, by metric name
    yeast_fit: YeastFit | None  # None when the batch has no yeast range
    notes: list[TemperatureNote]  # empty without a yeast range or temperature readings
    ask_available: bool  # a model key is configured, so `/ask` works


# --- Recipe ---------------------------------------------------------------


class FermentableType(StrEnum):
    """BeerJSON's values."""

    DRY_EXTRACT = "dry extract"
    EXTRACT = "extract"
    GRAIN = "grain"
    SUGAR = "sugar"
    FRUIT = "fruit"
    JUICE = "juice"
    HONEY = "honey"
    OTHER = "other"


# Set on every input model: a nested model does not inherit it from RecipeCreate.
_RECIPE_INPUT = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)


class Fermentable(SQLModel):
    model_config = _RECIPE_INPUT  # type: ignore[assignment]

    name: str = Field(min_length=1, max_length=64)
    type: FermentableType
    color_lovibond: float = Field(ge=0, le=2000)
    yield_pct: float = Field(ge=0, le=100)  # percent of sucrose's yield
    amount_g: float = Field(gt=0, le=10_000_000)


class HopAddition(SQLModel):
    model_config = _RECIPE_INPUT  # type: ignore[assignment]

    name: str = Field(min_length=1, max_length=64)
    alpha_acid_pct: float = Field(ge=0, le=100)
    amount_g: float = Field(gt=0, le=100_000)
    boil_time_min: float = Field(gt=0, le=600)


class RecipeYeast(SQLModel):
    """The yeast as copied into a recipe; `Yeast` is a catalog strain."""

    model_config = _RECIPE_INPUT  # type: ignore[assignment]

    name: str = Field(min_length=1, max_length=64)
    attenuation_pct: float = Field(ge=0, le=100)


class RecipeContent(SQLModel):
    model_config = _RECIPE_INPUT  # type: ignore[assignment]

    name: str = Field(min_length=1, max_length=64)
    # The 0.1 L floor keeps a division by a volume from overflowing to infinity.
    volume_l: float = Field(ge=0.1, le=10_000)
    # May be below volume_l (a partial boil) or above it (a full one).
    boil_volume_l: float | None = Field(default=None, ge=0.1, le=10_000)
    brewhouse_efficiency_pct: float = Field(ge=0, le=100)
    fermentable_additions: list[Fermentable] = Field(min_length=1, max_length=30)
    hop_additions: list[HopAddition] = Field(default_factory=list, max_length=30)
    yeast: RecipeYeast


class Recipe(SQLModel, table=True):
    """Ingredients are copied values, read and written as a whole, so they are JSON columns."""

    id: int | None = Field(default=None, primary_key=True)
    owner_id: int = Field(foreign_key="app_user.id", ondelete="RESTRICT", index=True)
    created_at: datetime = Field(default_factory=utcnow, sa_column=tz_column())
    name: str = Field(max_length=64)
    volume_l: float
    boil_volume_l: float | None = None
    brewhouse_efficiency_pct: float
    fermentable_additions: list[dict[str, Any]] = Field(sa_column=Column(JSONB, nullable=False))
    hop_additions: list[dict[str, Any]] = Field(sa_column=Column(JSONB, nullable=False))
    yeast: dict[str, Any] = Field(sa_column=Column(JSONB, nullable=False))


class RecipeCreate(RecipeContent):
    pass


class RecipePublic(RecipeContent):
    id: int
    created_at: datetime


class RecipeNumbers(SQLModel):
    original_gravity: float
    final_gravity: float
    abv_pct: float
    ibu: float
    color_srm: float


class RecipeDetail(RecipePublic):
    numbers: RecipeNumbers  # computed on read (`app/services/brewing.py`), never stored


# --- User -----------------------------------------------------------------


class User(SQLModel, table=True):
    # "app_user", not "user": `user` is reserved in Postgres and the test truncate does not quote.
    __tablename__ = "app_user"
    __table_args__ = (UniqueConstraint("issuer", "subject", name="uq_app_user_issuer_subject"),)

    id: int | None = Field(default=None, primary_key=True)
    # Identity is the provider's (iss, sub) pair, never email: a second issuer can't merge people.
    issuer: str = Field(max_length=512)
    subject: str = Field(max_length=255)
    created_at: datetime = Field(default_factory=utcnow, sa_column=tz_column())


class UserPublic(SQLModel):
    id: int


# --- Reading --------------------------------------------------------------


class Reading(SQLModel, table=True):
    __table_args__ = (
        Index("ix_reading_device_metric_time", "device_id", "metric", "recorded_at"),
        # Dedupes resent backlogs. Server-stamped readings (recorded_at == received_at) are
        # exempt: they share one `now` per batch, so two clockless same-metric readings would clash.
        Index(
            "uq_reading_device_metric_time",
            "device_id",
            "metric",
            "recorded_at",
            unique=True,
            postgresql_where=text("recorded_at <> received_at"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    device_id: int = Field(foreign_key="device.id", ondelete="CASCADE")
    metric: Metric = Field(sa_type=String(32))
    value: float
    recorded_at: datetime = Field(sa_column=tz_column())
    received_at: datetime = Field(default_factory=utcnow, sa_column=tz_column())


class ReadingIn(SQLModel):
    model_config = ConfigDict(allow_inf_nan=False)  # type: ignore[assignment]

    metric: Metric
    value: float
    # Optional: devices without NTP/RTC omit it and the server stamps receive time.
    recorded_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def _value_in_range(self) -> Self:
        spec = metric_spec(self.metric)
        if not spec.min_value <= self.value <= spec.max_value:
            raise ValueError(f"{self.metric} must be between {spec.min_value} and {spec.max_value}")
        return self


class ReadingBatch(SQLModel):
    readings: list[ReadingIn] = Field(min_length=1, max_length=500)


class ReadingPublic(SQLModel):
    device_id: int
    metric: Metric
    value: float
    recorded_at: datetime


class ReadingBucket(SQLModel):
    bucket_start: datetime
    avg_value: float
    min_value: float
    max_value: float


class IngestResult(SQLModel):
    accepted: int
