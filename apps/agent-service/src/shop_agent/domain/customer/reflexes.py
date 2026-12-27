"""Reflexes: answers learned from what the models keep answering the same way, then given without a model.

A reflex holds a question (as an embedding) and an answer template whose slots are live reads (`slots.py`); it never
holds a finished answer. It is learned from the turn log, runs in shadow next to the models, turns itself on after
enough matches, and steps back when customers are not helped by it. It answers reads only: a message that asks to
change anything, or a template that states something no slot backs, never becomes one.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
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
from shop_agent.domain.customer.text import composed, plain

MAX_QUESTION_CHARS = 160
MAX_TEMPLATE_CHARS = 700
MAX_EXAMPLES = 5

# Learning: a question asked this often, about this many different orders, carts or kits, answered alike.
MIN_TURNS = 5
MIN_DISTINCT_FACTS = 3
MIN_VISITORS = 3  # nobody teaches the shop's assistant alone
SAME_ANSWER_SHARE = 0.8
# Turning on: this many shadow comparisons, nearly all of them right.
SHADOW_TURNS = 20
SHADOW_ACCURACY = 0.95
MAX_MATCHES_PER_VISITOR = 3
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
    """One answered question, without its numbers. The answer is kept as a template, so no live value is stored.
    `visitor` is a hash of the server's opaque key: it only tells people apart."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    at: AwareDatetime
    locale: Locale
    question: str = Field(description="As `question_key` makes it")
    visitor: str | None = None
    intent: str | None = None
    tier: str
    template: str | None = Field(default=None, description="None: the answer states something no slot backs")
    facts_key: str | None = Field(default=None, description="Tells different facts apart without storing them")
    reflex_id: str | None = Field(default=None, description="The reflex that answered")
    matched_reflex: str | None = Field(default=None, description="The reflex in shadow the models agreed with")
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
    taught: bool = Field(default=False, description="Written by a person (`taught.py`), not learned")


class ReflexStore(Protocol):
    async def nearest(self, vector: Sequence[float], locale: Locale, model: str) -> tuple[Reflex, float] | None:
        """The closest learned reflex that is on or in shadow, with its cosine similarity."""
        ...

    async def nearest_taught(self, vector: Sequence[float], locale: Locale, model: str) -> list[tuple[Reflex, float]]:
        """The two closest taught answers that are on, each by its closest phrase."""
        ...

    async def teach(self, taught: Mapping[str, tuple[Reflex, list[list[float]]]]) -> None:
        """Make these the taught answers, each with the vectors of its phrases. The switches and counters of those that
        are there already stay; one that is not among them any more goes away."""
        ...

    async def get(self, reflex_id: str) -> Reflex | None: ...

    async def all(self) -> list[Reflex]: ...

    async def add(self, reflex: Reflex) -> None: ...

    async def advance(self, changed: Reflex, was: ReflexStatus) -> None:
        """Store a new status with its counters, unless the status is no longer `was`. Never touches the owner's
        switch."""
        ...

    async def switch(self, reflex_id: str, *, on: bool) -> Reflex | None:
        """The owner's switch. Turned back on, a learned reflex starts again in shadow, a taught one is on."""
        ...

    async def count(self, reflex_id: str, counter: str) -> Reflex | None:
        """Add one to a counter atomically and return the reflex as it now stands."""
        ...

    async def log_turn(self, turn: Turn) -> None: ...

    async def matches_by(self, reflex_id: str, visitor: str) -> int:
        """How many logged turns of this visitor agreed with the reflex."""
        ...

    async def turns(self, since: datetime) -> list[Turn]: ...

    async def set_outcome(self, turn_id: str, outcome: Outcome) -> Turn | None:
        """Record a turn's outcome once; None when the turn is unknown or already has one."""
        ...

    async def prune_turns(self, before: datetime) -> int: ...


# --- Which questions and reads ---------------------------------------------------------------------------------------

