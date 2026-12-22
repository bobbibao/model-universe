"""The `assistant` graph: the shop operations copilot (`agents/merchant/copilot.py`) as the Agent Server runs it."""

from __future__ import annotations

from shop_agent import usage, wiring
from shop_agent.agents.merchant import copilot
from shop_agent.tools.deps import configure

configure(wiring.default_deps)

graph = wiring.traced(usage.labelled(copilot.build(), "assistant"), "assistant")
