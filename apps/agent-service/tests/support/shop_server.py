"""The part of the new shop server that customer memory needs, until it exists: it owns the switches and the facts,
sends both with a turn, and stores what the `customer_memory` graph returns. Customers view and delete them there."""

from __future__ import annotations

from typing import Any

from shop_agent.graphs.shopping.customer_assistant import graph as assistant
from shop_agent.graphs.shopping.customer_memory import graph as learner


class FakeShopServer:
    def __init__(self, memory: dict[str, Any], shop_data: dict[int, dict[str, Any]]) -> None:
        self.memory = memory
        self.shop_data = shop_data  # customer id -> live reads (orders, wishlist, ...)
        self.facts: dict[int, list[dict[str, Any]]] = {}

    async def chat(self, customer_id: int | None, message: str) -> dict[str, Any]:
        request: dict[str, Any] = {
            "message": message,
            "readsAllowed": True,
            "loggedIn": customer_id is not None,
            "settings": {"memory": self.memory},
        }
        if customer_id is not None:
            request["profile"] = {**self.shop_data[customer_id], "preferences": self.facts.get(customer_id, [])}
        result = await assistant.ainvoke({"request": request})
        decision: dict[str, Any] = result["decision"]
        return decision

    async def after_reply(self, customer_id: int, messages: list[dict[str, str]]) -> None:
        """The worker's job: learn from the turn, then store the customer's full list."""
        request = {"messages": messages, "known": self.facts.get(customer_id, []), "memory": self.memory}
        self.facts[customer_id] = (await learner.ainvoke({"request": request}))["facts"]

    def view(self, customer_id: int) -> list[str]:
        return [fact["text"] for fact in self.facts.get(customer_id, [])]

    def delete(self, customer_id: int) -> None:
        self.facts.pop(customer_id, None)
