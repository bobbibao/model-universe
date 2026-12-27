"""Tier 0 of the customer assistant: learned answers (`domain/customer/reflexes.py`), and how they are learned.

In a turn, everything here is an optimisation: off, slow or broken, the message takes the models' path. The nightly
learning and the outcomes come from the shop's worker through the `customer_reflexes` graph.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from collections.abc import Awaitable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

import yaml

from shop_agent import llm
from shop_agent.adapters.reflex_db import ReflexDb
from shop_agent.config import get_settings
from shop_agent.domain.customer import reflexes as rules
from shop_agent.domain.customer import taught
from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, ReflexStore, Turn
from shop_agent.domain.customer.sensitive import sensitive_kind
from shop_agent.domain.customer.settings import AssistantSettings, Step
from shop_agent.domain.customer.slots import Locale, fill
from shop_agent.domain.customer.text import asked
from shop_agent.domain.model_calls import Tier
from shop_agent.domain.pii import redact
from shop_agent.logging import get_logger

logger = get_logger(__name__)

TAUGHT_DIR = Path(__file__).resolve().parents[4] / "data" / "reflexes"
TURN_RETENTION_DAYS = 30
MAX_TURNS_PER_NIGHT = 5000

PAUSE_AFTER_FAILURE_S = 60.0

_store: ReflexStore | None = None
_paused_until = 0.0
_recording: set[asyncio.Task[None]] = set()  # the event loop itself keeps only weak references


def set_store(store: ReflexStore | None) -> None:
    """Use this store (tests); None goes back to the agent's own database."""
    global _store, _paused_until  # process-wide, like the database it stands for
    _store, _paused_until = store, 0.0


def store() -> ReflexStore | None:
    """None when the agent has no database: there are no reflexes then."""
    global _store
    if _store is None and (dsn := get_settings().database_url):
        _store = ReflexDb(dsn)
    return _store


def _paused() -> bool:
    """For a minute after a failure nobody waits for a broken database or embedding model again."""
    return time.monotonic() < _paused_until


async def _optional[T](work: Awaitable[T]) -> T | None:
    global _paused_until
    try:
        return await asyncio.wait_for(work, get_settings().reflex_timeout_seconds)
    except Exception as exc:
        _paused_until = time.monotonic() + PAUSE_AFTER_FAILURE_S
        logger.warning("reflexes skipped", error=type(exc).__name__)
        return None


def _locale(request: Mapping[str, Any]) -> Locale:
    return "en" if request.get("locale") == "en" else "vi"


async def find(request: Mapping[str, Any], settings: AssistantSettings) -> dict[str, str]:
    """`{"reflex": id}` when a learned answer fits this message, `{"shadow": id}` when one is being tried, or `{}`."""
    message, reflexes = str(request.get("message") or ""), store()
    if reflexes is None or _paused() or not settings.runs(Step.REFLEXES):
        return {}
    locale, learned = _locale(request), rules.can_be_reflex(message)
    if learned:
        found = await _optional(_nearest(reflexes, message, locale))
        near = found is not None and found[1] >= llm.reflex_embedding_spec().same_question
        if found and near and rules.missing_reads(found[0], request) is not None:
            return {"reflex" if found[0].status is ReflexStatus.ON else "shadow": found[0].id}
    history = request.get("history") or []
    if not _paused() and taught.can_be_taught(message, history):
        answer = await _optional(_taught(reflexes, message, locale, history))
        if answer is not None and rules.missing_reads(answer, request) is not None:
            return {"reflex": answer.id}
    return {}


async def _taught(reflexes: ReflexStore, message: str, locale: Locale, history: Sequence[Any]) -> Reflex | None:
    spec = llm.reflex_embedding_spec()
    vector = await llm.reflex_embeddings().aembed_query(asked(message))
    return taught.chosen(await reflexes.nearest_taught(vector, locale, spec.ref), spec.taught_question, history)


async def _nearest(reflexes: ReflexStore, message: str, locale: Locale) -> tuple[Reflex, float] | None:
    vector = await llm.reflex_embeddings().aembed_query(rules.question_key(message))
    return await reflexes.nearest(vector, locale, llm.reflex_embedding_spec().ref)


async def answer(request: Mapping[str, Any], reflex_id: str, settings: AssistantSettings) -> dict[str, Any] | None:
    """The reflex's decision for this round (its reads, then its filled template); None sends it to the models."""
    reflexes = store()
    if reflexes is None or _paused() or not settings.runs(Step.REFLEXES):
        return None
    reflex = await _optional(reflexes.get(reflex_id))
    if reflex is None or reflex.status is not ReflexStatus.ON or reflex.owner_off:
        return None  # switched off since the first round
    needed = rules.missing_reads(reflex, request)
    if needed is None or (needed and request.get("readsAllowed") is False):
        return None
    text = "" if needed else fill(reflex.template, request, reflex.locale)
    return None if text is None else {"reads": needed, "actions": [], "productIds": [], "answer": text}


def after_answer(
    request: Mapping[str, Any], route: Mapping[str, Any], decision: Mapping[str, Any], settings: AssistantSettings
) -> str | None:
    """Log a finished turn and score its reflex, after the reply: the customer does not wait for it. Returns the
    turn's id, for the outcome the server reports later."""
    question, reflexes = str(request.get("message") or ""), store()
    if reflexes is None or _paused() or not settings.runs(Step.REFLEXES) or decision.get("reads"):
        return None
    # Only questions that can become a reflex are kept, so a name, an address or a secret is not. An answer that was
    # taught is counted without the question.
    if not str(route.get("reflex") or "").startswith(taught.TAUGHT_ID) and not rules.can_be_reflex(question):
        return None
    if sensitive_kind(question):
        return None
    turn_id = str(uuid4())
    task = asyncio.create_task(_optional(_record(reflexes, turn_id, dict(request), dict(route), dict(decision))))
    _recording.add(task)
    task.add_done_callback(_recording.discard)
    return turn_id


