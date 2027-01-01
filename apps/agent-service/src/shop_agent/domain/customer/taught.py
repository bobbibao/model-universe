"""Taught answers: reflexes a person wrote (data/reflexes/), for what customers ask every day.

The models would have to answer such a question many times, about different orders or kits, before a reflex could
learn it, and a rule of the shop is the same for everybody: it could never be learned. A person checked these texts,
so they answer from the first day; their numbers are slots like in any reflex. They are found by many ways to ask, and
one that is close to two answers, or to a sentence that belongs to a model, is left to the models.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from typing import Any

from pydantic import Field

from shop_agent.domain.customer.model import CamelModel
from shop_agent.domain.customer.reflexes import MAX_QUESTION_CHARS, Reflex, ReflexStatus
from shop_agent.domain.customer.slots import SLOT, SLOTS, Locale, slots_of
from shop_agent.domain.customer.text import asked, plain

# The nearest answer must be this much nearer than the next one. With twice the lead it may be a little farther away.
MIN_LEAD = 0.03
BIT_FARTHER = 0.05
TO_A_MODEL = "to_a_model"
TAUGHT_ID = "taught-"
# The rules of the shop, and the product whose page the customer has open.
_READS = frozenset({"store_policies", "product_details"})
# One order or one phone number: about this customer, not about the shop.
_OWN_NUMBER = re.compile(
    r"\b(don|order)( hang)?( so| ma)? ?#? ?\d+\b(?! ?(k|tr|trieu|nghin|ngan|vnd|d)\b)"  # not "đơn 500 nghìn"
    r"|\d{7,}"
)
# "Hủy đơn đó đi", "how much is that one": only what was said before tells which.
_POINTS_BACK = re.compile(r"\b(do|kia|nay|nay gio|luc nay|vua roi|that|those|this one)\b")
_TELLING_CHARS = 20


class Taught(CamelModel):
    """One answer of the file."""

    asked: str = Field(description="Ways to ask it, one a line")
    answer: str = Field(default="", description="Empty: these sentences belong to a model")

    @property
    def phrases(self) -> list[str]:
        """As questions are compared, each also without marks."""
        ways = [asked(line) for line in self.asked.splitlines() if line.strip()]
        return list(dict.fromkeys(form for way in ways for form in (way, plain(way))))


def read(entries: Mapping[str, Any], locale: Locale, model: str) -> dict[str, tuple[Reflex, list[str]]]:
    """The answers of one file, each with the phrases to embed. Refuses a text that names an unknown slot."""
    found = {}
    for name, entry in entries.items():
        taught = Taught.model_validate(entry)
        unknown = [slot for slot in slots_of(taught.answer) if slot not in SLOTS or SLOTS[slot].read not in _READS]
        if unknown or (not taught.answer) != (name == TO_A_MODEL):
            raise ValueError(f"{locale}/{name}: no answer, or slots a taught answer cannot fill: {unknown}")
        reflex = Reflex(
            id=f"{TAUGHT_ID}{locale}-{name}",
            locale=locale,
            template=taught.answer.strip(),
            examples=[line.strip() for line in taught.asked.splitlines() if line.strip()],
            embedding_model=model,
            embedding=[],
            status=ReflexStatus.ON,
            taught=True,
        )
        found[reflex.id] = (reflex, taught.phrases)
    return found


def can_be_taught(message: str, history: Sequence[Any] = ()) -> bool:
    """One short question that is not about an order somebody names, or about something said before."""
    if not message.strip() or len(message) > MAX_QUESTION_CHARS or message.count("?") > 1:
        return False
    if history and _POINTS_BACK.search(plain(message)):
        return False
    return _OWN_NUMBER.search(plain(message)) is None


def _was_given(answer: Reflex, history: Sequence[Any]) -> bool:
    texts = [str(turn.get("text")) for turn in history if isinstance(turn, Mapping) and turn.get("role") == "assistant"]
    telling = [part.strip() for part in re.split(SLOT.pattern.replace("(", "(?:"), answer.template)]
    return any(part in text for part in telling if len(part) >= _TELLING_CHARS for text in texts)


def chosen(nearest: Sequence[tuple[Reflex, float]], same: float, history: Sequence[Any] = ()) -> Reflex | None:
    """The taught answer for a question, from the two nearest; None when it is not certain, or a model should answer.

    In a conversation a sentence may mean something else than alone ("giờ làm sao?"), so it has to be nearer; and who
    asks on after an answer wants more than to read it again.
    """
    if not nearest:
        return None
    answer, near = nearest[0]
    lead = near - nearest[1][1] if len(nearest) > 1 else near
    is_near = near >= same and lead >= MIN_LEAD
    if not history:
        is_near = is_near or (near >= same - BIT_FARTHER and lead >= 2 * MIN_LEAD)
    return answer if is_near and answer.template and not _was_given(answer, history) else None
