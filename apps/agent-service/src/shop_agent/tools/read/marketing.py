"""The shop's own marketing: running promotions, ad and post results, assets, and the owner's limits."""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta

from langchain.tools import tool

from shop_agent.domain.money import format_vnd
from shop_agent.tools.deps import ShopToolRuntime
from shop_agent.tools.read.common import MAX_ROWS, growth_snapshot


@tool
async def get_active_promotions(runtime: ShopToolRuntime) -> str:
    """Discounts and coupons running now (who created them, until when, their campaign)."""
    snapshot = await growth_snapshot(runtime)
    active = snapshot.active_promotions()
    if not active:
        return "No promotion is running."
    lines = []
    for promotion in active[:MAX_ROWS]:
        target = promotion.sku or f"coupon {promotion.ref}"
        minimum = f", orders from {format_vnd(promotion.min_order_vnd)}" if promotion.min_order_vnd else ""
        usage = f", used {promotion.usage_count}/{promotion.usage_limit}" if promotion.usage_limit is not None else ""
        campaign = f", campaign {promotion.campaign_ref}" if promotion.campaign_ref else ""
        lines.append(
            f"- {promotion.kind} {target}: {promotion.percent:g}% until {promotion.ends_at:%d/%m/%Y} "
            f"(by {promotion.source}{minimum}{usage}{campaign})"
        )
    if len(active) > MAX_ROWS:
        lines.append(f"... and {len(active) - MAX_ROWS} more")
    return "\n".join(lines)


@tool
async def get_campaign_performance(runtime: ShopToolRuntime, days: int = 30) -> str:
    """Paid ads and posts over the last `days` days: spend, clicks, conversions and ROAS per platform and campaign,
    and post engagement."""
    snapshot = await growth_snapshot(runtime)
    first = snapshot.today - timedelta(days=max(1, days))
    by_platform: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0, 0])
    by_campaign: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0, 0])
    for row in snapshot.ad_metrics:
        if row.day < first:
            continue
        for bucket in (by_platform[row.platform], by_campaign[row.campaign_ref or row.ad_ref]):
            bucket[0] += row.spend_vnd
            bucket[1] += row.clicks
            bucket[2] += row.conversions
            bucket[3] += row.conversion_value_vnd

    def line(name: str, totals: list[int]) -> str:
        spend, clicks, conversions, value = totals
        roas = f"{value / spend:.2f}" if spend else "-"
        return f"- {name}: spend {format_vnd(spend)}, {clicks} clicks, {conversions} conversions, ROAS {roas}"

    lines = [line(platform, totals) for platform, totals in sorted(by_platform.items())]
    lines += [line(f"campaign {ref}", totals) for ref, totals in sorted(by_campaign.items())[:MAX_ROWS]]
    posts = [row for row in snapshot.post_metrics if row.day >= first]
    if posts:
        lines.append(
            f"Posts: {len({p.post_ref for p in posts})} posts, {sum(p.reach for p in posts)} reach, "
            f"{sum(p.engagements for p in posts)} engagements, {sum(p.clicks for p in posts)} clicks"
        )
    return "\n".join(lines) or f"No paid ad or post ran in the last {days} days."


@tool
async def get_policy_limits(runtime: ShopToolRuntime) -> str:
    """The owner's controls: kill switch, margin floor, marketing spend ratio, budget caps, autonomy per capability,
    brand approval."""
    snapshot = await growth_snapshot(runtime)
    settings = snapshot.settings
    goal, caps = settings.goal, settings.caps
    cap = snapshot.targets.monthly_ad_cap_vnd if snapshot.targets else None
    monthly = format_vnd(cap) if cap is not None else "-"
    cap_source = "auto" if caps.monthly_ad_cap_vnd == "auto" else "set by the owner"
    lines = [
        f"Growth agent enabled: {'yes' if settings.growth_enabled else 'NO (kill switch on: no growth action)'}",
        f"Gross margin floor after discounts: {goal.margin_floor_pct:g}%",
        f"Marketing spend at most {goal.max_spend_ratio_pct:g}% of revenue",
        f"Paid-marketing caps: {monthly} a month ({cap_source}), "
        f"{format_vnd(caps.per_campaign_vnd)} per campaign, {format_vnd(caps.per_day_vnd)} per day",
        "Autonomy: " + ", ".join(f"{capability.value} {mode.value}" for capability, mode in settings.autonomy.items()),
        f"Brand guide approved: {'yes' if settings.brand_approved else 'no (growth copy stays in shadow)'}",
        f"High-risk approvals need two admins: {'yes' if settings.two_person_approval else 'no'}",
    ]
    return "\n".join(lines)


@tool
async def list_marketing_assets(runtime: ShopToolRuntime) -> str:
    """Images and videos staff uploaded for posts and ads (TikTok ads need a video)."""
    snapshot = await growth_snapshot(runtime)
    if not snapshot.assets:
        return "No marketing asset uploaded (no video: TikTok ads are not possible)."
    videos = sum(1 for asset in snapshot.assets if asset.kind == "video")
    lines = [f"{len(snapshot.assets)} assets, {videos} videos"]
    lines += [
        f"- #{asset.asset_id} {asset.kind} {asset.title}{f' ({asset.sku})' if asset.sku else ''}: {asset.url}"
        for asset in sorted(snapshot.assets, key=lambda a: a.created_at, reverse=True)[:MAX_ROWS]
    ]
    return "\n".join(lines)
