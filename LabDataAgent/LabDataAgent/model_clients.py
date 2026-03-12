import json
import logging
import math
import os
import threading
import time
from dataclasses import dataclass
from collections import deque
from types import SimpleNamespace
from typing import Any

from dotenv import load_dotenv
from openai import AzureOpenAI
from .usage_tracker import get_usage_tracker

try:
    from anthropic import AnthropicFoundry
except ImportError:
    AnthropicFoundry = None


load_dotenv("../azure.env")

logger = logging.getLogger(__name__)
usage_tracker = get_usage_tracker()


@dataclass(frozen=True)
class ModelConfig:
    slot: str
    provider: str
    name: str
    endpoint: str
    api_key: str
    api_version: str | None = None
    max_requests_per_minute: int = 0
    max_tokens_per_minute: int = 0
    supports_temperature: bool = True


@dataclass
class NormalizedResponse:
    text: str
    tool_calls: list
    raw: Any


def _getenv_any(*names: str, default: str | None = None) -> str | None:
    for name in names:
        value = os.getenv(name)
        if value:
            return value
    return default


def _getenv_int(*names: str, default: int = 0) -> int:
    value = _getenv_any(*names)
    if value is None or value == "":
        return default
    try:
        return int(value)
    except ValueError:
        return default


def _normalize_provider(value: str | None, fallback: str) -> str:
    if not value:
        return fallback
    return value.strip().lower().replace("-", "_")


def _normalize_anthropic_base_url(endpoint: str | None) -> str:
    if not endpoint:
        return ""

    normalized = endpoint.strip().rstrip("/")
    if normalized.endswith("/v1/messages"):
        normalized = normalized[: -len("/v1/messages")]
    if not normalized.endswith("/anthropic"):
        normalized = f"{normalized}/anthropic"
    return f"{normalized}/"


def _build_model_a_config() -> ModelConfig:
    provider = _normalize_provider(
        _getenv_any("MODEL_A_PROVIDER", "PRIMARY_MODEL_PROVIDER"),
        fallback="anthropic_foundry",
    )
    endpoint = _getenv_any("MODEL_A_ENDPOINT", "PRIMARY_MODEL_ENDPOINT", "AZURE_OPENAI_ENDPOINT_4", default="")
    if provider == "anthropic_foundry":
        endpoint = _normalize_anthropic_base_url(endpoint)

    return ModelConfig(
        slot="model_a",
        provider=provider,
        name=_getenv_any("MODEL_A_NAME", "PRIMARY_MODEL_NAME", "AZURE_OPENAI_MODEL_4", default="claude-opus-4-6") or "claude-opus-4-6",
        endpoint=endpoint,
        api_key=_getenv_any("MODEL_A_API_KEY", "PRIMARY_MODEL_API_KEY", "AZURE_OPENAI_API_KEY_4", default="") or "",
        api_version=_getenv_any(
            "MODEL_A_API_VERSION",
            "PRIMARY_MODEL_API_VERSION",
            "AZURE_OPENAI_API_VERSION_4",
            default="2023-06-01",
        ),
        max_requests_per_minute=_getenv_int("MODEL_A_MAX_RPM", "PRIMARY_MODEL_MAX_RPM", default=0),
        max_tokens_per_minute=_getenv_int("MODEL_A_MAX_TPM", "PRIMARY_MODEL_MAX_TPM", default=0),
        supports_temperature=_getenv_any("MODEL_A_SUPPORTS_TEMPERATURE", default="true").lower() != "false",
    )