# Words that ask for a change. A word typed without marks is checked against the plain list, one with marks against the
# accented one: "bộ" (a kit) is not "bỏ" (remove), and "huy don" is "hủy đơn".
_CHANGE_WORDS = """
thêm bỏ xóa xoá hủy huỷ đổi trả hoàn đặt mua áp nhập sửa cập chuyển gửi đăng khiếu thanh chốt lấy vào giữ ngừng dừng
add remove delete cancel change return refund buy apply update pay send submit complain checkout put take book place
empty clear stop keep
"""
_CHANGES = frozenset(_CHANGE_WORDS.split())
_PLAIN_CHANGES = frozenset(plain(word) for word in _CHANGES)
_INTRODUCES = re.compile(
    r"\b((minh|em|toi|anh|chi) (la|ten)|ten (la|minh|em|toi|anh|chi)|dia chi|my name|i am|i\'m|address)\b"
)
_PRODUCT_PATH = re.compile(r"/shop/product/(\d+)")


def question_key(message: str) -> str:
    """What is embedded and stored: the question without its numbers, so one reflex serves every order."""
    return re.sub(r"\d+", "#", composed(message))


def can_be_reflex(message: str) -> bool:
    """A short question that asks for no change, and in which nobody introduces themselves."""
    if not message.strip() or len(message) > MAX_QUESTION_CHARS or _INTRODUCES.search(plain(message)):
        return False
    words = re.findall(r"\w+", composed(message).replace("check out", "checkout"))
    return not any(word in _CHANGES or (word == plain(word) and word in _PLAIN_CHANGES) for word in words)


def bind(read: str, request: Mapping[str, Any]) -> dict[str, Any] | None:
    """The read with its arguments, taken by code from the request; None when they are not certain."""
    if read == "my_order" and request.get("loggedIn"):
        numbers = re.findall(r"\d+", str(request.get("message") or ""))
        return {"kind": read, "orderId": int(numbers[0])} if len(numbers) == 1 and len(numbers[0]) <= 9 else None
    if read == "my_orders" and request.get("loggedIn"):
        return {"kind": read}
    if read == "cart_quote" and request.get("cart"):
        return {"kind": read}
    # "It" in a longer chat, or a question with a number ("the 1/60 one"), may be about another kit than the page's.
    if read == "product_details" and not request.get("history") and not re.search(r"\d", str(request.get("message"))):
        product = _product_on_page(request)
        return {"kind": read, "productId": product} if product is not None else None
    if read == "store_policies":
        return {"kind": read}
    return None


def _product_on_page(request: Mapping[str, Any]) -> int | None:
    """What the web says the page shows; its path only names the product by id on older links."""
    for item in request.get("observations") or []:
        if isinstance(item, Mapping) and item.get("kind") == "current_product":
            product = (item.get("data") or {}).get("productId")
            return product if isinstance(product, int) else None
    path = _PRODUCT_PATH.fullmatch(str(request.get("path") or ""))
    return int(path.group(1)) if path else None


def _found(read: Mapping[str, Any], request: Mapping[str, Any]) -> Mapping[str, Any] | None:
    """What was read for exactly these arguments. The last read of a kind may be about another order or kit."""
    data = observed(request, str(read["kind"]))
    wanted = read.get("orderId", read.get("productId"))
    return data if data is not None and (wanted is None or data.get("id") == wanted) else None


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
        if _found(bound, request) is None:
            if read in tried or observed(request, read) is not None:
                return None  # it was refused, found nothing or is about something else: a model explains that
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


# The only places a learned answer may send someone to.
_LINKS = frozenset({"/cart", "/contact", "/order-history", "/shop", "/wishlist"})
_LINK = re.compile(r"\]\(([^)]*)\)")
_ADDRESS = re.compile(r"https?:|www\.|\w\.(com|net|org|vn|shop|example|me|io|ly)\b|@", re.IGNORECASE)


