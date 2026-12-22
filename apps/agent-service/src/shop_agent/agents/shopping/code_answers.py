"""Tier 1: messages code answers alone. A pattern must match the whole message, so a longer question reaches a model.

The first round asks the web for the read; the next one fills the template from its result (`domain/customer/slots.py`).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from shop_agent.domain.customer.slots import Locale, fill, observed

GREETINGS: dict[Locale, str] = {
    "vi": "Chào bạn! Mình là trợ lý Model Universe. Mình có thể tìm kit theo ngân sách, so sánh mẫu, xem đơn hàng hoặc "
    "chuẩn bị giỏ hàng giúp bạn. Bạn đang tìm mẫu nào?",
    "en": "Hi! I'm the Model Universe assistant. I can find kits for your budget, compare models, check your orders or "
    "prepare your bag. What are you looking for?",
}
STAFF: dict[Locale, str] = {
    "vi": "Bạn có thể nhắn trực tiếp cho nhân viên shop ở [trang Liên hệ](/contact). Trong lúc chờ, mình vẫn hỗ trợ "
    "bạn tìm kit và xem đơn hàng ở đây.",
    "en": "You can reach the shop's staff on the [contact page](/contact). Meanwhile I can still help you find kits "
    "and check your orders here.",
}

_GREETING = re.compile(r"(xin )?chào( (shop|bạn|ad|admin|em|anh|chị))?( ạ)?|(hi|hello|hey|alo)( (shop|ad|there))?")
_ORDER_WORDS = r"đơn( hàng)?|order"
_ORDER_STATUS = re.compile(
    r"((cho (mình|em|tôi) )?(xem|kiểm tra|check|track)( giúp (mình|em|tôi))? )?"
    r"((trạng thái|tình trạng|status of|where is) )?(my )?"
    rf"({_ORDER_WORDS})( (số|mã|number))? ?#?(?P<order_id>\d{{1,9}})"
    r"( (đâu rồi|đến đâu rồi|tới đâu rồi|thế nào rồi|sao rồi|giao chưa|đã giao chưa|status))?( ạ)?"
)
_CART = re.compile(
    r"((cho (mình|em|tôi) )?xem )?giỏ( hàng)?( của (mình|em|tôi))?( (có gì|gồm những gì|đang có gì|hiện có gì))?( ạ)?"
    r"|(show |what's in |what is in )?my (cart|bag)"
)


@dataclass(frozen=True)
class CodeAnswer:
    name: str
    read: dict[str, Any]
    template: dict[Locale, str] = field(hash=False)


ORDER_TEMPLATE: dict[Locale, str] = {
    "vi": "Đơn #{order_id} đặt ngày {order_date} {order_status}, tổng {order_total}:\n{order_items}\n\n"
    "Bạn xem chi tiết và mã vận đơn ở [Đơn hàng của bạn](/order-history).",
    "en": "Order #{order_id} from {order_date} is {order_status}, total {order_total}:\n{order_items}\n\n"
    "See the details and the tracking code in [Your orders](/order-history).",
}
CART_TEMPLATE: dict[Locale, str] = {
    "vi": "Giỏ hàng của bạn đang có:\n{cart_lines}\n\nTổng tạm tính: {cart_total}, chưa gồm phí giao hàng. "
    "Bạn có thể [mở giỏ hàng](/cart) để đặt.",
    "en": "Your bag has:\n{cart_lines}\n\nSubtotal: {cart_total}, before shipping. You can [open your bag](/cart) to "
    "check out.",
}


def locale_of(request: dict[str, Any]) -> Locale:
    return "en" if request.get("locale") == "en" else "vi"


def reply(answer: str) -> dict[str, Any]:
    return {"reads": [], "actions": [], "productIds": [], "answer": answer}


def _normalized(message: object) -> str:
    text = re.sub(r"[\s,!?.…]+", " ", str(message or "").lower())
    return text.strip()


def _match(request: dict[str, Any]) -> CodeAnswer | None:
    message = _normalized(request.get("message"))
    if request.get("loggedIn") and (order := _ORDER_STATUS.fullmatch(message)):
        return CodeAnswer("order", {"kind": "my_order", "orderId": int(order["order_id"])}, ORDER_TEMPLATE)
    if request.get("cart") and _CART.fullmatch(message):
        return CodeAnswer("cart", {"kind": "cart_quote"}, CART_TEMPLATE)
    return None


def answer(request: dict[str, Any]) -> dict[str, Any] | None:
    """The decision for this round when code can answer the message; None sends it to the next tier."""
    if not request.get("history") and _GREETING.fullmatch(_normalized(request.get("message"))):
        return reply(GREETINGS[locale_of(request)])
    matched = _match(request)
    if matched is None:
        return None
    read_done = any(isinstance(o, dict) and "tool" in o for o in request.get("observations") or [])
    if not read_done:
        return {**reply(""), "reads": [matched.read]} if request.get("readsAllowed") is not False else None
    if observed(request, matched.read["kind"]) is None:
        return None  # not found, or not this customer's: the model explains it
    filled = fill(matched.template[locale_of(request)], request, locale_of(request))
    return reply(filled) if filled else None