def _build_model_b_config() -> ModelConfig:
    provider = _normalize_provider(
        _getenv_any("MODEL_B_PROVIDER", "SECONDARY_MODEL_PROVIDER"),
        fallback="azure_openai",
    )
    endpoint = _getenv_any("MODEL_B_ENDPOINT", "SECONDARY_MODEL_ENDPOINT", "AZURE_OPENAI_ENDPOINT_5", default="") or ""

    return ModelConfig(
        slot="model_b",
        provider=provider,
        name=_getenv_any("MODEL_B_NAME", "SECONDARY_MODEL_NAME", "AZURE_OPENAI_MODEL_5", default="gpt-5-chat") or "gpt-5-chat",
        endpoint=endpoint,
        api_key=_getenv_any("MODEL_B_API_KEY", "SECONDARY_MODEL_API_KEY", "AZURE_OPENAI_API_KEY_5", default="") or "",
        api_version=_getenv_any(
            "MODEL_B_API_VERSION",
            "SECONDARY_MODEL_API_VERSION",
            "AZURE_OPENAI_API_VERSION_5",
            default="2024-12-01-preview",
        ),
        max_requests_per_minute=_getenv_int("MODEL_B_MAX_RPM", "SECONDARY_MODEL_MAX_RPM", default=0),
        max_tokens_per_minute=_getenv_int("MODEL_B_MAX_TPM", "SECONDARY_MODEL_MAX_TPM", default=0),
        supports_temperature=_getenv_any("MODEL_B_SUPPORTS_TEMPERATURE", default="true").lower() != "false",
    )


def _build_model_slot_config(slot_letter: str) -> ModelConfig | None:
    """Build a ModelConfig for an arbitrary slot letter (e.g. 'C', 'D').
    Returns None if no MODEL_{letter}_NAME is set in the environment."""
    prefix = f"MODEL_{slot_letter}"
    name = os.getenv(f"{prefix}_NAME")
    if not name:
        return None
    provider = _normalize_provider(os.getenv(f"{prefix}_PROVIDER"), fallback="azure_openai")
    endpoint = os.getenv(f"{prefix}_ENDPOINT", "") or ""
    if provider == "anthropic_foundry":
        endpoint = _normalize_anthropic_base_url(endpoint)
    return ModelConfig(
        slot=f"model_{slot_letter.lower()}",
        provider=provider,
        name=name,
        endpoint=endpoint,
        api_key=os.getenv(f"{prefix}_API_KEY", "") or "",
        api_version=os.getenv(f"{prefix}_API_VERSION"),
        max_requests_per_minute=_getenv_int(f"{prefix}_MAX_RPM", default=0),
        max_tokens_per_minute=_getenv_int(f"{prefix}_MAX_TPM", default=0),
        supports_temperature=(os.getenv(f"{prefix}_SUPPORTS_TEMPERATURE", "true").lower() != "false"),
    )


def _discover_all_model_configs() -> dict[str, ModelConfig]:
    """Discover all MODEL_X configs from environment variables.
    A/B use their dedicated builders; C-Z are discovered dynamically."""
    configs: dict[str, ModelConfig] = {}
    configs[MODEL_A_CONFIG.name] = MODEL_A_CONFIG
    configs[MODEL_B_CONFIG.name] = MODEL_B_CONFIG
    for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
        cfg = _build_model_slot_config(letter)
        if cfg:
            configs[cfg.name] = cfg
    return configs


class SlidingWindowRateLimiter:
    def __init__(self, requests_per_minute: int = 0, tokens_per_minute: int = 0):
        self.requests_per_minute = requests_per_minute
        self.tokens_per_minute = tokens_per_minute
        self._request_times: deque[float] = deque()
        self._token_events: deque[tuple[float, int]] = deque()
        self._lock = threading.Lock()

    def _prune(self, now: float) -> None:
        cutoff = now - 60.0
        while self._request_times and self._request_times[0] <= cutoff:
            self._request_times.popleft()
        while self._token_events and self._token_events[0][0] <= cutoff:
            self._token_events.popleft()

    def snapshot(self) -> dict[str, int]:
        with self._lock:
            now = time.monotonic()
            self._prune(now)
            used_tokens = sum(tokens for _, tokens in self._token_events)
            return {
                "requests_last_minute": len(self._request_times),
                "tokens_last_minute": used_tokens,
            }

    def acquire(self, estimated_tokens: int, model_name: str) -> None:
        estimated_tokens = max(1, estimated_tokens)

        while True:
            sleep_for = 0.0
            with self._lock:
                now = time.monotonic()
                self._prune(now)

                if self.requests_per_minute and len(self._request_times) >= self.requests_per_minute:
                    sleep_for = max(sleep_for, 60.0 - (now - self._request_times[0]) + 0.01)

                if self.tokens_per_minute:
                    used_tokens = sum(tokens for _, tokens in self._token_events)
                    if used_tokens + estimated_tokens > self.tokens_per_minute:
                        sleep_for = max(sleep_for, 60.0 - (now - self._token_events[0][0]) + 0.01)

                if sleep_for <= 0:
                    self._request_times.append(now)
                    if self.tokens_per_minute:
                        self._token_events.append((now, estimated_tokens))
                    return

            logger.info(
                "Rate limiting %s for %.2f seconds to stay within %s RPM / %s TPM",
                model_name,
                sleep_for,
                self.requests_per_minute or "unlimited",
                self.tokens_per_minute or "unlimited",
            )
            time.sleep(sleep_for)


