"""
Shared-mailbox polling worker and automatic draft generation.

Runs as a background daemon thread.  Polls the shared mailbox inbox via
Microsoft Graph, imports new messages, and automatically enqueues them
for draft generation with Model B.
"""

import logging
import queue
import threading
import time
import traceback
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Poller state
# ---------------------------------------------------------------------------

_poller_thread: threading.Thread | None = None
_stop_event = threading.Event()

# Callback set by web_app to receive new-email and draft-ready events.
_on_mailbox_event = None

# Reference to the Flask app's _jobs dict and session store, set during init.
_get_access_token = None

POLL_INTERVAL_SECONDS = 15

# Configurable model for auto-draft generation (defaults to AZURE_MODEL_5 at runtime)
_auto_draft_model: str | None = None


def init_poller(
    get_access_token,
    on_mailbox_event=None,
    poll_interval: int = 15,
):
    """
    Configure the poller.  Call once at startup after auth is ready.

    Args:
        get_access_token: Callable that returns a valid Graph access token string,
                          or None if the user is not authenticated.
        on_mailbox_event: Optional callback(event_dict) for new-email / draft events.
        poll_interval: Seconds between polls.
    """
    global _get_access_token, _on_mailbox_event, POLL_INTERVAL_SECONDS
    _get_access_token = get_access_token
    _on_mailbox_event = on_mailbox_event
    POLL_INTERVAL_SECONDS = poll_interval


def start_poller() -> None:
    """Start the background polling thread (idempotent)."""
    global _poller_thread
    if _poller_thread and _poller_thread.is_alive():
        return
    _stop_event.clear()
    _poller_thread = threading.Thread(target=_poll_loop, daemon=True, name="mailbox-poller")
    _poller_thread.start()
    logger.info("Mailbox poller started (interval=%ds)", POLL_INTERVAL_SECONDS)


def stop_poller() -> None:
    """Signal the poller to stop."""
    _stop_event.set()
    logger.info("Mailbox poller stop requested")


def get_auto_draft_model() -> str:
    """Return the current auto-draft model name."""
    if _auto_draft_model:
        return _auto_draft_model
    from agent_core import AZURE_MODEL_5
    return AZURE_MODEL_5


def set_auto_draft_model(model: str) -> None:
    """Set the model used for automatic draft generation."""
    global _auto_draft_model
    _auto_draft_model = model
    logger.info("Auto-draft model changed to: %s", model)


def _emit(event: dict) -> None:
    if _on_mailbox_event:
        try:
            _on_mailbox_event(event)
        except Exception:
            logger.exception("Error in mailbox event callback")


# ---------------------------------------------------------------------------
# Main poll loop
# ---------------------------------------------------------------------------

def _poll_loop() -> None:
    from graph_mailbox import list_inbox_messages, get_message, normalize_message, \
        validate_mailbox_access, MONITOR_FOLDER_NAME
    from message_state import is_seen, mark_imported, update_draft_status

    monitor_folder_id: str | None = None
    _folder_resolved = MONITOR_FOLDER_NAME.lower() == "inbox"  # Inbox needs no resolution

    print(f"[POLLER] Started. MONITOR_FOLDER_NAME='{MONITOR_FOLDER_NAME}', folder_resolved={_folder_resolved}", flush=True)

    while not _stop_event.is_set():
        try:
            token = _get_access_token() if _get_access_token else None
            if not token:
                print("[POLLER] No access token yet, waiting...", flush=True)
                _stop_event.wait(POLL_INTERVAL_SECONDS)
                continue

            # Resolve monitor folder ID once (for custom folders)
            if not _folder_resolved:
                print(f"[POLLER] Resolving monitor folder '{MONITOR_FOLDER_NAME}'...", flush=True)
                validation = validate_mailbox_access(token)
                monitor_folder_id = validation.get("monitor_folder_id")
                if monitor_folder_id:
                    _folder_resolved = True
                    print(f"[POLLER] Monitor folder resolved to ID: {monitor_folder_id[:30]}", flush=True)
                else:
                    print(f"[POLLER] ERROR: Monitor folder not found: {validation.get('errors', [])}", flush=True)
                    _stop_event.wait(POLL_INTERVAL_SECONDS)
                    continue  # Don't poll until folder is resolved

            # Fetch latest messages (no date filter — rely on is_seen() for dedup)
            messages = list_inbox_messages(token, top=20,
                                           monitor_folder_id=monitor_folder_id)

            new_count = 0
            for msg_summary in messages:
                graph_id = msg_summary.get("id", "")
                if not graph_id or is_seen(graph_id):
                    continue

                new_count += 1
                print(f"[POLLER] New email: {msg_summary.get('subject', '?')[:60]} (id={graph_id[:20]})", flush=True)

                # Fetch full message
                full_msg = get_message(token, graph_id)
                normalised = normalize_message(full_msg)

                # Persist
                mark_imported(
                    graph_id=graph_id,
                    conversation_id=normalised.get("thread_id", ""),
                    subject=normalised.get("subject", ""),
                    sender_name=normalised.get("sender", ""),
                    sender_email=normalised.get("email", ""),
                    received_at=normalised.get("date", ""),
                )

                _emit({
                    "type": "new_email",
                    "graph_id": graph_id,
                    "email": normalised,
                })

                # Auto-draft with Model B
                _auto_draft(token, graph_id, normalised)

            if new_count > 0:
                print(f"[POLLER] Processed {new_count} new email(s)", flush=True)

        except Exception as exc:
            print(f"[POLLER] ERROR in poll cycle: {exc}", flush=True)
            logger.exception("Poller cycle error")

        _stop_event.wait(POLL_INTERVAL_SECONDS)

    logger.info("Mailbox poller stopped")


