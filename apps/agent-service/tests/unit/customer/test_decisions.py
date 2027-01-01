import json

import pytest
from pydantic import BaseModel, ValidationError

from shop_agent.agents.shopping.decisions import Decision, FinalDecision


@pytest.mark.parametrize("form", [Decision, FinalDecision])
def test_the_model_gets_no_limit_of_a_list_that_gemini_refuses(form: type[BaseModel]) -> None:
    assert "maxItems" not in json.dumps(form.model_json_schema())


def test_an_answer_over_a_limit_is_refused_all_the_same() -> None:
    read = {"kind": "my_orders"}
    Decision.model_validate({"reads": [read] * 4, "actions": [], "productIds": []})
    with pytest.raises(ValidationError):
        Decision.model_validate({"reads": [read] * 5, "actions": [], "productIds": []})
    with pytest.raises(ValidationError):
        Decision.model_validate({"reads": [], "actions": [], "productIds": list(range(1, 10)), "answer": "Chào bạn"})
