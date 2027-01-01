"""What the shop server does with reflexes: report outcomes, learn at night, list them and switch one on or off.

System only (`auth.py`); the server checks the admin and writes the audit event before it calls. One request, one job:
`{request: {do: "outcomes" | "learn" | "list" | "switch", ...}}` in, `{result}` out.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import Field, TypeAdapter

from shop_agent import llm, usage
from shop_agent.agents.shopping import reflexes
from shop_agent.domain.customer.model import CamelModel
from shop_agent.domain.customer.reflexes import Outcome, Reflex

llm.preload_reflexes()


class Outcomes(CamelModel):
    do: Literal["outcomes"]
    outcomes: dict[str, Outcome] = Field(description="Turn id (`decision.turnId`) to what became of it")


class Learn(CamelModel):
    do: Literal["learn"]


class List(CamelModel):
    do: Literal["list"]


class Switch(CamelModel):
    do: Literal["switch"]
    id: str
    on: bool


Job = TypeAdapter[Outcomes | Learn | List | Switch](
    Annotated[Outcomes | Learn | List | Switch, Field(discriminator="do")]
)


class State(TypedDict, total=False):
    request: dict[str, Any]
    result: dict[str, Any]


def _shown(reflex: Reflex) -> dict[str, Any]:
    return reflex.model_dump(mode="json", by_alias=True, exclude={"embedding"})


async def run(state: State) -> State:
    job = Job.validate_python(state.get("request"))
    store = reflexes.store()
    if store is None:
        raise RuntimeError("reflexes need the agent's database (DATABASE_URL)")
    match job:
        case Outcomes():
            return {"result": {"recorded": await reflexes.report_outcomes(store, job.outcomes)}}
        case Learn():
            return {"result": {"learned": [_shown(r) for r in await reflexes.learn(store, datetime.now(UTC))]}}
        case List():
            # The sentences that belong to a model are no answer to look at.
            return {"result": {"reflexes": [_shown(reflex) for reflex in await store.all() if reflex.template]}}
        case Switch():
            switched = await store.switch(job.id, on=job.on)
            return {"result": {"reflex": _shown(switched) if switched else None}}


builder = StateGraph(State)
builder.add_node("run", run)
builder.add_edge(START, "run")
builder.add_edge("run", END)
graph = usage.labelled(builder.compile(), "customer_reflexes")
