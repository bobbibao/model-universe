# Agent configuration files

- `llm/<profile>.yaml`: model profiles for `shop_agent.llm` (roles planner, writer, judge, worker). Select one with
  `LLM_PROFILE`; see `docs/RUNBOOK.md` section 12. Tests use `scripted` (no model calls). `LLM_EMBEDDING_PROFILE` can keep the
  existing knowledge embedding while changing chat profiles.
