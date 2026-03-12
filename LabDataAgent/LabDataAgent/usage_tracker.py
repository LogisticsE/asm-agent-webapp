import json
import threading
from dataclasses import dataclass, field
from typing import Any

try:
    import tiktoken
except ImportError:
    tiktoken = None


@dataclass
class ModelUsage:
    calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    estimated_calls: int = 0
    total_cost: float = 0.0


@dataclass
class UsageSnapshot:
    total_calls: int
    total_input_tokens: int
    total_output_tokens: int
    total_tokens: int
    total_cost: float
    by_model: dict[str, ModelUsage] = field(default_factory=dict)


class ModelUsageTracker:
    _instance = None
    _lock = threading.Lock()

    _model_prices = {
        "gpt-4.1": {"input": 1.71 / 1_000_000, "output": 6.84 / 1_000_000},
        "gpt-5": {"input": 1.07 / 1_000_000, "output": 8.56 / 1_000_000},
        "gpt-5-chat": {"input": 1.07 / 1_000_000, "output": 8.56 / 1_000_000},
        "gpt-5.3-chat": {"input": 1.07 / 1_000_000, "output": 8.56 / 1_000_000},
        "claude-opus-4-6": {"input": 15.00 / 1_000_000, "output": 75.00 / 1_000_000},
    }

    def __new__(cls):
        with cls._lock:
            if cls._instance is None:
                cls._instance = super().__new__(cls)
                cls._instance._usage_by_model = {}
                cls._instance._state_lock = threading.Lock()
        return cls._instance

    def _get_model_usage(self, model_name: str) -> ModelUsage:
        usage = self._usage_by_model.get(model_name)
        if usage is None:
            usage = ModelUsage()
            self._usage_by_model[model_name] = usage
        return usage

    def add_usage_token(
        self,
        model_name: str,
        input_tokens: int,
        output_tokens: int = 0,
        estimated: bool = False,
    ) -> float:
        with self._state_lock:
            usage = self._get_model_usage(model_name)
            usage.calls += 1
            usage.input_tokens += input_tokens
            usage.output_tokens += output_tokens
            usage.total_tokens += input_tokens + output_tokens
            if estimated:
                usage.estimated_calls += 1
            cost = self._calculate_cost(model_name, input_tokens, output_tokens)
            usage.total_cost += cost
            return cost

    def add_usage_text(
        self,
        model_name: str,
        input_payload: Any,
        output_text: str = "",
        estimated: bool = True,
    ) -> float:
        input_tokens = self.estimate_tokens(input_payload, model_name)
        output_tokens = self.estimate_tokens(output_text, model_name)
        return self.add_usage_token(
            model_name=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            estimated=estimated,
        )

    def estimate_tokens(self, payload: Any, model_name: str) -> int:
        if payload is None:
            return 0
        if not isinstance(payload, str):
            payload = json.dumps(payload, default=str, ensure_ascii=False)

        if tiktoken is not None:
            try:
                encoding = tiktoken.encoding_for_model(model_name)
            except KeyError:
                encoding = tiktoken.get_encoding("cl100k_base")
            return len(encoding.encode(payload))

        return max(1, len(payload) // 4)

    def snapshot(self) -> UsageSnapshot:
        with self._state_lock:
            by_model = {
                name: ModelUsage(
                    calls=value.calls,
                    input_tokens=value.input_tokens,
                    output_tokens=value.output_tokens,
                    total_tokens=value.total_tokens,
                    estimated_calls=value.estimated_calls,
                    total_cost=value.total_cost,
                )
                for name, value in self._usage_by_model.items()
            }
            return UsageSnapshot(
                total_calls=sum(item.calls for item in by_model.values()),
                total_input_tokens=sum(item.input_tokens for item in by_model.values()),
                total_output_tokens=sum(item.output_tokens for item in by_model.values()),
                total_tokens=sum(item.total_tokens for item in by_model.values()),
                total_cost=sum(item.total_cost for item in by_model.values()),
                by_model=by_model,
            )

    def reset(self) -> None:
        with self._state_lock:
            self._usage_by_model = {}

    def _calculate_cost(self, model_name: str, input_tokens: int, output_tokens: int) -> float:
        prices = self._model_prices.get(model_name)
        if not prices:
            return 0.0
        return input_tokens * prices["input"] + output_tokens * prices["output"]


def get_usage_tracker() -> ModelUsageTracker:
    return ModelUsageTracker()