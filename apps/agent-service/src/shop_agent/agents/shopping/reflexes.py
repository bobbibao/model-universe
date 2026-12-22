"""Tier 0 of the customer assistant: learned answers (`domain/customer/reflexes.py`), and how they are learned.

In a turn, everything here is an optimisation: off, slow or broken, the message takes the models' path. The nightly
learning and the outcomes come from the shop's worker through the `customer_reflexes` graph.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Mapping
from datetime import UTC, datetime, timedelta
from typing import Any

from shop_agent import llm
from shop_agent.adapters.reflex_db import ReflexDb
from shop_agent.config import get_settings
from shop_agent.domain.customer import reflexes as rules
from shop_agent.domain.customer.reflexes import Outcome, Reflex, ReflexStatus, ReflexStore, Turn
from shop_agent.domain.customer.sensitive import sensitive_kind
from shop_agent.domain.customer.settings import AssistantSettings, Step
from shop_agent.domain.customer.slots import Locale, fill
from shop_agent.domain.model_calls import Tier
from shop_agent.domain.pii import redact
from shop_agent.logging import get_logger

logger = get_logger(__name__)

TURN_RETENTION_DAYS = 30
MAX_TURNS_PER_NIGHT = 5000

_store: ReflexStore | None = None


def set_store(store: ReflexStore | None) -> None:
    """Use this store (tests); None goes back to the agent's own database."""
    global _store  # process-wide, like the database it stands for
    _store = store


def store() -> ReflexStore | None:
    """None when the agent has no database: there are no reflexes then."""
    global _store
    if _store is None and (dsn := get_settings().database_url):
        _store = ReflexDb(dsn)
    return _store


async def _optional[T](work: Awaitable[T]) -> T | None:
    try:
        return await asyncio.wait_for(work, get_settings().reflex_timeout_seconds)
    except Exception as exc:
        logger.warning("reflexes skipped", error=type(exc).__name__)
        return None


def _locale(request: Mapping[str, Any]) -> Locale:
    return "en" if request.get("locale") == "en" else "vi"


async def find(request: Mapping[str, Any], settings: AssistantSettings) -> dict[str, str]:
    """`{"reflex": id}` when a learned answer fits this message, `{"shadow": id}` when one is being tried, or `{}`."""
    message, reflexes = str(request.get("message") or ""), store()
    if reflexes is None or not settings.runs(Step.REFLEXES) or not rules.can_be_reflex(message):
        return {}
    same = llm.reflex_embedding_spec().same_question
    found = await _optional(_nearest(reflexes, message, _locale(request)))
    if found is None or found[1] < same or rules.missing_reads(found[0], request) is None:
        return {}
    return {"reflex" if found[0].status is ReflexStatus.ON else "shadow": found[0].id}


async def _nearest(reflexes: ReflexStore, message: str, locale: Locale) -> tuple[Reflex, float] | None:
    vector = await llm.reflex_embeddings().aembed_query(rules.question_key(message))
    return await reflexes.nearest(vector, locale, llm.reflex_embedding_spec().ref)


async def answer(request: Mapping[str, Any], reflex_id: str, settings: AssistantSettings) -> dict[str, Any] | None:
    """The reflex's decision for this round (its reads, then its filled template); None sends it to the models."""
    reflexes = store()
    if reflexes is None or not settings.runs(Step.REFLEXES):
        return None
    reflex = await _optional(reflexes.get(reflex_id))
    if reflex is None or reflex.status is not ReflexStatus.ON or reflex.owner_off:
        return None  # switched off since the first round
    needed = rules.missing_reads(reflex, request)
    if needed is None or (needed and request.get("readsAllowed") is False):
        return None
    text = "" if needed else fill(reflex.template, request, reflex.locale)
    return None if text is None else {"reads": needed, "actions": [], "productIds": [], "answer": text}


async def after_answer(
    request: Mapping[str, Any], route: Mapping[str, Any], decision: Mapping[str, Any], settings: AssistantSettings
) -> str | None:
    """Log a finished turn and score its reflex. Returns the turn's id, for the outcome the server reports later."""
    question, reflexes = str(request.get("message") or ""), store()
    if reflexes is None or not settings.runs(Step.REFLEXES) or decision.get("reads") or sensitive_kind(question):
        return None
    return await _optional(_record(reflexes, request, route, decision, question))


async def _record(
    reflexes: ReflexStore,
    request: Mapping[str, Any],
    route: Mapping[str, Any],
    decision: Mapping[str, Any],
    question: str,
) -> str:
    locale, text = _locale(request), str(decision.get("answer") or "")
    by_reflex = decision.get("tier") == Tier.REFLEX.value
    template = None if by_reflex or decision.get("actions") else rules.templatize(text, request, locale)
    turn = Turn(
        at=datetime.now(UTC),
        locale=locale,
        question=redact(question)[: rules.MAX_QUESTION_CHARS],
        intent=str(route["intent"]) if route.get("intent") else None,
        tier=str(decision.get("tier")),
        template=template,
        facts_key=rules.facts_key(template, request, locale) if template else None,
        reflex_id=str(route["reflex"]) if by_reflex else None,
    )
    await reflexes.log_turn(turn)
    if by_reflex:
        await _count(reflexes, str(route["reflex"]), "hits")
    elif route.get("shadow") and (tried := await reflexes.get(str(route["shadow"]))):
        right = not decision.get("actions") and rules.agrees(tried, text, request)
        await _count(reflexes, tried.id, "matches" if right else "misses")
    return turn.id


async def _count(reflexes: ReflexStore, reflex_id: str, counter: str) -> None:
    counted = await reflexes.count(reflex_id, counter)
    if counted is None:
        return
    changed = rules.next_state(counted)
    if changed.status is not counted.status or changed.demotions != counted.demotions:
        await reflexes.save(changed)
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


async def learn(reflexes: ReflexStore, now: datetime) -> list[Reflex]:
    """The nightly run: forget old turns, then propose reflexes (in shadow) from the rest."""
    oldest = now - timedelta(days=TURN_RETENTION_DAYS)
    await reflexes.prune_turns(oldest)
    models = {Tier.FAST.value, Tier.LARGE.value}
    turns = [turn for turn in await reflexes.turns(oldest) if turn.tier in models][-MAX_TURNS_PER_NIGHT:]
    if not turns:
        return []
    spec = llm.reflex_embedding_spec()
    vectors = await llm.reflex_embeddings().aembed_documents([rules.question_key(turn.question) for turn in turns])
    # Comparing thousands of vectors takes seconds: off the event loop.
    found = await asyncio.to_thread(
        rules.learn, turns, vectors, await reflexes.all(), model=spec.ref, same=spec.same_question
    )
    for reflex in found:
        await reflexes.save(reflex)
    return found


async def switch(reflexes: ReflexStore, reflex_id: str, *, on: bool) -> Reflex | None:
    """The owner's switch. Turned back on, a reflex proves itself in shadow again."""
    reflex = await reflexes.get(reflex_id)
    if reflex is None:
        return None
    changed = reflex.model_copy(update={"owner_off": not on})
    if on and (reflex.owner_off or reflex.status is ReflexStatus.OFF):
        changed = rules.back_to_shadow(changed)
    await reflexes.save(changed)
    return changed
