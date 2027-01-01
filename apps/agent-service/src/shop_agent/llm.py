"""The only module that knows about model providers (ADR-0010).

Roles (`ModelRole`) map to `init_chat_model` specs read from `config/llm/<profile>.yaml`, selected with `LLM_PROFILE`
and overridable per role with `LLM_MODEL_<ROLE>=provider:model`. Every profile file is loaded when this module is
imported, so nothing reads a file inside the server's event loop. Every model handed out records its calls
(`shop_agent.usage`) at the profile's prices.

Provider keys come from `Settings` (ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_API_KEY), so one `.env` configures the
server, the CLI and the tests alike. The decision model that routes customer turns is `shop_agent.decision`.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

import yaml
from langchain.agents.middleware import ModelFallbackMiddleware
from langchain.chat_models import init_chat_model
from langchain.embeddings import init_embeddings
from langchain_core.embeddings import Embeddings
from langchain_core.language_models import BaseChatModel
from pydantic import BaseModel, Field, model_validator

from shop_agent import usage
from shop_agent.config import Settings, get_settings
from shop_agent.domain.model_calls import ModelPrice, Tier
from shop_agent.logging import get_logger

logger = get_logger(__name__)

PROFILES_DIR = Path(__file__).resolve().parents[2] / "config" / "llm"
SCRIPTED = "scripted"
EMBEDDING_DIMS = 1024


# provider -> the `Settings` field that holds its key (passed to the client as `api_key`)
PROVIDER_KEY_FIELDS = {"anthropic": "anthropic_api_key", "openai": "openai_api_key", "google_genai": "google_api_key"}


class ModelRole(StrEnum):
    SHOPPER = "shopper"  # the customer assistant: latency and cost first
    ADVISOR = "advisor"  # the customer assistant's advice and comparisons: a larger model
    PLANNER = "planner"  # investigate, growth planning, copilot
    WRITER = "writer"  # customer-facing copy
    JUDGE = "judge"  # brand rubric, eval judge
    WORKER = "worker"  # subagents, learn, summaries


# The tier a role's calls are recorded under (docs of the tiers: shop_agent.domain.model_calls.Tier).
ROLE_TIERS = {
    ModelRole.SHOPPER: Tier.FAST,
    ModelRole.WORKER: Tier.FAST,
    ModelRole.ADVISOR: Tier.LARGE,
    ModelRole.PLANNER: Tier.LARGE,
    ModelRole.WRITER: Tier.LARGE,
    ModelRole.JUDGE: Tier.LARGE,
}


class ModelSpec(BaseModel):
    provider: str
    model: str
    params: dict[str, Any] = Field(default_factory=dict)
    structured_method: Literal["json_schema", "function_calling"] = "json_schema"
    fallbacks: list[str] = Field(default_factory=list, description="provider:model specs tried in order on failure")


class EmbeddingSpec(BaseModel):
    provider: str
    model: str
    dims: int = EMBEDDING_DIMS
    params: dict[str, Any] = Field(default_factory=dict)
    same_question: float = Field(
        default=0.93, gt=0, le=1, description="Cosine similarity from which two customer questions are the same"
    )
    taught_question: float = Field(
        default=0.9,
        gt=0,
        le=1,
        description="The same for a question and a phrase of a taught answer. Measure it for each model: "
        "`python -m evals.suites.shoppers.match`",
    )

    @property
    def ref(self) -> str:
        return f"{self.provider}:{self.model}"


class ListedPrice(BaseModel):
    """A price as the provider's own pricing page prints it. Without that page and the day it was read it counts as
    unverified, and so do the costs computed from it."""

    # (input, output) or (input, output, cached input)
    usd_per_mtok: tuple[float, float] | tuple[float, float, float]
    source: str | None = None
    checked: date | None = None


class PriceChange(ListedPrice):
    """A price the provider has announced: it applies from that UTC day on."""

    model: str
    starts: date


class Profile(BaseModel):
    name: str
    description: str = ""
    roles: dict[ModelRole, ModelSpec]
    embeddings: EmbeddingSpec
    prices: dict[str, ListedPrice] = Field(default_factory=dict)
    price_changes: list[PriceChange] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _customer_roles_default_to_planner(cls, data: Any) -> Any:
        """A profile without a `shopper` or `advisor` role serves customers with its planner."""
        if isinstance(data, dict) and isinstance(data.get("roles"), dict) and ModelRole.PLANNER.value in data["roles"]:
            planner = data["roles"][ModelRole.PLANNER.value]
            defaults = {ModelRole.SHOPPER.value: planner, ModelRole.ADVISOR.value: planner}
            data = {**data, "roles": {**defaults, **data["roles"]}}
        return data

    def price(self, model: str) -> tuple[float, float]:
        """(input, output) USD per million tokens; 0 for models without a price (local models)."""
        price = self.listed_price(model)
        return (price.input, price.output) if price else (0.0, 0.0)

    def listed_price(self, model: str, on: date | None = None) -> ModelPrice | None:
        """The price in force on that UTC day (default: today). Without a cached rate, cached input pays full price."""
        on = on or datetime.now(UTC).date()
        listed = self.prices.get(model)
        for change in sorted(self.price_changes, key=lambda change: change.starts):
            if change.model == model and change.starts <= on:
                listed = change
        if listed is None:
            return None
        rates = listed.usd_per_mtok
        verified = listed.source is not None and listed.checked is not None
        return ModelPrice(rates[0], rates[1], rates[2] if len(rates) == 3 else rates[0], verified)

    def models(self, provider: str) -> set[str]:
        """The provider's chat models that this profile uses, in any role."""
        return {spec.model for spec in self.roles.values() if spec.provider == provider}


