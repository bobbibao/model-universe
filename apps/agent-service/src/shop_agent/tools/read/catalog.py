"""Products in stock: levels, age, velocity and dead stock. Numbers come from the shop snapshot and the domain."""

from __future__ import annotations

from langchain.tools import tool

from shop_agent.domain.detectors import DeadStockDetector
from shop_agent.domain.money import format_vnd
from shop_agent.tools.deps import ShopToolRuntime, get_deps
from shop_agent.tools.read.common import MAX_ROWS


@tool
async def find_dead_stock(runtime: ShopToolRuntime) -> str:
    """List dead stock: SKUs in stock 90+ days that sell at most 0.2 units a day (SOP-001), worst value first."""
    deps = await get_deps(runtime)
    now = deps.clock()
    snapshot = await deps.reader.snapshot(now)
    opportunities = DeadStockDetector().detect(snapshot, now)
    if not opportunities:
        return "No dead stock."
    items = sorted(snapshot.items(opportunities[0].skus), key=lambda i: i.quantity * i.unit_cost_vnd, reverse=True)
    lines = [opportunities[0].summary]
    lines += [
        f"- {i.sku} ({i.name}, {i.category}): {i.quantity} units, {i.days_in_stock} days, "
        f"{snapshot.velocity(i.sku):.2f}/day, cost value {format_vnd(i.quantity * i.unit_cost_vnd)}, "
        f"price {format_vnd(i.unit_price_vnd)}, channel {i.channel}, condition {i.condition}"
        for i in items[:MAX_ROWS]
    ]
    if len(items) > MAX_ROWS:
        lines.append(f"... and {len(items) - MAX_ROWS} more")
    return "\n".join(lines)


@tool
async def get_stock(skus: list[str], runtime: ShopToolRuntime) -> str:
    """Stock level, age, sales velocity, cost and price of the given SKUs."""
    deps = await get_deps(runtime)
    snapshot = await deps.reader.snapshot(deps.clock())
    items = snapshot.items(skus[:MAX_ROWS])
    if not items:
        return "None of these SKUs is in the shop."
    return "\n".join(
        f"- {i.sku} ({i.name}): {i.quantity} units, {i.days_in_stock} days in stock, "
        f"{snapshot.velocity(i.sku):.2f}/day, cost {format_vnd(i.unit_cost_vnd)}, price {format_vnd(i.unit_price_vnd)}"
        for i in items
    )
