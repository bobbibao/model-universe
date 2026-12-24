"""What a finished customer turn teaches. The shop's worker runs it after the reply, as `system`, and stores the result.

It has no tools and no store: `{request: {messages, known, memory}}` in, `{facts, costVnd}` out. The facts are the
customer's full list; the cost is that of the model.
"""

from __future__ import annotations

from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from shop_agent import llm, usage
from shop_agent.agents.shopping import memory

llm.preload(llm.ModelRole.WORKER)


class State(TypedDict, total=False):
    request: dict[str, Any]
    facts: list[dict[str, Any]]
    costVnd: int


async def learn(state: State) -> State:
    with usage.spending() as spent:
        facts = await memory.learn(memory.MemoryRequest.model_validate(state.get("request")))
    return {"facts": [fact.model_dump(mode="json", by_alias=True) for fact in facts], "costVnd": spent.vnd}


builder = StateGraph(State)
builder.add_node("learn", learn)
builder.add_edge(START, "learn")
builder.add_edge("learn", END)
graph = usage.labelled(builder.compile(), "customer_memory")
