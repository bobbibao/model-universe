"""What customers bought and sent back: sales, SKU performance and return rates, from the shop's snapshots."""

from __future__ import annotations

from collections import Counter
from collections.abc import Sequence
from datetime import timedelta

from langchain.tools import tool

from shop_agent.domain.detectors import HighReturnRateDetector
from shop_agent.domain.growth.snapshot import DailySales
from shop_agent.domain.money import format_vnd
from shop_agent.tools.deps import ShopToolRuntime, get_deps
from shop_agent.tools.read.common import MAX_ROWS, growth_snapshot, signed_pct


@tool
async def get_sales_summary(runtime: ShopToolRuntime, days: int = 30) -> str:
    """Revenue, orders, average order, gross profit and attributed orders over the last `days` days, against the
    `days` before them."""
    snapshot = await growth_snapshot(runtime)
    days = max(1, min(days, 180))
    last = snapshot.today - timedelta(days=1)
    current = snapshot.sales_between(last - timedelta(days=days - 1), last)
    previous = snapshot.sales_between(last - timedelta(days=2 * days - 1), last - timedelta(days=days))

    def describe(rows: Sequence[DailySales], label: str) -> str:
        revenue = sum(r.revenue_vnd for r in rows)
        orders = sum(r.orders for r in rows)
        profit = sum(r.gross_profit_vnd for r in rows)
        attributed = sum(r.attributed_orders for r in rows)
        coupons = sum(r.coupon_discount_vnd for r in rows)
        average = format_vnd(revenue / orders) if orders else "-"
        margin = f"{profit / revenue * 100:.1f}%" if revenue else "-"
        share = f"{attributed / orders * 100:.0f}%" if orders else "-"
        return (
            f"{label}: revenue {format_vnd(revenue)}, {orders} orders, average order {average}, gross profit "
            f"{format_vnd(profit)} (margin {margin}), coupon discounts {format_vnd(coupons)}, attributed orders {share}"
        )

    lines = [describe(current, f"Last {days} days"), describe(previous, f"The {days} days before")]
    cur, prev = sum(r.revenue_vnd for r in current), sum(r.revenue_vnd for r in previous)
    if prev:
        lines.append(f"Revenue change: {signed_pct((cur - prev) / prev)}")
    return "\n".join(lines)


@tool
async def get_sku_performance(skus: list[str], runtime: ShopToolRuntime) -> str:
    """Units sold over 7 and 28 days, daily velocity, stock cover, price, running discount and the lowest fresh
    competitor price of the given SKUs."""
    snapshot = await growth_snapshot(runtime)
    competitor_min: dict[str, int] = {}
    for price in snapshot.latest_competitor_prices():
        if price.sku:
            competitor_min[price.sku] = min(competitor_min.get(price.sku, price.price_vnd), price.price_vnd)
    lines = []
    for sku in skus[:MAX_ROWS]:
        item = snapshot.item(sku)
        if item is None:
            lines.append(f"- {sku}: not in the catalog")
            continue
        week, month = snapshot.sku_units(sku, 7), snapshot.sku_units(sku, 28)
        velocity = month / 28
        cover = f"{item.quantity / velocity:.0f} days" if velocity else "no recent sales"
        discount = (
            f", discount {item.discount_pct:g}% (sells at {format_vnd(item.sale_price_vnd)})"
            if item.discount_pct
            else ""
        )
        rival = f", lowest competitor {format_vnd(competitor_min[sku])}" if sku in competitor_min else ""
        lines.append(
            f"- {sku} ({item.name}, {item.category}): {week} units in 7 days, {month} in 28 days "
            f"({velocity:.2f}/day), {item.quantity} in stock (cover {cover}), price {format_vnd(item.price_vnd)}, "
            f"cost {format_vnd(item.unit_cost_vnd)}{discount}{rival}, status {item.inventory_status}"
        )
    return "\n".join(lines) or "No SKU given."


@tool
async def find_high_return_skus(runtime: ShopToolRuntime) -> str:
    """List SKUs whose 30-day return rate is above the SOP-002 threshold, with their return reasons."""
    deps = await get_deps(runtime)
    now = deps.clock()
    snapshot = await deps.reader.snapshot(now)
    opportunities = HighReturnRateDetector().detect(snapshot, now)
    if not opportunities:
        return "No SKU above the return-rate threshold."
    lines = [opportunities[0].summary]
    for sku in opportunities[0].skus[:MAX_ROWS]:
        returns = [r for r in snapshot.returns if r.sku == sku]
        sold = snapshot.units_sold_30d.get(sku, 0)
        reasons = ", ".join(f"{reason} x{n}" for reason, n in Counter(r.reason for r in returns).most_common())
        conditions = ", ".join(f"{c} x{n}" for c, n in Counter(r.condition for r in returns).most_common())
        lines.append(f"- {sku}: {len(returns)} returned of {sold} sold; reasons: {reasons}; conditions: {conditions}")
    return "\n".join(lines)
