"""One planning round of the customer assistant: request reads, or answer and propose actions.

The cheapest tier that can answer does (`domain/model_calls.py`): code, a learned answer (`reflexes.py`), the decision
model's shortcuts, the fast model, then the large one. The two chat models are each other's fallback, except over the
daily budget.
"""

from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, ValidationError

from shop_agent import llm
from shop_agent.agents.shopping import code_answers, reflexes
from shop_agent.agents.shopping.decisions import Decision, FinalDecision, FinalReadDecision, ReadDecision
from shop_agent.agents.shopping.live_reply import LiveReply, PartialDecisions, Write
from shop_agent.agents.shopping.prompts import CORRECTION_PROMPT, FULL_PROMPT, INFO_PROMPT, PROFILE_PROMPT
from shop_agent.agents.shopping.routing import INFO_INTENTS, accepted_route, chat_tier, shortcut
from shop_agent.domain.customer.memory import CustomerProfile, profile_block
from shop_agent.domain.customer.settings import AssistantSettings, Step, assistant_settings
from shop_agent.domain.model_calls import Tier
from shop_agent.logging import get_logger

logger = get_logger(__name__)

TIER_ROLES = {Tier.FAST: llm.ModelRole.SHOPPER, Tier.LARGE: llm.ModelRole.ADVISOR}
# What the server sends for the agent's own use. The model never sees it: the profile reaches it as a filtered block.
CONTROL_FIELDS = {"settings", "profile", "customerProfile", "visitor", "stream"}


def _usage(raw: object) -> dict[str, int]:
    usage = getattr(raw, "usage_metadata", None) or {}
    details = usage.get("input_token_details") or {}
    return {
        "input": int(usage.get("input_tokens") or 0),
        "output": int(usage.get("output_tokens") or 0),
        "cached": int(details.get("cache_read") or 0),
    }


def _profile_block(request: dict[str, Any], settings: AssistantSettings) -> str:
    if not request.get("loggedIn") or not request.get("profile"):
        return ""
    try:
        profile = CustomerProfile.model_validate(request["profile"])
    except ValidationError:
        logger.warning("customer profile is invalid, answering without it")
        return ""
    return profile_block(profile, settings.memory, datetime.now(UTC))


class NoDecision(RuntimeError):
    """The model answered, but with nothing for the customer: no reads, and no words either."""

    def __init__(self, raw: object) -> None:
        super().__init__("No customer assistant decision")
        self.has_actions = _has_actions(raw)


def _has_actions(raw: object) -> bool:
    """Whether it prepared something for the customer to confirm and only forgot to say so."""
    calls = getattr(raw, "tool_calls", None)
    try:
        said = calls[0]["args"] if calls else json.loads(str(getattr(raw, "content", "")))
    except ValueError:
        return False
    return isinstance(said, dict) and bool(said.get("actions"))


def _schema(info_only: bool, reads_allowed: bool) -> type[BaseModel]:
    if info_only:
        return ReadDecision if reads_allowed else FinalReadDecision
    return Decision if reads_allowed else FinalDecision


async def _ask(
    tier: Tier, settings: AssistantSettings, schema: type[BaseModel], messages: list[Any], live: LiveReply | None
) -> tuple[BaseModel, Any]:
    role = TIER_ROLES[tier]
    chosen = settings.models.fast if tier is Tier.FAST else settings.models.large
    # The first use of another model builds its client, which reads files: not on the event loop.
    model = await asyncio.to_thread(llm.chosen_model, role, chosen) if chosen else llm.chat_model(role)
    structured = model.with_structured_output(schema, method=llm.structured_output_method(role), include_raw=True)
    config: Any = {"metadata": {"script_key": "customer-assistant"}}
    if live is None:
        result = await structured.ainvoke(messages, config)
    else:
        config["callbacks"] = [PartialDecisions(live, set(schema.model_fields))]
        result = {}
        async for part in structured.astream(messages, config):  # what makes the model stream
            result |= part
    parsed, raw = (result.get("parsed"), result.get("raw")) if isinstance(result, dict) else (result, None)
    if not isinstance(parsed, BaseModel):
        raise NoDecision(raw)
    return parsed, raw


