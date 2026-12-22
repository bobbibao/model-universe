"""What the `customer_memory` graph keeps of one synthetic conversation: one line per fact, or `(none)`."""

from __future__ import annotations

from typing import Any

from langchain_core.messages import HumanMessage

from evals.evaluators import CaseOutput
from evals.fixtures import graph_fixture
from shop_agent.graphs.shopping.customer_memory import graph

SWITCHES = {"enabled": True, "categories": {"preferences": True}}


async def run_case(case: dict[str, Any], profile: str) -> CaseOutput:
    messages = [{"role": role, "text": text} for turn in case["conversation"] for role, text in turn.items()]
    request = {"messages": messages, "known": case.get("known", []), "memory": SWITCHES}
    with graph_fixture(profile, "customer-memory", {"learned": [], "forget": [], **case["scripted"]}):
        facts = (await graph.ainvoke({"request": request}))["facts"]
    text = "\n".join(f"{fact['kind']}: {fact['text']}" for fact in facts) or "(none)"
    return CaseOutput(messages=[HumanMessage(str(case["conversation"]))], final_text=text)