# ---------------------------------------------------------------------------
# Automatic draft generation
# ---------------------------------------------------------------------------

def _auto_draft(access_token: str, graph_id: str, email_data: dict) -> None:
    """Generate a draft reply using Model B in a background thread."""
    thread = threading.Thread(
        target=_run_draft,
        args=(access_token, graph_id, email_data),
        daemon=True,
        name=f"auto-draft-{graph_id[:8]}",
    )
    thread.start()


def _run_draft(access_token: str, graph_id: str, email_data: dict) -> None:
    from message_state import update_draft_status
    from graph_mailbox import get_conversation_messages, normalize_message

    try:
        # Track token usage for this draft
        try:
            from LabDataAgent.LabDataAgent import get_usage_tracker
            usage_tracker = get_usage_tracker()
            usage_before = usage_tracker.snapshot() if usage_tracker else None
        except ImportError:
            usage_tracker = None
            usage_before = None

        update_draft_status(graph_id, "generating")
        _emit({"type": "draft_start", "graph_id": graph_id})

        # Gather conversation history from Graph
        conversation_history = []
        thread_id = email_data.get("thread_id", "")
        if thread_id:
            try:
                thread_msgs = get_conversation_messages(access_token, thread_id)
                for tm in thread_msgs:
                    norm = normalize_message(tm)
                    if norm["graph_id"] != graph_id:
                        conversation_history.append({
                            "role": "customer" if norm["email"] != "" else "agent",
                            "content": norm.get("body") or norm.get("html_body", ""),
                            "sender": norm.get("sender", ""),
                            "date": norm.get("date", ""),
                        })
            except Exception:
                logger.warning("Could not load conversation history for %s", graph_id)

        # Import here to avoid circular imports at module load
        from agent_core import run_orchestrator

        draft_model = get_auto_draft_model()

        email_text = email_data.get("body") or email_data.get("html_body", "")
        sender = email_data.get("sender", "Customer")
        subject = email_data.get("subject", "(no subject)")

        def on_event(event):
            event["graph_id"] = graph_id
            _emit(event)

        technical, email_draft, tool_count, tools_used = run_orchestrator(
            email_text=email_text,
            sender=sender,
            subject=subject,
            model=draft_model,
            top_results=1,
            conversation_history=conversation_history,
            on_event=on_event,
            enable_email_agent=True,
        )

        # Calculate usage delta
        tokens_used = None
        input_tokens = None
        output_tokens = None
        estimated_cost = None
        if usage_tracker and usage_before:
            try:
                usage_after = usage_tracker.snapshot()
                before_model = usage_before.by_model.get(draft_model)
                after_model = usage_after.by_model.get(draft_model)
                if after_model:
                    bi = before_model.input_tokens if before_model else 0
                    bo = before_model.output_tokens if before_model else 0
                    bt = before_model.total_tokens if before_model else 0
                    bc = before_model.total_cost if before_model else 0.0
                    input_tokens = max(0, after_model.input_tokens - bi)
                    output_tokens = max(0, after_model.output_tokens - bo)
                    tokens_used = max(0, after_model.total_tokens - bt)
                    estimated_cost = max(0.0, after_model.total_cost - bc)
            except Exception:
                logger.warning("Could not compute usage delta for %s", graph_id)

        update_draft_status(graph_id, "ready", content=email_draft, technical=technical,
                           tokens_used=tokens_used, input_tokens=input_tokens,
                           output_tokens=output_tokens, estimated_cost=estimated_cost)
        _emit({
            "type": "draft_ready",
            "graph_id": graph_id,
            "content": email_draft,
            "technical": technical,
            "tool_count": tool_count,
            "tokens_used": tokens_used,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "estimated_cost": estimated_cost,
            "model_used": draft_model,
        })

    except Exception as exc:
        logger.exception("Auto-draft failed for %s", graph_id)
        update_draft_status(graph_id, "error", error=str(exc))
        _emit({
            "type": "draft_error",
            "graph_id": graph_id,
            "error": str(exc),
        })
