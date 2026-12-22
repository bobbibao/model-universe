"""Customer planner. Store reads are performed by the web, with customer-scoped permissions.

This graph has no shop-operations tools, Store access, external browsing or write credentials.
The web drives a bounded observe/plan loop and the browser displays editable action proposals.

Cost and latency: the first round of a turn is routed by the decision model (shop_agent.decision, when configured). A
greeting is answered without a model call, intents with an obvious argument-free read get it without a planner round,
and information-only intents use a prompt and schema without the action rules. Read rounds leave the answer empty, so
the model writes the reply once, after the reads. The planner is the profile's `shopper` model (small and fast). Token
usage is returned with each decision for the web's metrics.
"""

from __future__ import annotations

from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from shop_agent import llm
from shop_agent.agents.shopping import planner, routing

llm.preload(llm.ModelRole.SHOPPER)


class State(TypedDict, total=False):
    request: dict[str, Any]
    route: dict[str, Any]
    decision: dict[str, Any]


async def route(state: State) -> State:
    """Classify the first round of a turn; the web echoes the route back on later rounds."""
    found = await routing.classify(state.get("request", {}))
    return {"route": found} if found else {}


async def plan(state: State) -> State:
    return {"decision": await planner.plan(state.get("request", {}), state.get("route"))}


builder = StateGraph(State)
builder.add_node("route", route)
builder.add_node("plan", plan)
builder.add_edge(START, "route")
builder.add_edge("route", "plan")
builder.add_edge("plan", END)
graph = builder.compile()
