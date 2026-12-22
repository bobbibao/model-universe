"""Reflexes: answers learned from what the models keep answering the same way, then given without a model.

A reflex holds a question (as an embedding) and an answer template whose slots are live reads (`slots.py`); it never
holds a finished answer. It is learned from the turn log, runs in shadow next to the models, turns itself on after
enough matches, and steps back when customers are not helped by it. It answers reads only: a message that asks to
change anything, or a template that states something no slot backs, never becomes one.
"""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from datetime import datetime
from enum import StrEnum
from math import sqrt, sumprod
from typing import Any, Protocol
from uuid import uuid4

from pydantic import AwareDatetime, Field

from shop_agent.domain.customer.model import CamelModel
from shop_agent.domain.customer.slots import SLOT, SLOTS, Locale, fill, observed, slot_value, slots_of

MAX_QUESTION_CHARS = 160
MAX_TEMPLATE_CHARS = 700
MAX_EXAMPLES = 5

# Learning: a question asked this often, about this many different orders, carts or kits, answered alike.
MIN_TURNS = 5
MIN_DISTINCT_FACTS = 3
SAME_ANSWER_SHARE = 0.8
# Turning on: this many shadow comparisons, nearly all of them right.
SHADOW_TURNS = 20
SHADOW_ACCURACY = 0.95
# Stepping back: judged once it has answered this often.
MIN_HITS = 10
MAX_UNHELPED_SHARE = 0.1
MAX_DEMOTIONS = 2


class ReflexStatus(StrEnum):
    SHADOW = "shadow"  # compared with the models' answer, never shown
    ON = "on"
    OFF = "off"


class Outcome(StrEnum):
    CONFIRMED = "confirmed"  # went on without asking again
    ASKED_AGAIN = "asked_again"
    COMPLAINED = "complained"
    HANDED_OFF = "handed_off"


class Turn(CamelModel):
    """One answered question, without who asked it. The answer is kept as a template, so no live value is stored."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    at: AwareDatetime
    locale: Locale
    question: str
    intent: str | None = None
    tier: str
    template: str | None = Field(default=None, description="None: the answer states something no slot backs")
    facts_key: str | None = Field(default=None, description="Tells different facts apart without storing them")
    reflex_id: str | None = Field(default=None, description="The reflex that answered")
    outcome: Outcome | None = None


class Reflex(CamelModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    locale: Locale
    intent: str | None = None
    template: str
    examples: list[str]
    embedding_model: str
    embedding: list[float]
    status: ReflexStatus = ReflexStatus.SHADOW
    owner_off: bool = False
    # Counted since the status last changed.
    matches: int = 0
    misses: int = 0
    hits: int = 0
    unhelped: int = 0
    demotions: int = 0


class ReflexStore(Protocol):
    async def nearest(self, vector: Sequence[float], locale: Locale, model: str) -> tuple[Reflex, float] | None:
        """The closest reflex that is on or in shadow, with its cosine similarity."""
        ...

    async def get(self, reflex_id: str) -> Reflex | None: ...

    async def all(self) -> list[Reflex]: ...

    async def save(self, reflex: Reflex) -> None: ...

    async def count(self, reflex_id: str, counter: str) -> Reflex | None:
        """Add one to a counter atomically and return the reflex as it now stands."""
        ...

    async def log_turn(self, turn: Turn) -> None: ...

    async def turns(self, since: datetime) -> list[Turn]: ...

    async def set_outcome(self, turn_id: str, outcome: Outcome) -> Turn | None:
        """Record a turn's outcome once; None when the turn is unknown or already has one."""
        ...

    async def prune_turns(self, before: datetime) -> int: ...


# --- Which questions and reads ---------------------------------------------------------------------------------------

_CHANGES = re.compile(
    r"\b(thêm|bỏ|xóa|xoá|hủy|huỷ|đổi|trả|hoàn|đặt|mua|áp|nhập|sửa|cập nhật|thanh toán|chuyển|gửi|đăng|khiếu nại"
    r"|add|remove|delete|cancel|change|return|refund|buy|order me|apply|update|pay|send|submit|complain)\b",
    re.IGNORECASE,
)
_PRODUCT_PATH = re.compile(r"/shop/product/(\d+)")


def question_key(message: str) -> str:
    """What is embedded: the question without its numbers, so one reflex serves every order."""
    return " ".join(re.sub(r"\d+", "#", message.lower()).split())


def can_be_reflex(message: str) -> bool:
    return bool(message.strip()) and len(message) <= MAX_QUESTION_CHARS and not _CHANGES.search(message)