MODEL_A_CONFIG = _build_model_a_config()
MODEL_B_CONFIG = _build_model_b_config()
MODEL_A_NAME = MODEL_A_CONFIG.name
MODEL_B_NAME = MODEL_B_CONFIG.name

# Backwards-compatible aliases used throughout the repo.
AZURE_MODEL_4 = MODEL_A_NAME
AZURE_MODEL_5 = MODEL_B_NAME

# Discover all configured models (A, B, C, …)
ALL_MODEL_CONFIGS = _discover_all_model_configs()

_RATE_LIMITERS: dict[str, SlidingWindowRateLimiter] = {}
for _cfg in ALL_MODEL_CONFIGS.values():
    if _cfg.slot not in _RATE_LIMITERS:
        _RATE_LIMITERS[_cfg.slot] = SlidingWindowRateLimiter(
            requests_per_minute=_cfg.max_requests_per_minute,
            tokens_per_minute=_cfg.max_tokens_per_minute,
        )


def get_model_config(model: str | None) -> ModelConfig:
    if model and model in ALL_MODEL_CONFIGS:
        return ALL_MODEL_CONFIGS[model]
    return MODEL_A_CONFIG


def get_available_models() -> list[dict[str, str]]:
    """Return list of available models for the frontend dropdown."""
    return [
        {"value": cfg.name, "label": cfg.name, "slot": cfg.slot}
        for cfg in ALL_MODEL_CONFIGS.values()
    ]


def get_client(model: str | None):
    config = get_model_config(model)

    if config.provider == "anthropic_foundry":
        if AnthropicFoundry is None:
            raise ImportError(
                "anthropic is required for Claude Foundry support. Install it with 'pip install anthropic'."
            )
        return AnthropicFoundry(
            api_key=config.api_key,
            base_url=config.endpoint,
        )

    return AzureOpenAI(
        azure_endpoint=config.endpoint.split("/openai")[0] if "/openai" in config.endpoint else config.endpoint,
        api_key=config.api_key,
        api_version=config.api_version,
    )


def _estimate_tokens_for_request(messages: list[dict], tools: list[dict] | None, max_tokens: int) -> int:
    payload = {"messages": messages, "tools": tools or []}
    serialized = json.dumps(payload, default=str, ensure_ascii=False)
    estimated_input_tokens = math.ceil(len(serialized) / 3)
    return estimated_input_tokens + max(0, max_tokens or 0)


def _apply_rate_limit(config: ModelConfig, messages: list[dict], tools: list[dict] | None, max_tokens: int) -> None:
    limiter = _RATE_LIMITERS.get(config.slot)
    if not limiter:
        return

    if not config.max_requests_per_minute and not config.max_tokens_per_minute:
        return

    estimated_tokens = _estimate_tokens_for_request(messages, tools, max_tokens)
    usage_before = limiter.snapshot()
    logger.info(
        "Model request estimate for %s: ~%s tokens, current window=%s requests / %s tokens, limits=%s RPM / %s TPM",
        config.name,
        estimated_tokens,
        usage_before["requests_last_minute"],
        usage_before["tokens_last_minute"],
        config.max_requests_per_minute or "unlimited",
        config.max_tokens_per_minute or "unlimited",
    )
    limiter.acquire(estimated_tokens=estimated_tokens, model_name=config.name)
    usage_after = limiter.snapshot()
    logger.info(
        "Model window after reserving %s: %s requests / %s tokens in last 60s",
        config.name,
        usage_after["requests_last_minute"],
        usage_after["tokens_last_minute"],
    )


