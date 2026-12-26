"""Customer planner. Store reads are performed by the web, with customer-scoped permissions.

This graph has no shop-operations tools, Store access, external browsing or write credentials. Its only database access
is the agent's own table of learned answers and the log of anonymous questions they are learned from.
The web drives a bounded observe/plan loop and the browser displays editable action proposals.

Cost and latency: a message goes to the cheapest tier that can answer it, and each decision says which one did (`tier`).
Code answers greetings, an order's status and the shopper's own cart. A learned answer (`agents/shopping/reflexes.py`,
off until the owner turns it on) serves the questions the models keep answering the same way. The decision model
(shop_agent.decision, when configured) routes the rest: intents with an obvious argument-free read get it without a
planner round, and information-only intents use a prompt and schema without the action rules. Then the profile's
`shopper` model (small and fast) answers, or its `advisor` model for comparisons and research. Read rounds leave the
answer empty, so the model writes the reply once, after the reads.
"""

from __future__ import annotations

from typing import Any, TypedDict

from langchain_core.runnables import RunnableConfig
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph

from shop_agent import llm, usage
from shop_agent.agents.shopping import code_answers, planner, reflexes, routing
from shop_agent.domain.customer.settings import Step

llm.preload(llm.ModelRole.SHOPPER, llm.ModelRole.ADVISOR)
llm.preload_reflexes()


class State(TypedDict, total=False):
    request: dict[str, Any]
    route: dict[str, Any]
    decision: dict[str, Any]
    costVnd: int  # of the models each node called; the server adds them up for the owner's daily budget


async def route(state: State, config: RunnableConfig) -> State:
    """Classify the first round of a turn; the web echoes the route back on later rounds."""
    request = state.get("request", {})
    if request.get("route") or not routing.first_round(request) or code_answers.answer(request) is not None:
        return {}
    settings = planner.settings_of(request)
    learned = await reflexes.find(request, settings)
    if "reflex" in learned:
        return {"route": learned}  # no model needed
    if not settings.runs(Step.DECISION_MODEL):
        return {"route": learned} if learned else {}
    with usage.spending() as spent:
        classified = await routing.classify(request, config.get("metadata"))
    found = {**(classified or {}), **learned}
    return {**({"route": found} if found else {}), "costVnd": spent.vnd}


async def plan(state: State) -> State:
    request = state.get("request", {})
    write = get_stream_writer() if request.get("stream") is True else None
    with usage.spending() as spent:
        decision = await planner.plan(request, state.get("route"), write)
    return {"decision": decision, "costVnd": spent.vnd}


builder = StateGraph(State)
builder.add_node("route", route)
builder.add_node("plan", plan)
builder.add_edge(START, "route")
builder.add_edge("route", "plan")
builder.add_edge("plan", END)
graph = usage.labelled(builder.compile(), "customer_assistant")
