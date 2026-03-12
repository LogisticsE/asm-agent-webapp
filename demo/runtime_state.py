"""Runtime state storage with Redis primary and in-memory fallback."""

import json
import os
from datetime import datetime, timezone

try:
    import redis
except ImportError:  # pragma: no cover
    redis = None


class RuntimeStateStore:
    def __init__(self) -> None:
        self._memory_sessions: dict[str, dict] = {}
        self._memory_tokens: dict[str, dict] = {}
        self._memory_processed: dict[str, str] = {}
        self._memory_monitor: dict[str, str] = {}
        self._memory_feedback: list[dict] = []

        self._ttl_seconds = int(os.getenv("SESSION_TTL_SECONDS", "28800"))
        self._max_feedback = int(os.getenv("MAX_FEEDBACK_EVENTS", "5000"))
        self._client = None

        redis_conn = os.getenv("REDIS_CONNECTION_STRING", "").strip()
        if redis and redis_conn:
            try:
                self._client = redis.Redis.from_url(f"redis://{redis_conn}")
                self._client.ping()
            except Exception:
                self._client = None

    @property
    def uses_redis(self) -> bool:
        return self._client is not None

    @staticmethod
    def _jload(value: str | None) -> dict | None:
        if not value:
            return None
        try:
            return json.loads(value)
        except Exception:
            return None

    @staticmethod
    def _jdump(value: dict) -> str:
        return json.dumps(value, default=str)

    def get_session(self, token: str) -> dict | None:
        if not token:
            return None
        if self._client:
            payload = self._client.get(f"session:{token}")
            return self._jload(payload.decode("utf-8") if payload else None)
        return self._memory_sessions.get(token)

    def set_session(self, token: str, session: dict) -> None:
        if not token:
            return
        if self._client:
            self._client.setex(f"session:{token}", self._ttl_seconds, self._jdump(session))
            return
        self._memory_sessions[token] = session

    def pop_session(self, token: str) -> dict | None:
        if not token:
            return None
        if self._client:
            key = f"session:{token}"
            payload = self._client.get(key)
            self._client.delete(key)
            return self._jload(payload.decode("utf-8") if payload else None)
        return self._memory_sessions.pop(token, None)

    def get_entra_token(self, token: str) -> dict | None:
        if not token:
            return None
        if self._client:
            payload = self._client.get(f"entra:{token}")
            return self._jload(payload.decode("utf-8") if payload else None)
        return self._memory_tokens.get(token)

    def set_entra_token(self, token: str, token_result: dict) -> None:
        if not token:
            return
        if self._client:
            self._client.setex(f"entra:{token}", self._ttl_seconds, self._jdump(token_result))
            return
        self._memory_tokens[token] = token_result

    def pop_entra_token(self, token: str) -> dict | None:
        if not token:
            return None
        if self._client:
            key = f"entra:{token}"
            payload = self._client.get(key)
            self._client.delete(key)
            return self._jload(payload.decode("utf-8") if payload else None)
        return self._memory_tokens.pop(token, None)

    def get_processed_folder(self, token: str) -> str | None:
        if not token:
            return None
        if self._client:
            payload = self._client.get(f"processed_folder:{token}")
            return payload.decode("utf-8") if payload else None
        return self._memory_processed.get(token)

    def set_processed_folder(self, token: str, folder_id: str) -> None:
        if not token or not folder_id:
            return
        if self._client:
            self._client.setex(f"processed_folder:{token}", self._ttl_seconds, folder_id)
            return
        self._memory_processed[token] = folder_id

    def pop_processed_folder(self, token: str) -> None:
        if not token:
            return
        if self._client:
            self._client.delete(f"processed_folder:{token}")
            return
        self._memory_processed.pop(token, None)

    def get_monitor_folder(self, token: str) -> str | None:
        if not token:
            return None
        if self._client:
            payload = self._client.get(f"monitor_folder:{token}")
            return payload.decode("utf-8") if payload else None
        return self._memory_monitor.get(token)

    def set_monitor_folder(self, token: str, folder_id: str) -> None:
        if not token or not folder_id:
            return
        if self._client:
            self._client.setex(f"monitor_folder:{token}", self._ttl_seconds, folder_id)
            return
        self._memory_monitor[token] = folder_id

    def pop_monitor_folder(self, token: str) -> None:
        if not token:
            return
        if self._client:
            self._client.delete(f"monitor_folder:{token}")
            return
        self._memory_monitor.pop(token, None)

    def add_feedback(self, event: dict) -> None:
        if self._client:
            self._client.lpush("feedback_events", self._jdump(event))
            self._client.ltrim("feedback_events", 0, max(self._max_feedback - 1, 0))
            return
        self._memory_feedback.append(event)
        if len(self._memory_feedback) > self._max_feedback:
            self._memory_feedback = self._memory_feedback[-self._max_feedback :]

    def list_feedback(self) -> list[dict]:
        if self._client:
            rows = self._client.lrange("feedback_events", 0, self._max_feedback - 1)
            parsed = [self._jload(r.decode("utf-8")) for r in reversed(rows)]
            return [p for p in parsed if p]
        return list(self._memory_feedback)


_RUNTIME_STATE: RuntimeStateStore | None = None


def get_runtime_state() -> RuntimeStateStore:
    global _RUNTIME_STATE
    if _RUNTIME_STATE is None:
        _RUNTIME_STATE = RuntimeStateStore()
    return _RUNTIME_STATE


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()
