"""Customer planner. Store reads are performed by the web, with customer-scoped permissions.

This graph has no shop-operations tools, Store access, external browsing or write credentials.
The web drives a bounded observe/plan loop and the browser displays editable action proposals.

Cost and latency: a message goes to the cheapest tier that can answer it, and each decision says which one did (`tier`).
Code answers greetings, an order's status and the shopper's own cart. The decision model (shop_agent.decision, when
configured) routes the rest: intents with an obvious argument-free read get it without a planner round, and
information-only intents use a prompt and schema without the action rules. Then the profile's `shopper` model (small and
fast) answers, or its `advisor` model for comparisons and research. Read rounds leave the answer empty, so the model
writes the reply once, after the reads.
"""

from __future__ import annotations

from typing import Any, TypedDict

from langchain_core.runnables import RunnableConfig
from langgraph.graph import END, START, StateGraph

from shop_agent import llm, usage
from shop_agent.agents.shopping import planner, routing

llm.preload(llm.ModelRole.SHOPPER, llm.ModelRole.ADVISOR)


class State(TypedDict, total=False):
    request: dict[str, Any]
    route: dict[str, Any]
    decision: dict[str, Any]


async def route(state: State, config: RunnableConfig) -> State:
    """Classify the first round of a turn; the web echoes the route back on later rounds."""
    found = await routing.classify(state.get("request", {}), config.get("metadata"))
    return {"route": found} if found else {}


async def plan(state: State) -> State:
    return {"decision": await planner.plan(state.get("request", {}), state.get("route"))}


builder = StateGraph(State)
builder.add_node("route", route)
builder.add_node("plan", plan)
builder.add_edge(START, "route")
builder.add_edge("route", "plan")
builder.add_edge("plan", END)
graph = usage.labelled(builder.compile(), "customer_assistant")