def _tool_call_to_parts(tool_call) -> tuple[str, str, str]:
    tool_id = getattr(tool_call, "id", None) or tool_call.get("id")
    function = getattr(tool_call, "function", None) or tool_call.get("function", {})
    name = getattr(function, "name", None) or function.get("name")
    arguments = getattr(function, "arguments", None) or function.get("arguments", "{}")
    return tool_id, name, arguments


def _message_to_text_content(content: Any) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict):
                if item.get("type") == "text":
                    parts.append(item.get("text", ""))
            else:
                item_type = getattr(item, "type", None)
                if item_type == "text":
                    parts.append(getattr(item, "text", ""))
        return "\n".join(part for part in parts if part)
    return str(content)


def _internal_messages_to_anthropic(messages: list[dict]) -> tuple[str | None, list[dict]]:
    system_parts: list[str] = []
    anthropic_messages: list[dict] = []
    index = 0

    while index < len(messages):
        message = messages[index]
        role = message.get("role")

        if role == "system":
            text = _message_to_text_content(message.get("content"))
            if text:
                system_parts.append(text)
            index += 1
            continue

        if role == "assistant" and message.get("tool_calls"):
            content_blocks = []
            assistant_text = _message_to_text_content(message.get("content"))
            if assistant_text:
                content_blocks.append({"type": "text", "text": assistant_text})

            for tool_call in message["tool_calls"]:
                tool_id, name, arguments = _tool_call_to_parts(tool_call)
                parsed_arguments = arguments
                if isinstance(arguments, str):
                    try:
                        parsed_arguments = json.loads(arguments)
                    except json.JSONDecodeError:
                        parsed_arguments = {"raw_arguments": arguments}

                content_blocks.append(
                    {
                        "type": "tool_use",
                        "id": tool_id,
                        "name": name,
                        "input": parsed_arguments,
                    }
                )

            anthropic_messages.append({"role": "assistant", "content": content_blocks})
            index += 1
            continue

        if role == "tool":
            tool_results = []
            while index < len(messages) and messages[index].get("role") == "tool":
                tool_message = messages[index]
                tool_results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": tool_message.get("tool_call_id"),
                        "content": tool_message.get("content", ""),
                    }
                )
                index += 1

            anthropic_messages.append({"role": "user", "content": tool_results})
            continue

        content = message.get("content")
        if isinstance(content, list):
            anthropic_messages.append({"role": role, "content": content})
        else:
            anthropic_messages.append({"role": role, "content": content or ""})
        index += 1

    system_text = "\n\n".join(part for part in system_parts if part) or None
    return system_text, anthropic_messages


def convert_openai_tools_to_anthropic(tools: list[dict]) -> list[dict]:
    converted = []
    for tool in tools:
        function = tool.get("function", {})
        converted.append(
            {
                "name": function.get("name"),
                "description": function.get("description", ""),
                "input_schema": function.get("parameters", {"type": "object", "properties": {}}),
            }
        )
    return converted


def _normalize_anthropic_response(response) -> NormalizedResponse:
    text_parts = []
    tool_calls = []

    for block in response.content:
        block_type = getattr(block, "type", None)
        if block_type == "text":
            text_parts.append(getattr(block, "text", ""))
        elif block_type == "tool_use":
            tool_calls.append(
                SimpleNamespace(
                    id=getattr(block, "id", None),
                    function=SimpleNamespace(
                        name=getattr(block, "name", None),
                        arguments=json.dumps(getattr(block, "input", {})),
                    ),
                )
            )

    return NormalizedResponse(
        text="\n".join(part for part in text_parts if part).strip(),
        tool_calls=tool_calls,
        raw=response,
    )


def _normalize_openai_response(response) -> NormalizedResponse:
    message = response.choices[0].message
    return NormalizedResponse(
        text=message.content or "",
        tool_calls=list(message.tool_calls or []),
        raw=response,
    )


