"""Answers written by code: a template whose slots are filled from what the web has just read for this customer.

A slot is one fact of a live read, formatted for people. The set is closed: a template can name nothing else, and one
missing fact means no answer, so the message goes on to a model instead of getting a guess.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from shop_agent.domain.money import format_vnd

Locale = Literal["vi", "en"]
SLOT = re.compile(r"\{([a-z_]+)\}")
VIETNAM = timezone(timedelta(hours=7))
MAX_LINES = 8

ORDER_STATUS: dict[Locale, dict[str, str]] = {
    "vi": {
        "PROCESSING": "đang được chuẩn bị",
        "SHIPPED": "đang giao",
        "DELIVERED": "đã giao",
        "CANCELLED": "đã hủy",
    },
    "en": {
        "PROCESSING": "being prepared",
        "SHIPPED": "on its way",
        "DELIVERED": "delivered",
        "CANCELLED": "cancelled",
    },
}


@dataclass(frozen=True)
class Slot:
    read: str  # the read (StoreRead kind) whose data it comes from
    render: Callable[[Any, Locale], str | None]


def _vnd(value: Any) -> str | None:
    return format_vnd(value) if isinstance(value, int) and not isinstance(value, bool) else None


def _text(value: Any) -> str | None:
    return value.strip() or None if isinstance(value, str) else None


def _count(value: Any) -> str | None:
    return str(value) if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def _in_stock(value: Any) -> str | None:
    """Only a positive stock: being sold out needs an answer that offers something else."""
    return _count(value) if value else None


def _latest(orders: Any) -> Mapping[str, Any]:
    rows = orders.get("orders")
    return rows[0] if isinstance(rows, list) and rows and isinstance(rows[0], Mapping) else {}


def _date(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        return None
    return moment.astimezone(VIETNAM).strftime("%d/%m/%Y") if moment.tzinfo else None


def _lines(rows: Any, name: Callable[[Mapping[str, Any]], str | None], total: int | None = None) -> str | None:
    """One bullet per row; None when a row has no name, or when rows may have been cut off before they got here."""
    if not isinstance(rows, list) or not rows or len(rows) > MAX_LINES:
        return None
    if total is None and len(rows) == MAX_LINES:
        return None  # the web sends at most this many: nothing says whether there were more
    bullets, units = [], 0
    for row in rows:
        label = name(row) if isinstance(row, Mapping) else None
        quantity = row.get("quantity") if isinstance(row, Mapping) else None
        if label is None or not isinstance(quantity, int):
            return None
        units += quantity
        bullets.append(f"- {label} x {quantity}")
    return None if total is not None and total != units else "\n".join(bullets)


def _cart_lines(cart: Any, _: Locale) -> str | None:
    def label(line: Mapping[str, Any]) -> str | None:
        product, amount = line.get("product"), _vnd(line.get("lineTotal"))
        name = _text(product.get("name")) if isinstance(product, Mapping) else None
        return f"{name}: {amount}" if name and amount else None

    # A line that is out of stock or no longer sold needs advice, not a list.
    return None if cart.get("hasIssues") is not False else _lines(cart.get("lines"), label, cart.get("itemCount"))


TIERS: dict[Locale, dict[str, str]] = {
    "vi": {
        "BRONZE": "Đồng",
        "SILVER": "Bạc",
        "GOLD": "Vàng",
        "PLATINUM": "Bạch kim",
        "EMERALD": "Lục bảo",
        "DIAMOND": "Kim cương",
    },
    "en": {},
}


def _number(value: Any, locale: Locale) -> str | None:
    """A share or a count: 0,3 in Vietnamese, 0.3 in English."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    text = f"{value:g}"
    return text.replace(".", ",") if locale == "vi" else text


BUILT: dict[Locale, dict[str, str]] = {
    "vi": {"assembled": "đã lắp sẵn", "unassembled": "chưa lắp, bạn tự ráp"},
    "en": {"assembled": "already built", "unassembled": "not built yet: you build it"},
}


def _fact(name: str, render: Callable[[Any, Locale], str | None]) -> Slot:
    """A rule of the shop, the same for every customer."""

    def shown(policies: Any, locale: Locale) -> str | None:
        facts = policies.get("facts")
        return render(facts.get(name), locale) if isinstance(facts, Mapping) else None

    return Slot("store_policies", shown)


def _rows(value: Any, line: Callable[[Mapping[str, Any]], str | None], between: str) -> str | None:
    lines = [line(row) if isinstance(row, Mapping) else None for row in value] if isinstance(value, list) else []
    return between.join(str(text) for text in lines) if lines and None not in lines else None


def _free_shipping(value: Any, locale: Locale) -> str | None:
    def line(row: Mapping[str, Any]) -> str | None:
        least, most = _vnd(row.get("minOrderVnd")), _vnd(row.get("maxShippingVnd"))
        if least is None or most is None:
            return None
        if locale == "vi":
            return f"giảm tới {most} phí ship cho đơn từ {least}"
        return f"up to {most} off the fee for orders from {least}"

    return _rows(value, line, ", ")


def _hold_steps(value: Any, locale: Locale) -> str | None:
    def line(row: Mapping[str, Any]) -> str | None:
        percent, days = _count(row.get("fromPercent")), _count(row.get("days"))
        if percent is None or days is None:
            return None
        return f"- Cọc từ {percent}%: giữ {days} ngày" if locale == "vi" else f"- From {percent}%: {days} days"

    return _rows(value, line, "\n")


