"""Routing a customer turn with the decision model (`shop_agent.decision`).

Information-only intents drop the action rules and schema; a few intents have argument-free reads that run without a
planner round; a plain greeting needs no model.
"""

from __future__ import annotations

from typing import Any

from shop_agent import decision as decision_model

INTENTS: dict[str, str] = {
    "greeting": "Only a greeting, thanks or small talk, with no question or request",
    "search": "Find, browse, filter or get recommendations for kits, without asking to change the cart",
    "product": "A question about one specific kit: specifications, accessories, reviews, whether it is worth it",
    "compare": "Compare several kits or research which to choose, without asking to change the cart",
    "policy": "Shop policies: payment, deposit, shipping, returns, warranty, how ordering works",
    "orders": "The customer's own orders: status, cancellation, returns",
    "cart": "Change the cart or wishlist, apply a coupon, or check out",
    "account": "Profile, sign in or out, contacting the shop, or writing a review",
    "other": "Anything else",
}
INFO_INTENTS = {"greeting", "search", "compare", "policy"}
ROUTE_CONFIDENCE = 0.8
GREETINGS = {
    "vi": "Chào bạn! Mình là trợ lý Model Universe. Mình có thể tìm kit theo ngân sách, so sánh mẫu, xem đơn hàng hoặc "
    "chuẩn bị giỏ hàng giúp bạn. Bạn đang tìm mẫu nào?",
    "en": "Hi! I'm the Model Universe assistant. I can find kits for your budget, compare models, check your orders or "
    "prepare your bag. What are you looking for?",
}


def _current_product(request: dict[str, Any]) -> int | None:
    path = str(request.get("path") or "")
    prefix = "/shop/product/"
    tail = path[len(prefix) :] if path.startswith(prefix) else ""
    return int(tail) if tail.isdigit() else None


def _first_round(request: dict[str, Any]) -> bool:
    """No read has run yet in this turn (the current product page alone does not count)."""
    observations = request.get("observations") or []
    return not any(isinstance(item, dict) and "tool" in item for item in observations)


def accepted_route(request: dict[str, Any]) -> str | None:
    route = request.get("route")
    if isinstance(route, dict) and route.get("intent") in INTENTS:
        confidence = route.get("confidence")
        if isinstance(confidence, int | float) and confidence >= ROUTE_CONFIDENCE:
            return str(route["intent"])
    return None


async def classify(request: dict[str, Any]) -> dict[str, Any] | None:
    """Classify the first round of a turn; the web echoes the route back on later rounds."""
    if request.get("route") or not _first_round(request) or request.get("readsAllowed") is False:
        return None
    raw_history = request.get("history")
    history: list[Any] = raw_history if isinstance(raw_history, list) else []
    answers = await decision_model.decide(
        {"message": str(request.get("message") or ""), "recentHistory": history[-2:]},
        {
            "intent": decision_model.Choice(
                instructions="What does the customer want in their latest message?", criteria=INTENTS
            )
        },
    )
    answer = (answers or {}).get("intent")
    if not answer or answer.choice not in INTENTS:
        return None
    confidence = answer.confidence if answer.confidence is not None else answer.probabilities.get(answer.choice, 0.0)
    return {"intent": answer.choice, "confidence": round(float(confidence), 2)}


def shortcut(request: dict[str, Any]) -> dict[str, Any] | None:
    """Decisions that need no planner call: a greeting, or the obvious argument-free first read."""
    intent = accepted_route(request)
    if not intent or not _first_round(request):
        return None
    locale = "en" if request.get("locale") == "en" else "vi"
    if intent == "greeting" and not request.get("history"):
        return {"reads": [], "actions": [], "productIds": [], "answer": GREETINGS[locale]}
    reads: list[dict[str, Any]] = []
    if intent == "policy":
        reads = [{"kind": "store_policies"}]
    elif intent == "orders" and request.get("loggedIn"):
        reads = [{"kind": "my_orders"}]
    elif intent == "product" and (product_id := _current_product(request)):
        reads = [{"kind": "product_reviews", "productId": product_id}]  # its details are already observed
    return {"reads": reads, "actions": [], "productIds": [], "answer": ""} if reads else None
