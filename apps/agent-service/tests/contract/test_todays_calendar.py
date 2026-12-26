"""The calendar of today's shop, which keeps its own copy. Delete this file together with apps/web-ecommerce."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import yaml

from shop_agent.adapters.fake_world import CALENDAR

REPO = Path(__file__).resolve().parents[4]
WEB_CALENDAR = REPO / "apps/web-ecommerce/src/core/server/database/client/seeders/data/events_vn.json"


def test_the_web_seeds_the_same_calendar() -> None:
    ours = yaml.safe_load(CALENDAR.read_text("utf-8"))["events"]
    web = json.loads(WEB_CALENDAR.read_text("utf-8"))
    normalised = [
        {**event, "starts_on": event["starts_on"].isoformat(), "ends_on": event["ends_on"].isoformat()}
        for event in ours
    ]
    assert normalised == web
    assert all(isinstance(e["starts_on"], date) and e["starts_on"] <= e["ends_on"] for e in ours)
    assert len({(e["code"], e["starts_on"]) for e in ours}) == len(ours)