def bind(read: str, request: Mapping[str, Any]) -> dict[str, Any] | None:
    """The read with its arguments, taken by code from the request; None when they are not certain."""
    if read == "my_order" and request.get("loggedIn"):
        numbers = re.findall(r"\d+", str(request.get("message") or ""))
        return {"kind": read, "orderId": int(numbers[0])} if len(numbers) == 1 and len(numbers[0]) <= 9 else None
    if read == "my_orders" and request.get("loggedIn"):
        return {"kind": read}
    if read == "cart_quote" and request.get("cart"):
        return {"kind": read}
    if read == "product_details" and not request.get("history"):  # "it" in a longer chat may be another kit
        product = _product_on_page(request)
        return {"kind": read, "productId": product} if product is not None else None
    return None


def _product_on_page(request: Mapping[str, Any]) -> int | None:
    """What the web says the page shows; its path only names the product by id on older links."""
    for item in request.get("observations") or []:
        if isinstance(item, Mapping) and item.get("kind") == "current_product":
            product = (item.get("data") or {}).get("productId")
            return product if isinstance(product, int) else None
    path = _PRODUCT_PATH.fullmatch(str(request.get("path") or ""))
    return int(path.group(1)) if path else None


def reads_of(template: str) -> list[str]:
    return list(dict.fromkeys(SLOTS[name].read for name in slots_of(template) if name in SLOTS))


def missing_reads(reflex: Reflex, request: Mapping[str, Any]) -> list[dict[str, Any]] | None:
    """The reads the web still has to run; None when this request cannot be answered by the reflex."""
    tried = {str((item.get("tool") or {}).get("kind")) for item in request.get("observations") or []}
    needed = []
    for read in reads_of(reflex.template):
        bound = bind(read, request)
        if bound is None:
            return None
        if observed(request, read) is None:
            if read in tried:
                return None  # it was refused or found nothing: a model explains that
            needed.append(bound)
    return needed


# --- Templates -------------------------------------------------------------------------------------------------------

# Facts a sentence can state without a number. Without a slot behind them they may be true of one kit only.
_CLAIMS = re.compile(
    r"\b(mới|cũ|seal|nguyên hộp|chính hãng|bảo hành|miễn phí|freeship|giảm|khuyến mãi|còn hàng|hết hàng|lỗi|thiếu"
    r"|hôm nay|ngày mai|trong ngày|new|sealed|preowned|used|authentic|genuine|warranty|free|discount|sale|in stock"
    r"|out of stock|defect\w*|missing|today|tomorrow)\b",
    re.IGNORECASE,
)


def _pattern(value: str) -> re.Pattern[str]:
    """A slot's value as a model may write it: amounts with other separators or another currency mark."""
    if value.endswith(" ₫"):
        amount = r"[.,]".join(value.removesuffix(" ₫").split("."))
        return re.compile(rf"(?<![\w.,]){amount}(?!\d|[.,]\d)(?:\s?(?:₫|đồng|vnđ|vnd|đ)(?!\w))?", re.IGNORECASE)
    return re.compile(rf"(?<!\w){re.escape(value)}(?!\w)", re.IGNORECASE)


def _values(request: Mapping[str, Any], locale: Locale) -> dict[str, str]:
    """Every slot this request can fill from reads that code can repeat."""
    known = {name: slot_value(name, request, locale) for name, slot in SLOTS.items() if bind(slot.read, request)}
    return {name: value for name, value in known.items() if value}


def _texts(value: Any) -> Iterable[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, Mapping):
        for item in value.values():
            yield from _texts(item)
    elif isinstance(value, list):
        for item in value:
            yield from _texts(item)


def _about_the_customer(request: Mapping[str, Any]) -> set[str]:
    """Every word of this customer's name and profile. An answer that uses one was written for them alone."""
    return {word for key in ("customer", "profile") for text in _texts(request.get(key)) for word in _tokens(text)}


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.lower()))


def templatize(answer: str, request: Mapping[str, Any], locale: Locale) -> str | None:
    """The answer with each live value replaced by its slot; None when anything else in it could go stale."""
    if "{" in answer or "}" in answer:
        return None
    template = answer.strip()
    for name, value in sorted(_values(request, locale).items(), key=lambda item: len(item[1]), reverse=True):
        # Outside the slots already placed: a slot's name must not be matched as text.
        parts = re.split(r"(\{[a-z_]+\})", template)
        template = "".join(p if SLOT.fullmatch(p) else _pattern(value).sub("{" + name + "}", p) for p in parts)
    rest = SLOT.sub(" ", template)
    if not slots_of(template) or len(template) > MAX_TEMPLATE_CHARS or re.search(r"\d", rest) or _CLAIMS.search(rest):
        return None
    return None if _tokens(rest) & _about_the_customer(request) else template


def facts_key(template: str, request: Mapping[str, Any], locale: Locale) -> str:
    values = _values(request, locale)
    facts = "\n".join(f"{name}={values.get(name)}" for name in sorted(set(slots_of(template))))
    return hashlib.sha256(facts.encode()).hexdigest()[:16]


