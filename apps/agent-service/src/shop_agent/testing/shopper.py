"""The scripted customer assistant of the click tests (`tooling/acceptance/e2e/ai`): enough sense to walk through every
reply and every kind of card, never a judgement about a model. It reads the request a model would read, and names no
product, price or order that is not in it."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from typing import Any

from langchain_core.messages import BaseMessage, HumanMessage

_UNDER_MILLIONS = re.compile(r"dưới (\d+) triệu")
_PRODUCT_ID = re.compile(r"#(\d+)")
_CONFIRM = "Bạn xem lại rồi bấm xác nhận nhé, mình chưa thay đổi gì."

Turn = dict[str, Any]


def _reply(answer: str = "", **parts: Any) -> Turn:
    return {"reads": [], "actions": [], "productIds": [], "answer": answer, **parts}


def _products(request: Mapping[str, Any]) -> list[dict[str, Any]]:
    return [item for item in request.get("catalog") or [] if (item.get("stock") or 0) > 0]


def _search(message: str) -> dict[str, Any]:
    read: dict[str, Any] = {"kind": "search_products", "inStock": True, "sort": "price_asc"}
    if limit := _UNDER_MILLIONS.search(message):
        read["maxPrice"] = int(limit.group(1)) * 1_000_000
    return read


def _act(message: str, request: Mapping[str, Any]) -> Turn | None:
    """The card for what the customer asked to do."""
    named = _PRODUCT_ID.search(message)
    product = {"productId": int(named.group(1))} if named else {}
    actions: list[tuple[str, dict[str, Any] | None]] = [
        ("vào giỏ", {"kind": "cart_add", "quantity": 1, **product} if product else None),
        ("yêu thích", {"kind": "wishlist_add", **product} if product else None),
        ("thanh toán", {"kind": "checkout"}),
        ("nhắn cho cửa hàng", {"kind": "contact", "message": "Shop còn nhận giữ hàng cuối tuần này không?"}),
        ("mở trang ưu đãi", {"kind": "navigate", "path": "/uu-dai"}),
        ("làm trống giỏ", {"kind": "cart_clear"}),
    ]
    for words, action in actions:
        if words in message and action is not None:
            return _reply(_CONFIRM, actions=[action])
    return None


def answer(
    *, messages: Sequence[BaseMessage], metadata: Mapping[str, Any], tools: list[dict[str, Any]] | None
) -> dict[str, Any]:
    asked = next(message for message in reversed(messages) if isinstance(message, HumanMessage))
    request = json.loads(str(asked.content))
    message = str(request.get("message", "")).lower()
    may_read = request.get("readsAllowed") is not False
    has_read = bool(request.get("observations"))

    if turn := _act(message, request):
        return {"structured": turn}
    if "đơn hàng" in message and request.get("loggedIn"):
        if may_read and not has_read:
            return {"structured": _reply(reads=[{"kind": "my_orders"}])}
        return {"structured": _reply("Đây là các đơn gần đây của bạn, mở [Đơn hàng của bạn](/order-history) để xem.")}
    if "đổi trả" in message:
        if may_read and not has_read:
            return {"structured": _reply(reads=[{"kind": "store_policies"}])}
        return {"structured": _reply("Bạn xem điều kiện đổi trả ở nguồn bên dưới nhé.")}
    if may_read and not has_read:
        return {"structured": _reply(reads=[_search(message)])}
    found = _products(request)[:4]
    if not found:
        return {"structured": _reply("Hiện chưa có mẫu nào phù hợp, bạn thử tăng ngân sách nhé.")}
    names = "\n".join(f"- {item['name']}" for item in found)
    return {"structured": _reply(f"Mình tìm được mấy mẫu này:\n{names}", productIds=[item["id"] for item in found])}