def _extract_openai_usage(response) -> tuple[int, int] | None:
    usage = getattr(response, "usage", None)
    if not usage:
        return None

    prompt_tokens = getattr(usage, "prompt_tokens", None)
    completion_tokens = getattr(usage, "completion_tokens", None)
    if prompt_tokens is None and isinstance(usage, dict):
        prompt_tokens = usage.get("prompt_tokens")
        completion_tokens = usage.get("completion_tokens")

    if prompt_tokens is None:
        return None
    return int(prompt_tokens or 0), int(completion_tokens or 0)


def _extract_anthropic_usage(response) -> tuple[int, int] | None:
    usage = getattr(response, "usage", None)
    if not usage:
        return None

    def read(name: str) -> int:
        value = getattr(usage, name, None)
        if value is None and isinstance(usage, dict):
            value = usage.get(name)
        return int(value or 0)

    input_tokens = read("input_tokens") + read("cache_creation_input_tokens") + read("cache_read_input_tokens")
    output_tokens = read("output_tokens")
    if input_tokens == 0 and output_tokens == 0:
        return None
    return input_tokens, output_tokens


def _log_usage(model_name: str, input_tokens: int, output_tokens: int, estimated: bool) -> None:
    call_cost = usage_tracker.add_usage_token(
        model_name=model_name,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        estimated=estimated,
    )
    snapshot = usage_tracker.snapshot()
    logger.info(
        "Usage %s for %s: input=%s, output=%s, total=%s, cost=$%.6f, cumulative_tokens=%s, cumulative_cost=$%.6f",
        "estimate" if estimated else "actual",
        model_name,
        input_tokens,
        output_tokens,
        input_tokens + output_tokens,
        call_cost,
        snapshot.total_tokens,
        snapshot.total_cost,
    )


def create_completion(
    *,
    model: str | None,
    messages: list[dict],
    tools: list[dict] | None = None,
    temperature: float | None = 0,
    max_tokens: int = 4096,
    parallel_tool_calls: bool = False,
) -> NormalizedResponse:
    config = get_model_config(model)
    client = get_client(model)

    if config.provider == "anthropic_foundry":
        system_text, anthropic_messages = _internal_messages_to_anthropic(messages)
        _apply_rate_limit(config, anthropic_messages, tools, max_tokens)
        request = {
            "model": config.name,
            "messages": anthropic_messages,
            "max_tokens": max_tokens,
        }
        if system_text:
            request["system"] = system_text
        if tools:
            request["tools"] = convert_openai_tools_to_anthropic(tools)
        if temperature is not None:
            request["temperature"] = temperature

        response = client.messages.create(**request)
        usage = _extract_anthropic_usage(response)
        if usage is None:
            _log_usage(
                config.name,
                usage_tracker.estimate_tokens(request, config.name),
                usage_tracker.estimate_tokens(getattr(response, "content", []), config.name),
                estimated=True,
            )
        else:
            _log_usage(config.name, usage[0], usage[1], estimated=False)
        return _normalize_anthropic_response(response)

    _apply_rate_limit(config, messages, tools, max_tokens)
    request = {
        "model": config.name,
        "messages": messages,
    }
    if tools:
        request["tools"] = tools
        request["parallel_tool_calls"] = parallel_tool_calls
    if temperature is not None and config.supports_temperature:
        request["temperature"] = temperature
    if max_tokens is not None:
        request["max_completion_tokens"] = max_tokens

    response = client.chat.completions.create(**request)
    usage = _extract_openai_usage(response)
    if usage is None:
        response_text = getattr(response.choices[0].message, "content", "")
        _log_usage(
            config.name,
            usage_tracker.estimate_tokens(request, config.name),
            usage_tracker.estimate_tokens(response_text, config.name),
            estimated=True,
        )
    else:
        _log_usage(config.name, usage[0], usage[1], estimated=False)
    return _normalize_openai_response(response)


def generate_text(
    *,
    model: str | None,
    system_prompt: str | None = None,
    user_content: str,
    temperature: float | None = 0,
    max_tokens: int = 2048,
) -> str:
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": user_content})
    response = create_completion(
        model=model,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    return response.text