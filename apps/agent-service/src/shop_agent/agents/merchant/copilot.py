"""The shop operations copilot (docs/ARCHITECTURE.md section 6.3): one deep agent, used in chat (the console's
copilot page) and by the daily-briefing cron.

It has the read, estimator and knowledge tools and the write tools; a write that changes the shop pauses for a person
(`agents/shared/approval.py`). Three subagents isolate context and privilege, and none can write to the shop or to a
file:

- `analyst`: exploratory SQL over the analytics views, and the competitor and market reads (text written by others);
- `customer_voice`: the only reader of what customers tell the shop, with emails and phone numbers redacted;
- `copywriter`: customer-facing copy, checked by the brand lint.

Playbooks are the runtime skills (`skills/`, read-only). What the owner taught it is `/memories/AGENTS.md` in the
Store, and every change to that file is approved like a write.
"""

from __future__ import annotations

from typing import Any

from deepagents import (
    FilesystemPermission,
    GeneralPurposeSubagentProfile,
    HarnessProfile,
    SubAgent,
    create_deep_agent,
    register_harness_profile,
)
from deepagents.backends import CompositeBackend, FilesystemBackend, StateBackend, StoreBackend
from langchain_core.language_models import BaseChatModel
from langgraph.store.base import BaseStore
from langgraph.types import Checkpointer

from shop_agent import llm
from shop_agent.agents.merchant.investigator import PROMPTS_DIR
from shop_agent.agents.merchant.kinds import SKILLS_DIR
from shop_agent.agents.shared.approval import ApprovalMiddleware, approval_policy
from shop_agent.agents.shared.language import language_name
from shop_agent.agents.shared.middleware import role_middleware
from shop_agent.agents.shared.pii import redact
from shop_agent.config import get_settings
from shop_agent.domain.pii import VN_PHONE
from shop_agent.tools.propose.writes import WRITE_TOOLS
from shop_agent.tools.read.brand import check_copy
from shop_agent.tools.read.catalog import find_dead_stock, get_stock
from shop_agent.tools.read.estimators import ESTIMATOR_TOOLS
from shop_agent.tools.read.knowledge import KNOWLEDGE_TOOLS, search_knowledge, search_products
from shop_agent.tools.read.market import (
    get_competitor_campaigns,
    get_competitor_prices,
    get_market_trends,
    get_upcoming_events,
)
from shop_agent.tools.read.marketing import (
    get_active_promotions,
    get_campaign_performance,
    get_policy_limits,
    list_marketing_assets,
)
from shop_agent.tools.read.metrics import get_goal_pacing, get_kpis
from shop_agent.tools.read.orders import find_high_return_skus, get_sales_summary, get_sku_performance
from shop_agent.tools.read.sql import SQL_TOOLS

PROMPTS = {
    name: (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")
    for name in ("assistant", "analyst", "customer_voice", "copywriter")
}
SKILLS = ["/skills/"]
MEMORY_FILE = "/memories/AGENTS.md"
MEMORY_NAMESPACE = ("memories",)
# Subagents read files (skills, memory) and write none: only the main agent learns, and only with approval.
READ_ONLY_FILES = [FilesystemPermission(operations=["write"], paths=["/**"], mode="deny")]

# Every read tool except those returning text written by others (competitors: the analyst; customers: customer_voice).
READ_TOOLS = [
    find_dead_stock,
    get_stock,
    get_kpis,
    get_sales_summary,
    get_sku_performance,
    get_goal_pacing,
    get_active_promotions,
    get_campaign_performance,
    get_market_trends,
    get_upcoming_events,
    get_policy_limits,
    list_marketing_assets,
    check_copy,
]


def prompt(name: str) -> str:
    text = PROMPTS[name].replace("{language}", language_name(get_settings().agent_language))
    if name == "copywriter":
        from shop_agent.adapters.growth_files import POST_TEMPLATE

        text += "\nMandatory owner template for Facebook posts (examples are not current offers):\n" + POST_TEMPLATE
    return text


def subagents() -> list[SubAgent]:
    worker = llm.chat_model(llm.ModelRole.WORKER)
    return [
        SubAgent(
            name="analyst",
            description=(
                "Answers data questions with SQL over the shop's analytics views, and reads competitor prices, "
                "competitor campaigns and market trends. Use it for anything that needs many rows."
            ),
            system_prompt=prompt("analyst"),
            tools=[*SQL_TOOLS, get_competitor_prices, get_competitor_campaigns, get_market_trends, get_sales_summary],
            model=worker,
            middleware=role_middleware(llm.ModelRole.WORKER, model_call_limit=15),
            permissions=READ_ONLY_FILES,
        ),
        SubAgent(
            name="customer_voice",
            description="Reads what customers tell the shop (returns and their reasons) and reports the patterns.",
            system_prompt=prompt("customer_voice"),
            tools=[find_high_return_skus, search_knowledge],
            model=worker,
            middleware=[
                redact("email"),
                redact("vn_phone", VN_PHONE),
                *role_middleware(llm.ModelRole.WORKER),
            ],
            permissions=READ_ONLY_FILES,
        ),
        SubAgent(
            name="copywriter",
            description=(
                "Writes customer-facing Vietnamese copy (posts, coupon titles, ad text) in the brand voice. Give it "
                "the product, the offer and every number the copy may quote."
            ),
            system_prompt=prompt("copywriter"),
            tools=[check_copy, search_knowledge, search_products],
            model=llm.chat_model(llm.ModelRole.WRITER),
            middleware=role_middleware(llm.ModelRole.WRITER),
            permissions=READ_ONLY_FILES,
            skills=SKILLS,
        ),
    ]


def _without_general_purpose_subagent(model: BaseChatModel) -> None:
    """deepagents adds a `general-purpose` subagent with every tool of the main agent, the write tools included,
    unless the model's harness profile disables it. The copilot's subagents are its own (section 6.3)."""
    provider = model._get_ls_params().get("ls_provider")  # the key deepagents looks the profile up by
    if provider:
        profile = HarnessProfile(general_purpose_subagent=GeneralPurposeSubagentProfile(enabled=False))
        register_harness_profile(provider, profile)


def build(checkpointer: Checkpointer = None, store: BaseStore | None = None) -> Any:
    model = llm.chat_model(llm.ModelRole.PLANNER)
    _without_general_purpose_subagent(model)
    return create_deep_agent(
        model=model,
        tools=[*READ_TOOLS, *ESTIMATOR_TOOLS, *KNOWLEDGE_TOOLS, *WRITE_TOOLS],
        system_prompt=prompt("assistant"),
        middleware=[ApprovalMiddleware(), *role_middleware(llm.ModelRole.PLANNER, model_call_limit=20)],
        subagents=subagents(),
        skills=SKILLS,
        memory=[MEMORY_FILE],
        interrupt_on=approval_policy(),
        backend=CompositeBackend(
            default=StateBackend(),
            routes={
                "/skills/": FilesystemBackend(root_dir=SKILLS_DIR, virtual_mode=True),
                "/memories/": StoreBackend(namespace=lambda _runtime: MEMORY_NAMESPACE),
            },
        ),
        permissions=[
            FilesystemPermission(operations=["write"], paths=["/skills/**"], mode="deny"),
            FilesystemPermission(operations=["write"], paths=["/memories/**"], mode="interrupt"),
        ],
        checkpointer=checkpointer,
        store=store,
        name="assistant",
    )