def _tiers(value: Any, locale: Locale) -> str | None:
    def line(row: Mapping[str, Any]) -> str | None:
        name, points = str(row.get("name")), row.get("points")
        percent = _number(row.get("percent"), locale)
        if not isinstance(points, int) or percent is None:
            return None
        if locale == "vi":
            return f"- {TIERS['vi'].get(name, name)}, từ {points:,} điểm: thêm {percent}%".replace(
                f"{points:,}", f"{points:,}".replace(",", ".")
            )
        return f"- {name.capitalize()}, from {points:,} points: {percent}% more"

    return _rows(value, line, "\n")


SLOTS: dict[str, Slot] = {
    "shop_address": _fact("address", lambda value, _: _text(value)),
    "shop_hours": _fact("hours", lambda value, _: _text(value)),
    "shop_phone": _fact("phone", lambda value, _: _text(value)),
    "shop_email": _fact("email", lambda value, _: _text(value)),
    "deposit_percent": _fact("depositPercent", _number),
    "cancel_fee_percent": _fact("cancelFeePercent", _number),
    "cancel_fee_least": _fact("cancelFeeLeastVnd", lambda value, _: _vnd(value)),
    "payment_minutes": _fact("paymentLinkMinutes", _number),
    "return_hours": _fact("returnHours", _number),
    "freeship_tiers": _fact("freeShipping", _free_shipping),
    "hold_percent": _fact("holdPercent", _number),
    "hold_steps": _fact("holdSteps", _hold_steps),
    "hold_days_most": _fact("holdDaysMost", _number),
    "buyback_percent": _fact("buybackPercent", _number),
    "pawn_percent": _fact("pawnPercent", _number),
    "pawn_daily": _fact("pawnDailyPercent", _number),
    "point_vnd": _fact("pointVnd", lambda value, _: _vnd(value)),
    "tier_lines": _fact("tiers", _tiers),
    "review_points": _fact("reviewPoints", _number),
    "review_photo_points": _fact("reviewPhotoPoints", _number),
    "review_days": _fact("reviewDays", _number),
    "order_id": Slot("my_order", lambda order, _: _count(order.get("id"))),
    "order_status": Slot("my_order", lambda order, locale: ORDER_STATUS[locale].get(str(order.get("status")))),
    "order_total": Slot("my_order", lambda order, _: _vnd(order.get("total"))),
    "order_date": Slot("my_order", lambda order, _: _date(order.get("createdAt"))),
    "order_items": Slot("my_order", lambda order, _: _lines(order.get("items"), lambda i: _text(i.get("productName")))),
    "latest_order_id": Slot("my_orders", lambda orders, _: _count(_latest(orders).get("id"))),
    "latest_order_status": Slot(
        "my_orders", lambda orders, locale: ORDER_STATUS[locale].get(str(_latest(orders).get("status")))
    ),
    "latest_order_total": Slot("my_orders", lambda orders, _: _vnd(_latest(orders).get("total"))),
    "latest_order_date": Slot("my_orders", lambda orders, _: _date(_latest(orders).get("createdAt"))),
    "cart_lines": Slot("cart_quote", _cart_lines),
    "cart_total": Slot("cart_quote", lambda cart, _: _vnd(cart.get("total"))),
    "product_name": Slot("product_details", lambda product, _: _text(product.get("name"))),
    "product_price": Slot("product_details", lambda product, _: _vnd(product.get("salePrice"))),
    "product_stock": Slot("product_details", lambda product, _: _in_stock(product.get("stock"))),
    "product_scale": Slot("product_details", lambda product, _: _text(product.get("scale"))),
    "product_brand": Slot("product_details", lambda product, _: _text(product.get("brand"))),
    "product_built": Slot(
        "product_details", lambda product, locale: BUILT[locale].get(str(product.get("assemblyState")))
    ),
}


def observed(request: Mapping[str, Any], read: str) -> Mapping[str, Any] | None:
    """What the last read of that kind returned. The web sends a product's facts once, in the catalog, and only its id
    in the observation."""
    for item in reversed(request.get("observations") or []):
        if not isinstance(item, Mapping):
            continue
        tool = item.get("tool")
        on_page = read == "product_details" and item.get("kind") == "current_product"  # read by the web for this turn
        if not on_page and (not isinstance(tool, Mapping) or tool.get("kind") != read):
            continue
        data = item.get("data")
        if not isinstance(data, Mapping):
            return None  # it failed (`error`): an older result of the same read would be stale
        if read == "product_details":
            products = [p for p in request.get("catalog") or [] if isinstance(p, Mapping)]
            return next((p for p in products if p.get("id") == data.get("productId")), None)
        return data
    return None


def slot_value(name: str, request: Mapping[str, Any], locale: Locale) -> str | None:
    slot = SLOTS.get(name)
    data = observed(request, slot.read) if slot else None
    return slot.render(data, locale) if slot and data is not None else None


def slots_of(template: str) -> list[str]:
    return SLOT.findall(template)


def fill(template: str, request: Mapping[str, Any], locale: Locale) -> str | None:
    """The template with every slot filled, or None when a fact is missing."""
    values = {name: slot_value(name, request, locale) for name in slots_of(template)}
    if any(value is None for value in values.values()):
        return None
    return SLOT.sub(lambda match: str(values[match.group(1)]), template)