async def _answer(
    tier: Tier,
    settings: AssistantSettings,
    schema: type[BaseModel],
    messages: list[Any],
    live: LiveReply | None,
    second_schema: type[BaseModel],
    final_schema: type[BaseModel],
) -> tuple[Tier, BaseModel, Any]:
    """The tier that answered, its decision and the raw message. `second_schema` is for a model that said nothing,
    `final_schema` for one that left out only the answer."""
    try:
        return tier, *await _ask(tier, settings, schema, messages, live)
    except Exception as exc:
        other = Tier.LARGE if tier is Tier.FAST else Tier.FAST
        same_model = llm.model_name(TIER_ROLES[other]) == llm.model_name(TIER_ROLES[tier])
        if same_model or (other is Tier.LARGE and (settings.over_budget or not settings.runs(Step.LARGE_MODEL))):
            if "Timeout" in type(exc).__name__:
                raise  # the customer has waited long enough
            # Nobody else to ask, and a second try costs less than a customer without an answer.
            logger.warning("customer model gave no answer, asking it once more", tier=tier.value)
            if live is not None:
                live.restart()
            schema = final_schema if isinstance(exc, NoDecision) and exc.has_actions else second_schema
            return tier, *await _ask(tier, settings, schema, messages, live)
        logger.warning("customer model failed, using the other tier", tier=tier.value, error=type(exc).__name__)
        if live is not None:
            live.restart()
        return other, *await _ask(other, settings, schema, messages, live)


def settings_of(request: dict[str, Any]) -> AssistantSettings:
    settings, valid = assistant_settings(request)
    if not valid:
        logger.warning("assistant settings are invalid, using the defaults")
    return settings


def _known_products(request: dict[str, Any]) -> set[int]:
    """Match the web's authoritative product-card projection. Other entity IDs cannot become recommendations."""
    listed = [(item, "id") for item in request.get("catalog", [])] + [
        (item, "productId") for item in request.get("cart", [])
    ]
    return {item[key] for item, key in listed if isinstance(item, dict) and isinstance(item.get(key), int)}


async def plan(
    request: dict[str, Any], route: dict[str, Any] | None = None, write: Write | None = None
) -> dict[str, Any]:
    """One planning round. `route` is this run's classification; later rounds carry it in the request. `write` gets the
    reply while it is written (`live_reply.py`)."""
    settings = settings_of(request)
    route = route or request.get("route") or {}
    live = LiveReply(write, _known_products(request)) if write else None
    decision = await _decide(request, route, settings, live)
    if live is not None:
        live.show(decision)
    turn_id = reflexes.after_answer(request, route, decision, settings)
    # Only a mark for the server to count: the models still answer the rest of the message and draft the contact.
    handoff = {"handoff": True} if route.get("intent") == "human" and not decision.get("reads") else {}
    return {**decision, **handoff, **({"turnId": turn_id} if turn_id else {})}


async def _decide(
    request: dict[str, Any], route: dict[str, Any], settings: AssistantSettings, live: LiveReply | None
) -> dict[str, Any]:
    profile = _profile_block(request, settings)
    request = {key: value for key, value in request.items() if key not in CONTROL_FIELDS}
    if len(json.dumps(request, ensure_ascii=False)) > 100000:
        raise ValueError("Customer context is too large")
    routed = {"route": route} if route else {}  # the web echoes it back on the next round
    if (by_code := code_answers.answer(request)) is not None:
        return {**by_code, **routed, "tier": Tier.CODE.value}
    if route.get("reflex") and (learned := await reflexes.answer(request, str(route["reflex"]), settings)) is not None:
        return {**learned, **routed, "tier": Tier.REFLEX.value}
    # What the models see of the route: the intent, not which learned answer is being tried.
    request.pop("route", None)
    if seen := {key: value for key, value in route.items() if key not in ("reflex", "shadow")}:
        request["route"] = seen
    quick = shortcut(request)
    reads_allowed = request.get("readsAllowed") is not False
    if quick is not None and (reads_allowed or not quick["reads"]):
        return {**quick, **routed, "tier": Tier.DECISION.value}

    info_only = accepted_route(request) in INFO_INTENTS
    prompt = INFO_PROMPT if info_only else FULL_PROMPT
    if profile:
        request["customerProfile"] = profile
        prompt += PROFILE_PROMPT
    if request.get("wrongNumbers"):
        prompt += CORRECTION_PROMPT
    messages = [
        SystemMessage(prompt),
        HumanMessage(json.dumps(request, ensure_ascii=False)),
    ]
    # Once something was read, the second try is for the answer alone: that schema requires one.
    second_schema = _schema(info_only, reads_allowed and not request.get("observations"))
    tier, parsed, raw = await _answer(
        chat_tier(request, settings),
        settings,
        _schema(info_only, reads_allowed),
        messages,
        live,
        second_schema,
        _schema(info_only, False),
    )
    decision: dict[str, Any] = {"reads": [], "actions": [], "productIds": [], **parsed.model_dump(exclude_none=True)}
    # The web owns the read budget. Model output cannot reopen an exhausted or denied budget.
    if not reads_allowed:
        decision["reads"] = []
    known_products = _known_products(request)
    decision["productIds"] = [product_id for product_id in decision["productIds"] if product_id in known_products]
    decision |= {**routed, "tier": tier.value}
    if settings.over_budget:
        decision["overBudget"] = True  # the server alerts the owner, once a day
        logger.warning("customer assistant over its daily budget", budget_vnd=settings.daily_budget_vnd)
    if raw is not None:
        decision["usage"] = _usage(raw)
    return decision
