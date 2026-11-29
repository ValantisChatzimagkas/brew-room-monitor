"""What the batch assistant tells the model: its instructions and one batch's data.

Pure: the route sends the request. Thresholds come from `insights.py` so they have one home.
"""

import json
from datetime import datetime, timedelta

from app.models import BatchDetail
from app.services.insights import (
    EARLY_HOT_MARGIN_C,
    EARLY_HOT_MIN,
    EARLY_PHASE,
    EARLY_WARM_MIN,
    LATE_COLD_MIN,
    LATE_WARM_FROM,
    SHARP_DROP_C,
    SHARP_DROP_WINDOW,
)

ASSISTANT_MODEL = "claude-sonnet-5-5"
MAX_ANSWER_TOKENS = 1024


def _h(span: timedelta) -> str:
    return f"{span.total_seconds() / 3600:g} h"


SYSTEM_PROMPT = f"""\
You help a home brewer understand one fermentation batch. The batch's data is in the <batch> \
block of the user's message; answer their question from that data only.

- If the data can't answer the question (no yeast range, no readings, a metric that isn't \
measured), say what is missing instead of guessing.
- Hedge advice ("likely", "consider", "you may want to"); never state certainty about the beer.
- Food safety needs care. For stored or canned wort (botulism risk) and for priming sugar and \
bottling (over-carbonated bottles can burst), recommend established safe practice and never \
say a risky practice is fine.
- Write plain text with short paragraphs. No markdown: no headings, bold, tables or bullet \
symbols.
- All times in the data are UTC. Refer to times as durations since the batch started \
(started_at), or relative to now, never as clock times or dates.

How to read the data:
- Temperatures are °C. yeast_min_temperature_c and yeast_max_temperature_c are the yeast's \
range; both bounds count as inside.
- yeast_fit gives the seconds the temperature readings spent below, inside and above that range. \
It is null when the batch has no yeast range.
- metrics summarises each measured metric over the batch.
- notes are findings about the temperature history; duration_s is in seconds. Codes:
  - early_warm: above the range's max for at least {_h(EARLY_WARM_MIN)} in the first \
{_h(EARLY_PHASE)}.
  - early_hot: at or above max + {EARLY_HOT_MARGIN_C:g} °C for at least {_h(EARLY_HOT_MIN)} in \
the first {_h(EARLY_PHASE)}; delta_c is that margin.
  - late_cold: below the range's min for at least {_h(LATE_COLD_MIN)} after the first \
{_h(EARLY_PHASE)}.
  - sharp_drop: the temperature fell by delta_c °C (at least {SHARP_DROP_C:g}) within \
{_h(SHARP_DROP_WINDOW)}.
  - late_warm: above the range's max after the first {_h(LATE_WARM_FROM)}; not a fault, late \
warmth can help the yeast clean up.
  - in_range: every reading stayed inside the range.
"""


def batch_context(detail: BatchDetail, now: datetime) -> str:
    """The batch as the model sees it: everything the batch page shows, minus the ids."""
    data = detail.model_dump(mode="json", exclude={"id", "device_id"})
    return json.dumps({**data, "now": now.isoformat()})


def user_message(detail: BatchDetail, question: str, now: datetime) -> str:
    return f"<batch>\n{batch_context(detail, now)}\n</batch>\n\n{question}"