async def recorded() -> None:
    """Wait for the turns still being logged (tests)."""
    await asyncio.gather(*_recording)


def _visitor(request: Mapping[str, Any]) -> str | None:
    key = request.get("visitor")
    return hashlib.sha256(key.encode()).hexdigest()[:16] if isinstance(key, str) and key else None


async def _record(
    reflexes: ReflexStore, turn_id: str, request: dict[str, Any], route: dict[str, Any], decision: dict[str, Any]
) -> None:
    locale, text, visitor = _locale(request), str(decision.get("answer") or ""), _visitor(request)
    by_reflex, question = decision.get("tier") == Tier.REFLEX.value, str(request["message"])
    writes = bool(decision.get("actions")) or route.get("intent") in {"cart", "account", "human"}
    template = None if by_reflex or writes else rules.templatize(text, request, locale)
    tried = await reflexes.get(str(route["shadow"])) if route.get("shadow") and not by_reflex else None
    matched = counts = False
    if tried:
        matched = not writes and rules.agrees(tried, text, request)
        # One person cannot turn a reflex on alone, and an unknown one does not count.
        counts = matched and visitor is not None
        counts = counts and await reflexes.matches_by(tried.id, str(visitor)) < rules.MAX_MATCHES_PER_VISITOR
    await reflexes.log_turn(
        Turn(
            id=turn_id,
            at=datetime.now(UTC),
            locale=locale,
            question=rules.question_key(redact(question)) if rules.can_be_reflex(question) else "",
            visitor=visitor,
            intent=str(route["intent"]) if route.get("intent") else None,
            tier=str(decision.get("tier")),
            template=template,
            facts_key=rules.facts_key(template, request, locale) if template else None,
            reflex_id=str(route["reflex"]) if by_reflex else None,
            matched_reflex=tried.id if tried and counts else None,
        )
    )
    if by_reflex:
        await _count(reflexes, str(route["reflex"]), "hits")
    elif tried and (counts or not matched):
        await _count(reflexes, tried.id, "matches" if counts else "misses")


async def _count(reflexes: ReflexStore, reflex_id: str, counter: str) -> None:
    counted = await reflexes.count(reflex_id, counter)
    if counted is None:
        return
    changed = rules.next_state(counted)
    if changed.status is not counted.status or changed.demotions != counted.demotions:
        await reflexes.advance(changed, counted.status)
        logger.info("reflex changed", reflex=reflex_id, was=counted.status.value, now=changed.status.value)


# --- What the worker and the admin ask for ---------------------------------------------------------------------------


async def report_outcomes(reflexes: ReflexStore, outcomes: Mapping[str, Outcome]) -> int:
    """Store what became of answered turns; a reflex that did not help is counted against. Returns how many were new."""
    new = 0
    for turn_id, outcome in outcomes.items():
        turn = await reflexes.set_outcome(turn_id, outcome)
        if turn is None:
            continue
        new += 1
        if turn.reflex_id and outcome is not Outcome.CONFIRMED:
            await _count(reflexes, turn.reflex_id, "unhelped")
    return new


async def teach(reflexes: ReflexStore) -> int:
    """Bring the taught answers of data/reflexes/ into the store, where they changed. Returns how many there are."""
    spec = llm.reflex_embedding_spec()
    wanted: dict[str, tuple[Reflex, list[str]]] = {}
    for locale, file in (("vi", TAUGHT_DIR / "vi.yaml"), ("en", TAUGHT_DIR / "en.yaml")):
        entries = yaml.safe_load(await asyncio.to_thread(file.read_text, "utf-8"))
        wanted |= taught.read(entries, "en" if locale == "en" else "vi", spec.ref)

    def text(reflex: Reflex) -> tuple[str, tuple[str, ...], str]:
        return reflex.template, tuple(reflex.examples), reflex.embedding_model

    known = {reflex.id: text(reflex) for reflex in await reflexes.all() if reflex.taught}
    if known == {name: text(reflex) for name, (reflex, _) in wanted.items()}:
        return len(wanted)
    phrases = [phrase for _, ways in wanted.values() for phrase in ways]
    # In a thread: `shop-agent ingest` has used the asynchronous client of this model in another event loop.
    vectors = iter(await asyncio.to_thread(llm.reflex_embeddings().embed_documents, phrases))
    learned = {}
    for name, (reflex, ways) in wanted.items():
        found = [next(vectors) for _ in ways]
        learned[name] = (reflex.model_copy(update={"embedding": found[0]}), found)
    await reflexes.teach(learned)
    logger.info("taught answers changed", count=len(wanted))
    return len(wanted)


async def learn(reflexes: ReflexStore, now: datetime) -> list[Reflex]:
    """The nightly run: take over what was taught, forget old turns, then propose reflexes (in shadow) from the rest."""
    await teach(reflexes)
    oldest = now - timedelta(days=TURN_RETENTION_DAYS)
    await reflexes.prune_turns(oldest)
    models = {Tier.FAST.value, Tier.LARGE.value}
    turns = [turn for turn in await reflexes.turns(oldest) if turn.tier in models][-MAX_TURNS_PER_NIGHT:]
    if not turns:
        return []
    spec = llm.reflex_embedding_spec()
    vectors = await llm.reflex_embeddings().aembed_documents([turn.question for turn in turns])
    # Comparing thousands of vectors takes seconds: off the event loop.
    found = await asyncio.to_thread(
        rules.learn, turns, vectors, await reflexes.all(), model=spec.ref, same=spec.same_question
    )
    for reflex in found:
        await reflexes.add(reflex)
    return found
