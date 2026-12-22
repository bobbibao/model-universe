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


SLOTS: dict[str, Slot] = {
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
