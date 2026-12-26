"""What the read tools share: the growth snapshot, the row limit and number formats."""

from __future__ import annotations

from shop_agent.domain.growth.snapshot import GrowthSnapshot
from shop_agent.tools.deps import ShopToolRuntime, get_deps

MAX_ROWS = 25


async def growth_snapshot(runtime: ShopToolRuntime) -> GrowthSnapshot:
    deps = await get_deps(runtime)
    return await deps.reader.growth_snapshot(deps.clock())


def signed_pct(value: float) -> str:
    return f"{value * 100:+.1f}%"