def _pattern(name: str, value: str) -> re.Pattern[str]:
    """A slot's value as a model may write it: amounts with other separators or another currency mark."""
    if name == "product_stock":  # a small number means the stock only in these words
        return re.compile(rf"(?<=còn ){value}(?!\w)|(?<!\w){value}(?= left\b)", re.IGNORECASE)
    if value.endswith(" ₫"):
        amount = r"[.,]".join(value.removesuffix(" ₫").split("."))
        return re.compile(rf"(?<![\w.,]){amount}(?!\d|[.,]\d)(?:\s?(?:₫|đồng|vnđ|vnd|đ)(?!\w))?", re.IGNORECASE)
    return re.compile(rf"(?<!\w){re.escape(value)}(?!\w)", re.IGNORECASE)


def _values(request: Mapping[str, Any], locale: Locale) -> dict[str, str]:
    """Every slot this request can fill from reads that code can repeat. Not the rules of the shop: a "30" in an answer
    may be minutes or days."""
    reads = {slot.read: bind(slot.read, request) for slot in SLOTS.values() if slot.read != "store_policies"}
    live = {kind for kind, read in reads.items() if read and _found(read, request) is not None}
    known = {name: slot_value(name, request, locale) for name, slot in SLOTS.items() if slot.read in live}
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
    template = unicodedata.normalize("NFC", answer).strip()
    values = _values(request, locale)
    for name, value in sorted(values.items(), key=lambda item: len(item[1]), reverse=True):
        # Outside the slots already placed: a slot's name must not be matched as text.
        parts = re.split(r"(\{[a-z_]+\})", template)
        template = "".join(p if SLOT.fullmatch(p) else _pattern(name, value).sub("{" + name + "}", p) for p in parts)
    rest = SLOT.sub(" ", template)
    if not slots_of(template) or len(template) > MAX_TEMPLATE_CHARS or re.search(r"\d", rest) or _CLAIMS.search(rest):
        return None
    if any(template.count("{" + name + "}") > 1 for name, value in values.items() if value.isdigit()):
        return None  # the same small number twice: one of them counts something else
    if not all(link in _LINKS for link in _LINK.findall(rest)) or _ADDRESS.search(rest):
        return None
    return None if _tokens(rest) & _about_the_customer(request) else template


def facts_key(template: str, request: Mapping[str, Any], locale: Locale) -> str:
    values = _values(request, locale)
    facts = "\n".join(f"{name}={values.get(name)}" for name in sorted(set(slots_of(template))))
    return hashlib.sha256(facts.encode()).hexdigest()[:16]


def agrees(reflex: Reflex, answer: str, request: Mapping[str, Any]) -> bool:
    """Whether the models' answer says all the reflex would have said: every fact, and every word around them."""
    if missing_reads(reflex, request) != [] or fill(reflex.template, request, reflex.locale) is None:
        return False
    answer = unicodedata.normalize("NFC", answer)
    values = {name: str(slot_value(name, request, reflex.locale)) for name in slots_of(reflex.template)}
    said = all(_pattern(name, value).search(answer) for name, value in values.items())
    return said and _words(reflex.template) <= _tokens(answer)


# --- Life cycle ------------------------------------------------------------------------------------------------------


def _restarted(reflex: Reflex, status: ReflexStatus, demotions: int) -> Reflex:
    counters = dict.fromkeys(("matches", "misses", "hits", "unhelped"), 0)
    return reflex.model_copy(update={"status": status, "demotions": demotions, **counters})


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
        # No model says a taught answer word for word, so in shadow it could not prove itself: the owner looks at it.
        is_over = reflex.taught or demotions >= MAX_DEMOTIONS
        status = ReflexStatus.OFF if is_over else ReflexStatus.SHADOW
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
    taken = [(r.locale, _unit(r.embedding)) for r in known if r.embedding_model == model and not r.taught]
    found = []
    for group in _cluster(turns, units, same):
        first = turns[group[0]]
        if len(group) < MIN_TURNS:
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
        if len({turn.visitor for turn in alike if turn.visitor}) < MIN_VISITORS:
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