def _load_profiles(directory: Path) -> dict[str, Profile]:
    profiles: dict[str, Profile] = {}
    for path in sorted(directory.glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        profiles[path.stem] = Profile(name=path.stem, **data)
    return profiles


PROFILES: dict[str, Profile] = _load_profiles(PROFILES_DIR)


def get_profile(name: str | None = None, settings: Settings | None = None) -> Profile:
    settings = settings or get_settings()
    profile_name = name or settings.llm_profile
    try:
        return PROFILES[profile_name]
    except KeyError as exc:
        known = ", ".join(sorted(PROFILES))
        raise ValueError(f"unknown LLM profile {profile_name!r}; known profiles: {known}") from exc


def parse_model_ref(ref: str) -> tuple[str, str]:
    """Split `provider:model` at the first colon (`ollama:qwen3.5:9b` -> `ollama`, `qwen3.5:9b`)."""
    provider, sep, model = ref.partition(":")
    if not sep or not provider or not model:
        raise ValueError(f"model reference {ref!r} must be provider:model")
    return provider, model


def role_spec(role: ModelRole, profile: Profile, settings: Settings) -> ModelSpec:
    spec = profile.roles[role]
    override: str | None = getattr(settings, f"llm_model_{role.value}")
    if override:
        provider, model = parse_model_ref(override)
        params = spec.params if provider == spec.provider else {}
        spec = ModelSpec(
            provider=provider,
            model=model,
            params=params,
            fallbacks=spec.fallbacks,
            structured_method=spec.structured_method if provider == spec.provider else "json_schema",
        )
    return spec


def _credentials(provider: str, settings: Settings) -> dict[str, Any]:
    """`api_key` for a hosted provider when the settings hold one; otherwise the client reads its own environment."""
    key = getattr(settings, PROVIDER_KEY_FIELDS.get(provider, ""), None)
    return {"api_key": key} if key else {}


def build_chat_model(spec: ModelSpec, settings: Settings) -> BaseChatModel:
    if spec.provider == SCRIPTED:
        from shop_agent.testing.scripted import ScriptedChatModel

        return ScriptedChatModel.from_directories()

    kwargs = {**_credentials(spec.provider, settings), **spec.params}
    if spec.provider == "ollama":
        kwargs.setdefault("base_url", settings.ollama_base_url)
    model = init_chat_model(spec.model, model_provider=spec.provider, **kwargs)
    assert isinstance(model, BaseChatModel)  # noqa: S101 - init_chat_model returns a configurable model only for None
    return model


def _recorded(model: BaseChatModel, profile: Profile, role: ModelRole, name: str) -> BaseChatModel:
    model.callbacks = [
        usage.CallRecorder(role=role.value, tier=ROLE_TIERS[role], model=name, price_of=profile.listed_price)
    ]
    return model


@lru_cache(maxsize=64)
def _cached_chat_model(profile_name: str, role: ModelRole, name: str | None = None) -> BaseChatModel:
    settings = get_settings()
    profile = get_profile(profile_name, settings)
    spec = role_spec(role, profile, settings)
    if name:
        spec = spec.model_copy(update={"model": name})
    return _recorded(build_chat_model(spec, settings), profile, role, spec.model)


def chat_model(role: ModelRole | str, profile: str | None = None) -> BaseChatModel:
    """The chat model for a role in the active (or named) profile."""
    return _cached_chat_model(profile or get_settings().llm_profile, ModelRole(role))


def chosen_model(role: ModelRole, name: str) -> BaseChatModel:
    """The role's model replaced by another one the active profile knows (the owner's choice for a tier). A name it does
    not know keeps the role's own model: a typing mistake in the admin must not stop the assistant.

    The first call for a name builds a client, which reads files: call it off the event loop.
    """
    settings = get_settings()
    profile = get_profile(None, settings)
    spec = role_spec(role, profile, settings)
    if name == spec.model:
        return chat_model(role)
    if name not in profile.models(spec.provider):
        logger.warning("unknown model for this profile", role=role.value, model=name, profile=profile.name)
        return chat_model(role)
    return _cached_chat_model(profile.name, role, name)


def model_name(role: ModelRole | str, profile: str | None = None) -> str:
    settings = get_settings()
    return role_spec(ModelRole(role), get_profile(profile, settings), settings).model


@lru_cache(maxsize=64)
def _cached_fallback_models(profile_name: str, role: ModelRole) -> tuple[BaseChatModel, ...]:
    settings = get_settings()
    profile = get_profile(profile_name, settings)
    spec = role_spec(role, profile, settings)
    models = []
    for ref in spec.fallbacks:
        provider, name = parse_model_ref(ref)
        model = build_chat_model(ModelSpec(provider=provider, model=name), settings)
        models.append(_recorded(model, profile, role, name))
    return tuple(models)


def fallback_middleware(role: ModelRole | str, profile: str | None = None) -> ModelFallbackMiddleware | None:
    """`ModelFallbackMiddleware` over the role's fallbacks, or None when the profile lists none."""
    models = _cached_fallback_models(profile or get_settings().llm_profile, ModelRole(role))
    if not models:
        return None
    return ModelFallbackMiddleware(models[0], *models[1:])


def preload(*roles: ModelRole | str) -> None:
    """Build the active profile's models for these roles (and its embeddings) now.

    Graph modules call this at import: the Agent Server imports them before serving, so no model client is built and
    no file is read (scripted answers, certificates) inside its event loop.
    """
    for role in roles:
        chat_model(role)
        fallback_middleware(role)
    embeddings()


StructuredMethod = Literal["json_schema", "function_calling"]


def structured_output_method(role: ModelRole | str, profile: str | None = None) -> StructuredMethod:
    """Use each profile's supported schema transport; scripted responses use function calling."""
    settings = get_settings()
    spec = role_spec(ModelRole(role), get_profile(profile, settings), settings)
    return "function_calling" if spec.provider == SCRIPTED else spec.structured_method


@lru_cache(maxsize=8)
def _cached_embeddings(profile_name: str) -> Embeddings:
    settings = get_settings()
    spec = get_profile(profile_name, settings).embeddings
    if spec.provider == SCRIPTED:
        from shop_agent.testing.embeddings import HashingEmbedding

        return HashingEmbedding(size=spec.dims)
    kwargs = {**_credentials(spec.provider, settings), **spec.params}
    if spec.provider == "ollama":
        kwargs["base_url"] = settings.ollama_base_url
    return init_embeddings(spec.model, provider=spec.provider, **kwargs)


def embeddings(profile: str | None = None) -> Embeddings:
    settings = get_settings()
    return _cached_embeddings(settings.llm_embedding_profile or profile or settings.llm_profile)


def embedding_spec(profile: str | None = None) -> EmbeddingSpec:
    return get_profile(get_settings().llm_embedding_profile or profile).embeddings


def _reflex_profile() -> str:
    settings = get_settings()
    return settings.reflex_embedding_profile or settings.llm_embedding_profile or settings.llm_profile


def reflex_embeddings() -> Embeddings:
    """Embeds customer questions for learned answers (`REFLEX_EMBEDDING_PROFILE`, else the knowledge base's model)."""
    return _cached_embeddings(_reflex_profile())


def reflex_embedding_spec() -> EmbeddingSpec:
    return get_profile(_reflex_profile()).embeddings


def preload_reflexes() -> None:
    """Like `preload`, for the graphs that look for learned answers."""
    reflex_embeddings()


def reset_caches() -> None:
    """Forget built models (tests that change settings)."""
    _cached_chat_model.cache_clear()
    _cached_fallback_models.cache_clear()
    _cached_embeddings.cache_clear()
