"""How the shop is doing: the operational KPIs, and the month's revenue against its target."""

from __future__ import annotations

from langchain.tools import tool

from shop_agent.domain.growth.pacing import goal_pacing
from shop_agent.domain.kpi import KPI_CATALOG
from shop_agent.domain.kpi_calc import snapshot_kpis
from shop_agent.domain.money import format_vnd
from shop_agent.tools.deps import ShopToolRuntime, get_deps
from shop_agent.tools.read.common import growth_snapshot, signed_pct


@tool
async def get_kpis(runtime: ShopToolRuntime) -> str:
    """The shop's operational KPIs now (dead-stock value, return rate, days in stock, clearance revenue)."""
    deps = await get_deps(runtime)
    values = snapshot_kpis(await deps.reader.snapshot(deps.clock()))
    lines = []
    for name, value in values.items():
        kpi = KPI_CATALOG[name]
        shown = format_vnd(value) if kpi.unit == "vnd" else f"{value:g}{'%' if kpi.unit == 'percent' else ' days'}"
        lines.append(f"- {kpi.label} ({name}): {shown}")
    return "\n".join(lines)


@tool
async def get_goal_pacing(runtime: ShopToolRuntime) -> str:
    """This month's revenue so far against the monthly target and a weekday-weighted pace, and the ad budget."""
    snapshot = await growth_snapshot(runtime)
    pacing = goal_pacing(snapshot)
    period = f"{pacing.month_start:%m/%Y}, to {pacing.today:%d/%m}"
    lines = [f"Month-to-date revenue ({period}): {format_vnd(pacing.month_to_date_vnd)}"]
    if pacing.target_vnd is None:
        lines.append("No revenue target yet (no sales history and none set by the owner).")
    else:
        lines.append(f"Monthly target: {format_vnd(pacing.target_vnd)} ({pacing.target_source})")
        if pacing.expected_to_date_vnd is not None:
            lines.append(f"Expected by today (weekday-weighted pace): {format_vnd(pacing.expected_to_date_vnd)}")
        if pacing.gap_pct is not None:
            lines.append(
                f"Against pace: {signed_pct(pacing.gap_pct)} ({'behind' if pacing.behind else 'on or ahead of pace'})"
            )
    if snapshot.targets:
        lines.append(
            f"Paid-marketing cap this month: {format_vnd(snapshot.targets.monthly_ad_cap_vnd)} "
            f"({snapshot.targets.monthly_ad_cap_source})"
        )
    period = f"{pacing.today:%Y-%m}"
    budget = next((b for b in snapshot.budget if b.period == period), None)
    if budget:
        lines.append(
            f"Ad budget {period}: reserved {format_vnd(budget.reserved_vnd)}, spent {format_vnd(budget.spent_vnd)}, "
            f"remaining {format_vnd(budget.remaining_vnd)}"
        )
    return "\n".join(lines)