def agrees(reflex: Reflex, answer: str, request: Mapping[str, Any]) -> bool:
    """Whether the models' answer states every fact the reflex would have stated."""
    if missing_reads(reflex, request) != [] or fill(reflex.template, request, reflex.locale) is None:
        return False
    values = (slot_value(name, request, reflex.locale) for name in slots_of(reflex.template))
    return all(value is not None and _pattern(value).search(answer) for value in values)


# --- Life cycle ------------------------------------------------------------------------------------------------------


def _restarted(reflex: Reflex, status: ReflexStatus, demotions: int) -> Reflex:
    counters = dict.fromkeys(("matches", "misses", "hits", "unhelped"), 0)
    return reflex.model_copy(update={"status": status, "demotions": demotions, **counters})


def back_to_shadow(reflex: Reflex) -> Reflex:
    return _restarted(reflex, ReflexStatus.SHADOW, 0)


def next_state(reflex: Reflex) -> Reflex:
    """The reflex after its counters changed: turned on, sent back to shadow, turned off, or as it was."""
    if reflex.status is ReflexStatus.SHADOW:
        compared = reflex.matches + reflex.misses
        if compared < SHADOW_TURNS:
            return reflex
        right = reflex.matches / compared >= SHADOW_ACCURACY
        return _restarted(reflex, ReflexStatus.ON if right else ReflexStatus.OFF, reflex.demotions)
    if (
        reflex.status is ReflexStatus.ON
        and reflex.hits >= MIN_HITS
        and reflex.unhelped / reflex.hits > MAX_UNHELPED_SHARE
    ):
        demotions = reflex.demotions + 1
        status = ReflexStatus.OFF if demotions >= MAX_DEMOTIONS else ReflexStatus.SHADOW
        return _restarted(reflex, status, demotions)
    return reflex


# --- Learning --------------------------------------------------------------------------------------------------------


def _unit(vector: Sequence[float]) -> list[float]:
    norm = sqrt(sumprod(vector, vector)) or 1.0
    return [value / norm for value in vector]


def _cluster(turns: Sequence[Turn], vectors: Sequence[list[float]], same: float) -> list[list[int]]:
    """Greedy: a turn joins the first group whose first question is close enough. Groups never mix languages."""
    groups: list[list[int]] = []
    for index, turn in enumerate(turns):
        for group in groups:
            first = group[0]
            if turns[first].locale == turn.locale and sumprod(vectors[first], vectors[index]) >= same:
                group.append(index)
                break
        else:
            groups.append([index])
    return groups


def _words(template: str) -> set[str]:
    return _tokens(SLOT.sub(" ", template))


def _shared_template(templates: Sequence[str]) -> str | None:
    """The shortest template that says nothing the others do not: each of its words is in at least half of them, so
    what the models said about one kit only ("the red one") cannot be repeated about another."""
    support = Counter(word for template in templates for word in _words(template))
    common = [t for t in templates if all(support[word] * 2 >= len(templates) for word in _words(t))]
    return min(common, key=lambda t: (len(t), t)) if common else None


def learn(
    turns: Sequence[Turn], vectors: Sequence[Sequence[float]], known: Sequence[Reflex], *, model: str, same: float
) -> list[Reflex]:
    """New reflexes, in shadow, for the questions the models keep answering the same way. `same` is the cosine
    similarity from which two questions are the same with this embedding model."""
    units = [_unit(vector) for vector in vectors]
    taken = [(r.locale, _unit(r.embedding)) for r in known if r.embedding_model == model]
    found = []
    for group in _cluster(turns, units, same):
        first = turns[group[0]]
        if len(group) < MIN_TURNS or not all(can_be_reflex(turns[i].question) for i in group):
            continue
        if any(locale == first.locale and sumprod(vector, units[group[0]]) >= same for locale, vector in taken):
            continue
        by_slots = Counter(frozenset(slots_of(t)) for i in group if (t := turns[i].template))
        if not by_slots:
            continue
        slots, count = by_slots.most_common(1)[0]
        alike = [turns[i] for i in group if turns[i].template and frozenset(slots_of(str(turns[i].template))) == slots]
        unhelped = sum(1 for i in group if turns[i].outcome not in (None, Outcome.CONFIRMED))
        if count / len(group) < SAME_ANSWER_SHARE or unhelped / len(group) > MAX_UNHELPED_SHARE:
            continue
        if len({turn.facts_key for turn in alike}) < MIN_DISTINCT_FACTS:
            continue
        template = _shared_template([str(turn.template) for turn in alike])
        if template is None:
            continue
        centre = _unit([sum(column) for column in zip(*(units[i] for i in group), strict=True)])
        found.append(
            Reflex(
                locale=first.locale,
                intent=Counter(turns[i].intent for i in group).most_common(1)[0][0],
                template=template,
                examples=list(dict.fromkeys(turns[i].question for i in group))[:MAX_EXAMPLES],
                embedding_model=model,
                embedding=centre,
            )
        )
    return found
