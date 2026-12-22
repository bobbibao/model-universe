"""One planning round of the customer assistant: request reads, or answer and propose actions."""

from __future__ import annotations

import json
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel

from shop_agent import llm
from shop_agent.agents.shopping.decisions import Decision, FinalDecision, FinalReadDecision, ReadDecision
from shop_agent.agents.shopping.prompts import FULL_PROMPT, INFO_PROMPT
from shop_agent.agents.shopping.routing import INFO_INTENTS, accepted_route, shortcut


def _usage(raw: object) -> dict[str, int]:
    usage = getattr(raw, "usage_metadata", None) or {}
    details = usage.get("input_token_details") or {}
    return {
        "input": int(usage.get("input_tokens") or 0),
        "output": int(usage.get("output_tokens") or 0),
        "cached": int(details.get("cache_read") or 0),
    }


async def plan(request: dict[str, Any], route: dict[str, Any] | None = None) -> dict[str, Any]:
    """One planning round. `route` is this run's classification; later rounds carry it in the request."""
    request = dict(request)
    if len(json.dumps(request, ensure_ascii=False)) > 100000:
        raise ValueError("Customer context is too large")
    if route:
        request["route"] = route
    quick = shortcut(request)
    reads_allowed = request.get("readsAllowed") is not False
    if quick is not None and (reads_allowed or not quick["reads"]):
        return {**quick, **({"route": request["route"]} if request.get("route") else {})}

    info_only = accepted_route(request) in INFO_INTENTS
    schema: type[BaseModel]
    if info_only:
        schema = ReadDecision if reads_allowed else FinalReadDecision
    else:
        schema = Decision if reads_allowed else FinalDecision
    model = llm.chat_model(llm.ModelRole.SHOPPER).with_structured_output(
        schema, method=llm.structured_output_method(llm.ModelRole.SHOPPER), include_raw=True
    )
    result = await model.ainvoke(
        [
            SystemMessage(INFO_PROMPT if info_only else FULL_PROMPT),
            HumanMessage(json.dumps(request, ensure_ascii=False)),
        ],
        {"metadata": {"script_key": "customer-assistant"}},
    )
    parsed, raw = (result.get("parsed"), result.get("raw")) if isinstance(result, dict) else (result, None)
    if not isinstance(parsed, BaseModel):
        raise RuntimeError("No customer assistant decision")
    decision: dict[str, Any] = {"reads": [], "actions": [], "productIds": [], **parsed.model_dump(exclude_none=True)}
    # The web owns the read budget. Model output cannot reopen an exhausted or denied budget.
    if not reads_allowed:
        decision["reads"] = []
    # Match the web's authoritative product-card projection. Other entity IDs cannot become recommendations.
    known_products = {
        item["id"] for item in request.get("catalog", []) if isinstance(item, dict) and isinstance(item.get("id"), int)
    }
    known_products.update(
        item["productId"]
        for item in request.get("cart", [])
        if isinstance(item, dict) and isinstance(item.get("productId"), int)
    )
    decision["productIds"] = [product_id for product_id in decision["productIds"] if product_id in known_products]
    if request.get("route"):
        decision["route"] = request["route"]
    if raw is not None:
        decision["usage"] = _usage(raw)
    return decision
