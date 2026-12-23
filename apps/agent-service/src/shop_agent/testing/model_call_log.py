"""A `ModelCallLog` that keeps the records in memory. It stands in for the shop server's cost log in tests."""

from __future__ import annotations

from shop_agent.domain.model_calls import ModelCall


class RecordingLog:
    def __init__(self) -> None:
        self.calls: list[ModelCall] = []

    def record(self, call: ModelCall) -> None:
        self.calls.append(call)
