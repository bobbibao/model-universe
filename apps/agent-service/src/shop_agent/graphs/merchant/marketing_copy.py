"""Read-only marketing copy for an admin draft (`agents/merchant/copywriter.py`): no tools, publishing or budget."""

from __future__ import annotations

from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from shop_agent import llm, usage
from shop_agent.agents.merchant import copywriter

llm.preload(llm.ModelRole.WRITER)


class State(TypedDict, total=False):
    request: dict[str, Any]
    copy: dict[str, Any]


async def write_copy(state: State) -> State:
    return {"copy": await copywriter.write_copy(state.get("request"))}


builder = StateGraph(State)
builder.add_node("write_copy", write_copy)
builder.add_edge(START, "write_copy")
builder.add_edge("write_copy", END)
graph = usage.labelled(builder.compile(), "marketing_copy")
