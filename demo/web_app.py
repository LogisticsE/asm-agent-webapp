import email as email_lib
import json
import logging
import os
import queue
import tempfile
import threading
import uuid
from datetime import datetime, timezone
from email.utils import parseaddr

logger = logging.getLogger(__name__)

from flask import Flask, Response, jsonify, redirect, render_template, request, stream_with_context
from flask_cors import CORS
from werkzeug.utils import secure_filename

from agent_core import (
    AZURE_MODEL_4,
    AZURE_MODEL_5,
    build_messages,
    get_client,
    get_available_models,
    run_orchestrator,  # Multi-agent orchestrator (LabDataAgent + EmailAgent)
)

from graph_auth import (
    ENTRA_CONFIGURED,
    SHARED_MAILBOX,
    get_auth_url,
    complete_auth_flow,
    acquire_token_silent,
    get_accounts,
    remove_account,
)
from graph_mailbox import (
    validate_mailbox_access,
    list_inbox_messages,
    get_message as graph_get_message,
    get_conversation_messages,
    get_attachments as graph_get_attachments,
    normalize_message,
    send_mail,
    move_to_processed,
)
from message_state import init_db, get_message_state, get_all_messages
from mailbox_poller import init_poller, start_poller, stop_poller, get_auto_draft_model, set_auto_draft_model
from runtime_state import get_runtime_state

try:
    from LabDataAgent.LabDataAgent import get_usage_tracker
except ImportError:
    get_usage_tracker = None

app = Flask(__name__)
CORS(app)
app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY", "demo-secret-change-me")

# ---------------------------------------------------------------------------
# SSE broadcast for mailbox events (new-email, draft-ready, etc.)
# ---------------------------------------------------------------------------
_sse_clients: list[queue.Queue] = []
_sse_lock = threading.Lock()


def _broadcast_mailbox_event(event: dict) -> None:
    """Push a mailbox event to all connected SSE clients."""
    data = json.dumps(event)
    with _sse_lock:
        dead = []
        for q in _sse_clients:
            try:
                q.put_nowait(data)
            except queue.Full:
                dead.append(q)
        for q in dead:
            _sse_clients.remove(q)


# In-memory job store: job_id -> queue.Queue
# Fine for a single-server demo; replace with Redis for multi-process/production.
_jobs: dict[str, queue.Queue] = {}

_state = get_runtime_state()

# Allowed login users for the demo. Matching is case-insensitive by email.
TEST_USERS = {
    "tom.schweig@etbnl.eurofins.com": {"first_name": "Tom", "color": "#3B82F6", "signature": ""},
    "remco.everink@etbnl.eurofins.com": {"first_name": "Remco", "color": "#10B981", "signature": ""},
    "daan.stomps@etbnl.eurofins.com": {"first_name": "Daan", "color": "#F59E0B", "signature": ""},
    "dick.dendulk@etbnl.eurofins.com": {"first_name": "Dick", "color": "#8B5CF6", "signature": ""},
    "jason.vriens@etbnl.eurofins.com": {"first_name": "Jason", "color": "#EF4444", "signature": ""},
}


def _normalize_email(value: str) -> str:
    return (value or "").strip().lower()


def _user_payload(email: str) -> dict:
    info = TEST_USERS[email]
    return {
        "email": email,
        "first_name": info["first_name"],
        "name": info["first_name"],
        "color": info["color"],
        "signature": info.get("signature", ""),
    }


def _extract_session_token() -> str:
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        return auth.split(" ", 1)[1].strip()
    return (request.headers.get("X-Session-Token", "") or "").strip()


def _get_authenticated_user() -> dict | None:
    token = _extract_session_token()
    if not token:
        return None
    session = _state.get_session(token)
    if not session:
        return None
    email = session.get("email")

    # Entra-authenticated user
    if session.get("entra"):
        display_name = session.get("display_name", "User")
        user_info = TEST_USERS.get(email)
        return {
            "email": email,
            "first_name": display_name.split()[0] if display_name else "User",
            "name": display_name,
            "color": user_info["color"] if user_info else "#3B82F6",
            "signature": user_info.get("signature", "") if user_info else "",
            "entra": True,
        }

    # Legacy demo user
    if email not in TEST_USERS:
        return None
    return _user_payload(email)


def _get_graph_token() -> str | None:
    """
    Return a valid Graph access token for the current session, or None.
    Uses silent refresh if the cached token has expired.
    """
    token = _extract_session_token()
    if not token:
        return None
    tr = _state.get_entra_token(token)
    if not tr:
        return None
    # Try silent refresh in case the token expired
    accounts = get_accounts()
    if accounts:
        refreshed = acquire_token_silent(accounts[0])
        if refreshed and "access_token" in refreshed:
            _state.set_entra_token(token, refreshed)
            return refreshed["access_token"]
    return tr.get("access_token")


def _get_graph_token_from_cache() -> str | None:
    """
    Acquire a Graph token from the MSAL cache (no Flask request context needed).
    Used by the background poller thread.
    """
    accounts = get_accounts()
    if not accounts:
        return None
    result = acquire_token_silent(accounts[0])
    if result and "access_token" in result:
        return result["access_token"]
    return None

# =============================
# DEMO: Watched-folder state
# Set WATCH_FOLDER_PATH in SimpleAgent/azure.env for persistent config.
# =============================
WATCH_FOLDER = os.getenv("WATCH_FOLDER_PATH", "")
_imported_files: set[str] = set()

# =============================
# Quick Attachments & Quick Overview directories
# =============================
QUICK_ATTACHMENTS_DIR = os.path.join(os.path.dirname(__file__), "quickattachments")
QUICK_OVERVIEW_DIR = os.path.join(os.path.dirname(__file__), "quickoverview")
os.makedirs(QUICK_ATTACHMENTS_DIR, exist_ok=True)
os.makedirs(QUICK_OVERVIEW_DIR, exist_ok=True)

_runtime_init_lock = threading.Lock()
_runtime_initialized = False


def _is_truthy(value: str) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def _initialize_runtime(auto_start_poller: bool | None = None) -> None:
    """
    Initialise app runtime components for both local dev and WSGI hosting.

    By default the mailbox poller is disabled in WSGI deployments to avoid
    duplicate polling when multiple workers/instances are running.
    """
    global _runtime_initialized

    if _runtime_initialized:
        return

    with _runtime_init_lock:
        if _runtime_initialized:
            return

        init_db()

        if auto_start_poller is None:
            auto_start_poller = _is_truthy(os.getenv("AUTO_START_POLLER", "false"))

        if ENTRA_CONFIGURED and auto_start_poller:
            _poll_interval = int(os.getenv("POLL_INTERVAL", "15"))
            init_poller(
                get_access_token=_get_graph_token_from_cache,
                on_mailbox_event=_broadcast_mailbox_event,
                poll_interval=_poll_interval,
            )
            # Polling starts only when a valid token can be acquired.
            start_poller()
            logger.info(
                "[STARTUP] Mailbox poller configured (interval=%ss, mailbox=%s)",
                _poll_interval,
                SHARED_MAILBOX,
            )
        elif ENTRA_CONFIGURED:
            logger.info("[STARTUP] Entra configured; mailbox poller auto-start disabled")
        else:
            logger.info("[STARTUP] Entra ID not configured - Graph mailbox features disabled")

        _runtime_initialized = True


# =============================
# SHARED EMAIL FILE PARSER
# =============================

def _parse_email_file(fpath: str) -> dict | None:
    """
    Parse a .msg or .eml file.

    Returns a dict with:
        sender      (str)  - display name
        email       (str)  - email address
        subject     (str)
        body        (str)  - plain text body (used by the AI agent)
        html_body   (str)  - HTML body with inline images embedded as data URIs
        attachments (list) - [{"name": str, "mime": str, "data": base64str}, ...]
        message_id  (str)  - unique message identifier
        thread_id   (str)  - conversation/thread identifier
        in_reply_to (str)  - parent message ID (for threading)
        date        (str)  - email timestamp
    """
    import base64 as b64

    ext = fpath.rsplit(".", 1)[-1].lower()
    body = ""
    html_body = ""
    attachments = []
    message_id = ""
    thread_id = ""
    in_reply_to = ""
    date = ""

    try:
        if ext == "msg":
            import extract_msg  # only imported when needed
            m = extract_msg.Message(fpath)
            raw_sender = m.sender or ""
            sender_name, sender_email = parseaddr(raw_sender)
            if not sender_name:
                sender_name = raw_sender or "Unknown"
            subject = m.subject or "(no subject)"
            body = m.body or ""
            # extract_msg exposes htmlBody for the HTML part
            html_raw = getattr(m, "htmlBody", None)
            if html_raw:
                if isinstance(html_raw, bytes):
                    html_raw = html_raw.decode("utf-8", errors="replace")
                html_body = html_raw

            # Extract threading fields from .msg
            message_id = getattr(m, "messageId", "") or getattr(m, "internetMessageId", "") or ""
            message_id = message_id.strip("<>") if message_id else ""
            # Thread-Index is Outlook's proprietary thread identifier
            thread_id = getattr(m, "threadIndex", "") or getattr(m, "conversationIndex", "") or ""
            in_reply_to = getattr(m, "inReplyTo", "") or ""
            in_reply_to = in_reply_to.strip("<>") if in_reply_to else ""
            # Date/time
            date = str(getattr(m, "date", "")) or ""

            # Inline images (Named Attached Objects / attachments with CID)
            cid_map = {}
            for att in getattr(m, "attachments", []):
                att_data = getattr(att, "data", None)
                cid = getattr(att, "cid", None) or getattr(att, "contentId", None) or ""
                cid = cid.strip("<>")
                mime = getattr(att, "mimetype", None) or "application/octet-stream"
                name = getattr(att, "longFilename", None) or getattr(att, "shortFilename", None) or "attachment"
                if att_data:
                    b64_data = b64.b64encode(att_data).decode()
                    if cid:
                        cid_map[cid] = f"data:{mime};base64,{b64_data}"
                    else:
                        attachments.append({"name": name, "mime": mime, "data": b64_data})

            # Replace cid: references in HTML with embedded data URIs
            if html_body and cid_map:
                for cid, data_uri in cid_map.items():
                    html_body = html_body.replace(f"cid:{cid}", data_uri)

        elif ext == "eml":
            with open(fpath, "rb") as fh:
                m = email_lib.message_from_binary_file(fh)
            raw_from = m.get("From", "")
            sender_name, sender_email = parseaddr(raw_from)
            if not sender_name:
                sender_name = sender_email or "Unknown"
            subject = m.get("Subject", "(no subject)")

            # Extract threading fields from .eml headers
            message_id = m.get("Message-ID", "").strip("<>")
            in_reply_to = m.get("In-Reply-To", "").strip("<>")
            # References header contains full thread chain - use first one as thread root
            references = m.get("References", "")
            if references:
                # First reference is usually the thread root
                thread_id = references.split()[0].strip("<>") if references else ""
            else:
                # If no References, use Message-ID as thread_id for root messages
                thread_id = message_id
            date = m.get("Date", "")

            # Collect all parts
            cid_map = {}
            html_parts = []
            text_parts = []

            if m.is_multipart():
                for part in m.walk():
                    ct = part.get_content_type()
                    disp = part.get("Content-Disposition", "")
                    cid = part.get("Content-ID", "").strip("<>")
                    payload = part.get_payload(decode=True)
                    if payload is None:
                        continue
                    if ct == "text/plain" and "attachment" not in disp:
                        text_parts.append(payload.decode("utf-8", errors="replace"))
                    elif ct == "text/html" and "attachment" not in disp:
                        html_parts.append(payload.decode("utf-8", errors="replace"))
                    elif cid:
                        # Inline image
                        mime = ct
                        b64_data = b64.b64encode(payload).decode()
                        cid_map[cid] = f"data:{mime};base64,{b64_data}"
                    elif "attachment" in disp or ct not in ("text/plain", "text/html", "multipart/alternative", "multipart/mixed", "multipart/related"):
                        fname = part.get_filename() or "attachment"
                        b64_data = b64.b64encode(payload).decode()
                        attachments.append({"name": fname, "mime": ct, "data": b64_data})
            else:
                payload = m.get_payload(decode=True)
                if payload:
                    ct = m.get_content_type()
                    decoded = payload.decode("utf-8", errors="replace")
                    if ct == "text/html":
                        html_parts.append(decoded)
                    else:
                        text_parts.append(decoded)

            body = "\n".join(text_parts)
            html_body = "\n".join(html_parts)

            # Replace cid: references in HTML with embedded data URIs
            if html_body and cid_map:
                for cid, data_uri in cid_map.items():
                    html_body = html_body.replace(f"cid:{cid}", data_uri)
        else:
            return None
    except Exception as exc:
        print(f"[EMAIL PARSE ERROR] {fpath}: {exc}")
        return None

    return {
        "sender": sender_name.strip(),
        "email": sender_email.strip(),
        "subject": subject.strip(),
        "body": body.strip(),
        "html_body": html_body.strip(),
        "attachments": attachments,
        # Threading fields for conversation history
        "message_id": message_id,
        "thread_id": thread_id,
        "in_reply_to": in_reply_to,
        "date": date,
    }


_initialize_runtime(auto_start_poller=False)


# =============================
# ROUTES
# =============================

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/test-users", methods=["GET"])
def test_users():
    users = [_user_payload(email) for email in TEST_USERS.keys()]
    return jsonify({"users": users})


@app.route("/api/login", methods=["POST"])
def login():
    body = request.get_json(force=True)
    email = _normalize_email(body.get("email", ""))

    if not email or email not in TEST_USERS:
        return jsonify({"error": "This email is not approved for demo access."}), 401

    token = str(uuid.uuid4())
    _state.set_session(token, {
        "email": email,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return jsonify({"token": token, "user": _user_payload(email)})


@app.route("/api/session", methods=["GET"])
def session_info():
    user = _get_authenticated_user()
    if not user:
        return jsonify({"authenticated": False}), 401
    return jsonify({"authenticated": True, "user": user})


@app.route("/api/logout", methods=["POST"])
def logout():
    token = _extract_session_token()
    if token:
        _state.pop_session(token)
        # Clean up Entra token + caches
        tr = _state.pop_entra_token(token)
        _state.pop_processed_folder(token)
        _state.pop_monitor_folder(token)
        if tr:
            accounts = get_accounts()
            if accounts:
                remove_account(accounts[0])
    return jsonify({"status": "ok"})


# =============================
# ENTRA ID AUTH ROUTES
# =============================

@app.route("/api/entra/status", methods=["GET"])
def entra_status():
    """Tell the frontend whether Entra ID auth is available."""
    return jsonify({"entra_configured": ENTRA_CONFIGURED, "shared_mailbox": SHARED_MAILBOX})


@app.route("/login")
def entra_login():
    """Redirect the browser to the Entra sign-in page."""
    if not ENTRA_CONFIGURED:
        return jsonify({"error": "Entra ID not configured"}), 503
    session_token = str(uuid.uuid4())
    auth_url = get_auth_url(state=session_token)
    return redirect(auth_url)


@app.route("/getAToken")
def entra_callback():
    """
    Entra redirect URI handler.
    Completes the auth-code flow and creates a local session.
    """
    if not ENTRA_CONFIGURED:
        return jsonify({"error": "Entra ID not configured"}), 503

    token_result = complete_auth_flow(dict(request.args))
    if not token_result:
        return render_template("index.html")

    # Extract user info from the ID token claims
    claims = token_result.get("id_token_claims", {})
    email = (claims.get("preferred_username") or claims.get("email") or "").strip().lower()
    display_name = claims.get("name", email.split("@")[0] if email else "User")

    # Create a local session
    session_token = token_result.get("state") or request.args.get("state") or str(uuid.uuid4())

    _state.set_session(session_token, {
        "email": email,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "entra": True,
        "display_name": display_name,
    })
    _state.set_entra_token(session_token, token_result)

    # Determine user color (use existing TEST_USERS color, or generate from email)
    user_info = TEST_USERS.get(email)
    color = user_info["color"] if user_info else "#3B82F6"
    first_name = display_name.split()[0] if display_name else "User"

    # Redirect to the app with the session token as a query param
    # The frontend JS will pick it up and store it
    # URL-encode the color value because '#' would be interpreted as a fragment
    from urllib.parse import quote
    return redirect(f"/?entra_token={session_token}&name={quote(first_name)}&email={quote(email)}&color={quote(color)}")


@app.route("/api/dashboard/summary", methods=["GET"])
def dashboard_summary():
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401

    feedback_events = _state.list_feedback()
    user_events = [e for e in feedback_events if e.get("user_email") == user["email"]]
    all_events = len(feedback_events)
    user_event_count = len(user_events)
    positive = sum(1 for e in user_events if e.get("rating") in ("up", "positive"))
    negative = sum(1 for e in user_events if e.get("rating") in ("down", "negative"))
    neutral = max(0, user_event_count - positive - negative)

    # Real values where available; fallback keeps dashboard populated in demo mode.
    tests_today = max(24, user_event_count * 4)
    success_rate = round(94.0 if user_event_count == 0 else ((positive + neutral) / max(1, user_event_count)) * 100, 1)
    avg_response_minutes = 42 if user_event_count == 0 else max(12, 60 - min(36, user_event_count))

    recent_feedback = [
        {
            "email_id": e.get("email_id"),
            "rating": e.get("rating") or "none",
            "note": (e.get("feedback_note") or "").strip(),
            "time": e.get("time"),
            "final_length": e.get("final_length", 0),
        }
        for e in user_events[-8:][::-1]
    ]

    return jsonify({
        "stats": {
            "tests_today": tests_today,
            "success_rate": success_rate,
            "avg_response_minutes": avg_response_minutes,
            "feedback_entries": user_event_count,
            "workspace_runs": max(3, all_events),
        },
        "metrics": {
            "positive": positive,
            "negative": negative,
            "neutral": neutral,
        },
        "feedback": recent_feedback,
    })


@app.route("/api/models")
def api_models():
    """Return available models for the frontend dropdown."""
    return jsonify(get_available_models())


@app.route("/api/process-email", methods=["POST"])
def process_email():
    """
    Start the agent for a given email.

    Request JSON:
        email_text      (str)  - full email body
        sender          (str)  - sender display name
        subject         (str)  - email subject line
        top_results     (int, optional) - search results per query (1-3)
        replies         (list, optional) - previous conversation history for EmailAgent

    Response JSON:
        { "job_id": "<uuid>" }
    """
    body = request.get_json(force=True)
    email_text      = body.get("email_text", "")
    sender          = body.get("sender", "Customer")
    subject         = body.get("subject", "(no subject)")
    top_results     = int(body.get("top_results", 1))
    replies         = body.get("replies", [])  # Previous conversation history from frontend
    model_choice    = body.get("model", AZURE_MODEL_4)
    user_signature  = body.get("user_signature", "")

    # Model choice is now the actual deployment name from the dynamic dropdown
    selected_model = model_choice
    model_label = model_choice

    job_id = str(uuid.uuid4())
    q: queue.Queue = queue.Queue()
    _jobs[job_id] = q

    def _run():
        try:
            all_tools_used = set()
            usage_tracker = get_usage_tracker() if get_usage_tracker else None
            usage_before = usage_tracker.snapshot() if usage_tracker else None

            def shared_on_event(event):
                """Forward events to SSE queue and track tools used."""
                if event.get("type") == "tool_start":
                    all_tools_used.add(event.get("name", ""))
                q.put(event)

            # --- Draft: Multi-Agent with selected model (LabDataAgent + EmailAgent) ---
            q.put({"type": "agent_info", "message": f"Starting multi-agent pipeline ({model_label})..."})
            technical, email_draft, tool_count, tools_used = run_orchestrator(
                email_text=email_text,
                sender=sender,
                subject=subject,
                on_event=shared_on_event,
                model=selected_model,
                top_results=top_results,
                conversation_history=replies,
                user_signature=user_signature,
                enable_email_agent=True,
            )
            all_tools_used.update(tools_used)

            # Emit per-draft usage deltas (fallback to null placeholders if unavailable).
            tokens_used = None
            input_tokens = None
            output_tokens = None
            estimated_cost = None

            if usage_tracker and usage_before:
                usage_after = usage_tracker.snapshot()
                before_model = usage_before.by_model.get(selected_model)
                after_model = usage_after.by_model.get(selected_model)

                if after_model:
                    before_input = before_model.input_tokens if before_model else 0
                    before_output = before_model.output_tokens if before_model else 0
                    before_total = before_model.total_tokens if before_model else 0
                    before_cost = before_model.total_cost if before_model else 0.0

                    input_tokens = max(0, after_model.input_tokens - before_input)
                    output_tokens = max(0, after_model.output_tokens - before_output)
                    tokens_used = max(0, after_model.total_tokens - before_total)
                    estimated_cost = max(0.0, after_model.total_cost - before_cost)

            q.put({
                "type": "draft_ready",
                "content": email_draft,
                "technical": technical,
                "tokens_used": tokens_used,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "estimated_cost": estimated_cost,
            })

            # --- Reasoning summary for CS reps ---
            db_labels = {
                "search_testportfolio":    "test portfolio",
                "search_sample_logistic":  "sample logistics",
                "search_turnaround_times": "turnaround times",
                "search_containers":       "container catalogue",
                "get_database_schema":     "database schema",
                "find_cas_number":         "CAS number lookup",
                "lookup_logistics_by_testcode": "logistics lookup",
                "lookup_tat_by_testcode":  "turnaround time lookup",
                "lookup_container_by_code": "container lookup",
                "lookup_testportfolio_by_code": "test portfolio lookup",
                "get_container_requirements_for_tests": "bottle optimization",
                "search_testportfolio_default_case": "default case lookup",
                "get_final_answer_checkpoint": "answer validation",
                "get_conversation_history": "email thread history",
            }
            used_labels = [db_labels.get(t, t) for t in all_tools_used if t not in ("get_database_schema", "get_final_answer_checkpoint")]
            db_str = ", ".join(used_labels) if used_labels else "the knowledge base"
            summary = (
                f"The multi-agent system ({model_label}) performed {tool_count} database "
                f"{'query' if tool_count == 1 else 'queries'}, consulting the {db_str}. "
                "LabDataAgent searched the lab database, then EmailAgent formatted the professional response."
            )
            q.put({"type": "reasoning_summary", "summary": summary})

        except Exception as exc:
            q.put({"type": "error", "message": str(exc)})
        finally:
            q.put(None)  # sentinel — tells the SSE generator to close

    threading.Thread(target=_run, daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/api/stream/<job_id>")
def stream(job_id: str):
    """
    Server-Sent Events stream for a running job.

    Events emitted (JSON, one per line prefixed with 'data: '):
        agent_start      { agent }           - LabDataAgent or EmailAgent starting
        agent_complete   { agent, tool_count } - Agent finished
        agent_skipped    { agent, reason }   - EmailAgent skipped (< 2 tools used)
        agent_info       { message }         - Info message about agent pipeline
        tool_start       { name, args }      - LabDataAgent tool call starting
        tool_end         { name, preview }   - LabDataAgent tool call complete
        email_tool_start { name, args }      - EmailAgent tool call starting
        email_tool_end   { name, preview }   - EmailAgent tool call complete
        limit_warning    { count }           - Max tool calls reached
        draft_ready      { content, technical, tokens_used, input_tokens, output_tokens, estimated_cost }
                 - Draft ready (email + technical + usage placeholders/estimates)
        reasoning_summary { summary }        - Summary for CS reps
        done                                 - Job complete
        error            { message }         - Error occurred
        ping                                 - Keep-alive (ignore on client)
    """
    def _generate():
        q = _jobs.get(job_id)
        if q is None:
            yield 'data: {"type":"error","message":"job not found"}\n\n'
            return

        while True:
            try:
                event = q.get(timeout=20)
            except queue.Empty:
                # Heartbeat to prevent proxy/browser SSE timeouts
                yield 'data: {"type":"ping"}\n\n'
                continue

            if event is None:
                yield 'data: {"type":"done"}\n\n'
                _jobs.pop(job_id, None)
                break

            yield f"data: {json.dumps(event, default=str)}\n\n"

    return Response(
        stream_with_context(_generate()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",   # disable nginx buffering if present
            "Connection": "keep-alive",
        },
    )


@app.route("/api/feedback", methods=["POST"])
def feedback():
    """
    Store draft selection feedback.

    Request JSON:
        email_id      (str) - identifier of the processed email
        draft_chosen  (str) - 'a' or 'b'
        rating        (str) - 'up' or 'down'
        final_text    (str) - text actually sent (after editing)
        feedback_note (str) - optional written note from the CS rep

    For the demo this just logs to stdout.
    In production: write to Azure Table Storage (see function_app.py pattern).
    """
    body = request.get_json(force=True)
    user = _get_authenticated_user()
    print(
        f"[FEEDBACK] email={body.get('email_id')}  "
        f"draft={body.get('draft_chosen')}  "
        f"rating={body.get('rating')}  "
        f"final_len={len(body.get('final_text', ''))}  "
        f"note={body.get('feedback_note', '')[:120]}"
    )

    _state.add_feedback({
        "email_id": body.get("email_id"),
        "draft_chosen": body.get("draft_chosen"),
        "rating": body.get("rating"),
        "final_length": len(body.get("final_text", "") or ""),
        "feedback_note": body.get("feedback_note", ""),
        "user_email": user.get("email") if user else None,
        "time": datetime.now().strftime("%Y-%m-%d %H:%M"),
    })

    return jsonify({"status": "ok"})


@app.route("/api/forward-email", methods=["POST"])
def forward_email():
    """
    Forward / flag a wrongly classified email back to its origin mailbox.

    Request JSON:
        email_id  (str) - identifier of the email
        to        (str) - destination email address
        reason    (str) - selected reason from the quick-reason list
        notes     (str) - optional additional notes from the CS rep

    Demo: logs to stdout.
    Production: call Microsoft Graph API to forward/move the email.
    """
    body = request.get_json(force=True)
    print(
        f"[FORWARD] email={body.get('email_id')}  "
        f"to={body.get('to')}  "
        f"reason={body.get('reason')}  "
        f"notes={body.get('notes', '')[:80]}"
    )
    return jsonify({"status": "ok"})


# =============================
# GRAPH MAILBOX API
# =============================

@app.route("/api/graph/validate", methods=["GET"])
def graph_validate():
    """Validate the user's access to the shared mailbox and Processed folder."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token — please sign in with Entra ID"}), 401

    result = validate_mailbox_access(access_token)
    # Cache the folder IDs for later use
    token = _extract_session_token()
    if result.get("processed_folder_id"):
        _state.set_processed_folder(token, result["processed_folder_id"])
    if result.get("monitor_folder_id"):
        _state.set_monitor_folder(token, result["monitor_folder_id"])
    return jsonify(result)


@app.route("/api/graph/inbox", methods=["GET"])
def graph_inbox():
    """Return inbox messages from the shared mailbox."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    top = min(int(request.args.get("top", 25)), 50)
    skip = int(request.args.get("skip", 0))
    since = request.args.get("since")

    raw_messages = list_inbox_messages(access_token, top=top, skip=skip, since=since,
                                        monitor_folder_id=_state.get_monitor_folder(_extract_session_token()))
    normalised = [normalize_message(m) for m in raw_messages]

    # Fetch inline attachment metadata for messages that have attachments
    for i, raw_msg in enumerate(raw_messages):
        if raw_msg.get("hasAttachments"):
            try:
                atts = graph_get_attachments(access_token, raw_msg["id"])
                inline_map = {}
                for att in atts:
                    cid = att.get("contentId")
                    if att.get("isInline") and cid:
                        inline_map[cid] = att["id"]
                if inline_map:
                    normalised[i]["inline_attachments"] = inline_map
            except Exception:
                pass  # non-critical, images just won't load

    # Enrich with local draft/send state from SQLite
    for msg in normalised:
        state = get_message_state(msg["graph_id"])
        msg["draft_status"] = state["draft_status"] if state else "none"
        msg["draft_content"] = state.get("draft_content", "") if state else ""
        msg["draft_technical"] = state.get("draft_technical", "") if state else ""
        msg["send_status"] = state["send_status"] if state else "none"
        msg["processed_status"] = state["processed_status"] if state else "none"
        msg["tokens_used"] = state.get("tokens_used") if state else None
        msg["input_tokens"] = state.get("input_tokens") if state else None
        msg["output_tokens"] = state.get("output_tokens") if state else None
        msg["estimated_cost"] = state.get("estimated_cost") if state else None

    return jsonify({"emails": normalised, "count": len(normalised)})


@app.route("/api/graph/message/<message_id>", methods=["GET"])
def graph_message(message_id: str):
    """Fetch a single message by Graph ID."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    raw = graph_get_message(access_token, message_id)
    normalised = normalize_message(raw)

    state = get_message_state(message_id)
    normalised["draft_status"] = state["draft_status"] if state else "none"
    normalised["draft_content"] = state.get("draft_content", "") if state else ""
    normalised["draft_technical"] = state.get("draft_technical", "") if state else ""
    normalised["send_status"] = state["send_status"] if state else "none"
    normalised["processed_status"] = state["processed_status"] if state else "none"

    return jsonify(normalised)


@app.route("/api/graph/conversation/<conversation_id>", methods=["GET"])
def graph_conversation(conversation_id: str):
    """Return all messages in a conversation thread."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    raw = get_conversation_messages(access_token, conversation_id)
    normalised = [normalize_message(m) for m in raw]
    return jsonify({"messages": normalised})


@app.route("/api/graph/attachments/<message_id>", methods=["GET"])
def graph_attachments(message_id: str):
    """Return attachments for a message."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    atts = graph_get_attachments(access_token, message_id)
    return jsonify({"attachments": atts})


@app.route("/api/graph/send", methods=["POST"])
def graph_send():
    """
    Send an email (or draft) from the shared mailbox.

    Request JSON:
        to            (list[str])  - recipient addresses
        subject       (str)        - subject line
        body_html     (str)        - HTML body content
        cc            (list[str], optional)
        reply_to_id   (str, optional) - Graph message ID to reply to
        graph_id      (str, optional) - original message's graph_id for state tracking
    """
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    body = request.get_json(force=True)
    to = body.get("to", [])
    subject = body.get("subject", "")
    body_html = body.get("body_html", "")
    cc = body.get("cc")
    reply_to_id = body.get("reply_to_id")
    graph_id = body.get("graph_id")

    if not to or not body_html:
        return jsonify({"error": "Missing 'to' or 'body_html'"}), 400

    result = send_mail(
        access_token=access_token,
        to=to,
        subject=subject,
        body_html=body_html,
        cc=cc,
        reply_to_message_id=reply_to_id,
    )

    # Update send status in SQLite state
    if graph_id:
        from message_state import update_send_status
        if result.get("ok"):
            update_send_status(graph_id, "sent")
        else:
            update_send_status(graph_id, "error", error=result.get("error", ""))

    return jsonify(result)


@app.route("/api/graph/move-to-processed", methods=["POST"])
def graph_move_to_processed():
    """
    Move a message to the Processed folder.

    Request JSON:
        graph_id  (str)  - the Graph message ID to move
    """
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    body = request.get_json(force=True)
    graph_id = body.get("graph_id", "")
    if not graph_id:
        return jsonify({"error": "Missing graph_id"}), 400

    # Get processed folder ID from cache or validate
    token = _extract_session_token()
    folder_id = _state.get_processed_folder(token)
    if not folder_id:
        validation = validate_mailbox_access(access_token)
        folder_id = validation.get("processed_folder_id")
        if folder_id:
            _state.set_processed_folder(token, folder_id)
        else:
            return jsonify({"error": "Processed folder not found in shared mailbox"}), 404

    logger.info("Moving message %s to Processed folder %s", graph_id[:20], folder_id[:20])
    result = move_to_processed(access_token, graph_id, folder_id)

    if result.get("ok"):
        from message_state import update_processed_status
        update_processed_status(graph_id, "moved")
        logger.info("Successfully moved message %s to Processed", graph_id[:20])
    else:
        logger.error("Failed to move message %s: %s", graph_id[:20], result.get("error", "unknown"))

    return jsonify(result)


@app.route("/api/graph/attachment/<message_id>/<attachment_id>")
def graph_attachment_proxy(message_id, attachment_id):
    """
    Proxy an inline attachment (e.g. cid: image) from the shared mailbox.

    Returns the raw binary content with the correct Content-Type so the
    browser can render inline images referenced by cid: in the HTML body.
    """
    import base64
    from flask import Response

    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    access_token = _get_graph_token()
    if not access_token:
        return jsonify({"error": "No Graph token"}), 401

    try:
        from graph_mailbox import _graph_get, _mailbox_url
        att = _graph_get(
            _mailbox_url(f"/messages/{message_id}/attachments/{attachment_id}"),
            access_token,
        )
        content_bytes = base64.b64decode(att.get("contentBytes", ""))
        content_type = att.get("contentType", "application/octet-stream")
        return Response(content_bytes, mimetype=content_type,
                        headers={"Cache-Control": "private, max-age=3600"})
    except Exception as exc:
        logger.warning("Attachment proxy failed: %s", exc)
        return jsonify({"error": str(exc)}), 500


@app.route("/api/graph/messages-state", methods=["GET"])
def graph_messages_state():
    """Return all tracked message states from SQLite."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    return jsonify({"messages": get_all_messages()})


@app.route("/api/graph/poller/start", methods=["POST"])
def graph_poller_start():
    """Start the mailbox poller."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    start_poller()
    return jsonify({"status": "started"})


@app.route("/api/graph/poller/stop", methods=["POST"])
def graph_poller_stop():
    """Stop the mailbox poller."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    stop_poller()
    return jsonify({"status": "stopped"})


@app.route("/api/settings/auto-draft-model", methods=["GET"])
def get_auto_draft_model_setting():
    """Return the current auto-draft model."""
    return jsonify({"model": get_auto_draft_model()})


@app.route("/api/settings/auto-draft-model", methods=["PUT"])
def set_auto_draft_model_setting():
    """Set the model used for automatic draft generation."""
    user = _get_authenticated_user()
    if not user:
        return jsonify({"error": "Unauthorized"}), 401
    data = request.get_json(silent=True) or {}
    model = data.get("model", "").strip()
    if not model:
        return jsonify({"error": "model is required"}), 400
    available = [m["value"] for m in get_available_models()]
    if model not in available:
        return jsonify({"error": f"Unknown model: {model}"}), 400
    set_auto_draft_model(model)
    return jsonify({"model": model})


@app.route("/api/graph/events")
def graph_events_sse():
    """SSE stream: pushes mailbox events (new_email, draft_ready, etc.) to the browser."""
    # EventSource API cannot send headers — accept token via query param
    qs_token = request.args.get("token", "").strip()
    session_token = _extract_session_token() or qs_token
    session = _state.get_session(session_token) if session_token else None
    if not session:
        return jsonify({"error": "Unauthorized"}), 401

    client_q: queue.Queue = queue.Queue(maxsize=64)
    with _sse_lock:
        _sse_clients.append(client_q)

    def stream():
        try:
            while True:
                try:
                    data = client_q.get(timeout=25)
                    yield f"data: {data}\n\n"
                except queue.Empty:
                    yield ": keepalive\n\n"
        except GeneratorExit:
            pass
        finally:
            with _sse_lock:
                if client_q in _sse_clients:
                    _sse_clients.remove(client_q)

    return Response(
        stream_with_context(stream()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.route("/api/upload-email", methods=["POST"])
def upload_email():
    """
    Accept a dragged .msg or .eml file, parse it, and return email fields.
    Demo only — files are parsed and immediately discarded from a temp location.

    Response JSON:
        { sender, email, subject, body }  on success
        { error }                         on failure
    """
    f = request.files.get("file")
    if not f:
        return jsonify({"error": "No file uploaded"}), 400

    filename = secure_filename(f.filename or "upload")
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ("msg", "eml"):
        return jsonify({"error": "Unsupported file type. Drop a .msg or .eml file."}), 400

    # Save to a temp file, parse, then delete
    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as tmp:
        tmp_path = tmp.name
        f.save(tmp_path)

    try:
        parsed = _parse_email_file(tmp_path)
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass

    if parsed is None:
        return jsonify({"error": "Could not parse the email file."}), 500

    return jsonify(parsed)


@app.route("/api/watch-folder", methods=["GET"])
def watch_folder_scan():
    """
    Scan the configured watch folder for new .msg/.eml files.
    Already-imported filenames are tracked in _imported_files to prevent duplicates.

    Demo: folder path is set via WATCH_FOLDER_PATH env var or /api/watch-folder/config.

    Response JSON:
        { emails: [...], error: "..." (optional) }
    """
    global WATCH_FOLDER
    if not WATCH_FOLDER or not os.path.isdir(WATCH_FOLDER):
        return jsonify({"emails": [], "error": "No valid folder configured"})

    results = []
    try:
        for fname in os.listdir(WATCH_FOLDER):
            if fname in _imported_files:
                continue
            ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
            if ext not in ("msg", "eml"):
                continue
            fpath = os.path.join(WATCH_FOLDER, fname)
            parsed = _parse_email_file(fpath)
            if parsed:
                _imported_files.add(fname)
                results.append(parsed)
    except Exception as exc:
        return jsonify({"emails": [], "error": str(exc)})

    return jsonify({"emails": results})


@app.route("/api/watch-folder/config", methods=["POST"])
def watch_folder_config():
    """
    Set the watched folder path at runtime.
    Demo only — in production this would be configured via environment/deployment settings.

    Request JSON:
        { "path": "C:/Users/.../Inbox" }
    """
    global WATCH_FOLDER, _imported_files
    body = request.get_json(force=True)
    new_path = body.get("path", "").strip()
    WATCH_FOLDER = new_path
    _imported_files = set()  # reset so all files in the new folder are imported
    return jsonify({"status": "ok", "path": WATCH_FOLDER})


@app.route("/api/rewrite-draft", methods=["POST"])
def rewrite_draft():
    """
    Rewrite an email draft using the writing agent (GPT-5, single-shot, no tools).

    Request JSON:
        html        (str) - current draft HTML from the editor
        instruction (str) - rewrite instruction (e.g. "Make more concise")

    Response JSON:
        { "result": "<revised HTML>" }
    """
    body = request.get_json(force=True)
    html = body.get("html", "").strip()
    instruction = body.get("instruction", "").strip()

    if not html or not instruction:
        return jsonify({"error": "Missing html or instruction"}), 400

    client = get_client(AZURE_MODEL_5)
    response = client.chat.completions.create(
        model=AZURE_MODEL_5,
        temperature=0.3,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a professional email writing assistant for Eurofins. "
                    "You receive an email draft in HTML format and an instruction to improve it. "
                    "Apply the instruction and return ONLY the revised email HTML. "
                    "Preserve all HTML formatting tags. Do not add explanations, preamble, or extra text."
                ),
            },
            {
                "role": "user",
                "content": f"Instruction: {instruction}\n\nEmail draft (HTML):\n{html}",
            },
        ],
    )
    result = response.choices[0].message.content or ""
    return jsonify({"result": result})


# =============================
# MOCK DATA ENDPOINTS (CRM / CLQ)
# =============================

@app.route("/api/crm-data", methods=["POST"])
def crm_data():
    """
    Return mock CRM customer data for a given sender.
    Demo only — returns static sample data.
    """
    body = request.get_json(force=True)
    sender = body.get("sender", "Unknown")
    email_addr = body.get("email", "")

    return jsonify({
        "customer": {
            "name": sender,
            "email": email_addr,
            "company": "Rijkswaterstaat",
            "account_number": "ACC-2024-001847",
            "phone": "+31 6 12345678",
            "contract_status": "Active",
            "contract_type": "Framework Agreement",
            "contract_expiry": "2027-03-31",
            "account_manager": "Sophie van den Berg",
            "region": "Noord-Holland",
            "last_contact": "2026-02-28",
            "total_orders_ytd": 42,
            "payment_terms": "Net 30",
            "notes": "Key government account. Preferred turnaround: rush where possible.",
        }
    })


@app.route("/api/clq-data", methods=["POST"])
def clq_data():
    """
    Return mock CLQ data: matrices with their quoted tests.
    Demo only — returns static sample data.
    """
    body = request.get_json(force=True)

    return jsonify({
        "matrices": [
            {
                "code": "AAA",
                "name": "Oppervlakte Water",
                "tests": [
                    {"code": "F1131", "version": 2, "name": "Barium (Ba) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Barium (Ba) na ontsluiting"},
                    {"code": "F7620", "version": 1, "name": "Ontsl. afvalwater KW", "price": 25.01, "currency": "EUR", "external_name": "Ontsluiting t.b.v. Metalen (Afvalwater)"},
                    {"code": "F1133", "version": 2, "name": "Cobalt (Co) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Kobalt (Co) na ontsluiting"},
                    {"code": "F1135", "version": 2, "name": "Molybdeen (Mo) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Molybdeen (Mo) na ontsluiting"},
                    {"code": "F1140", "version": 2, "name": "Mangaan (Mn) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Mangaan (Mn) na ontsluiting"},
                    {"code": "F1142", "version": 1, "name": "Natrium (Na) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Natrium (Na) na ontsluiting"},
                    {"code": "F1145", "version": 1, "name": "Kalium (K) na ontsl.", "price": 13.38, "currency": "EUR", "external_name": "Kalium (K) na ontsluiting"},
                ],
            },
            {
                "code": "BBB",
                "name": "Grond",
                "tests": [
                    {"code": "F2010", "version": 3, "name": "PAK (10 VROM)", "price": 38.50, "currency": "EUR", "external_name": "PAK (10 van VROM)"},
                    {"code": "F2015", "version": 2, "name": "Minerale olie (GC)", "price": 32.00, "currency": "EUR", "external_name": "Minerale olie (GC)"},
                    {"code": "F2020", "version": 1, "name": "Droge stof", "price": 8.50, "currency": "EUR", "external_name": "Droge stof"},
                    {"code": "F2031", "version": 2, "name": "Zware metalen (NEN)", "price": 45.00, "currency": "EUR", "external_name": "Zware metalen pakket (NEN)"},
                ],
            },
        ],
    })


@app.route("/api/similar-questions", methods=["POST"])
def similar_questions():
    """
    Return mock similar past questions for demo purposes.
    Shows questions from the database that are similar to the current email.
    """
    body = request.get_json(force=True)
    subject = body.get("subject", "")
    # In production this would do semantic search across past emails/tickets

    return jsonify({
        "questions": [
            {
                "id": "TKT-2025-08742",
                "date": "2025-11-14",
                "sender": "M. de Vries — Provincie Utrecht",
                "subject": "Turnaround time for PAH analysis in soil samples",
                "snippet": "Could you inform me how long the PAH analysis for soil samples typically takes? We have 30 samples arriving next week…",
                "similarity": 92,
                "status": "Resolved",
                "response_summary": "Standard TAT 5 working days, rush available at +50% surcharge.",
                "thread": [
                    {"sender": "M. de Vries", "date": "2025-11-14 09:23", "body": "Could you inform me how long the PAH analysis for soil samples typically takes? We have 30 samples arriving next week and need to plan our project timeline accordingly."},
                    {"sender": "ASM Customer Service", "date": "2025-11-14 10:45", "body": "The standard turnaround time for PAH analysis in soil is 5 working days from sample receipt. For urgent projects we offer a rush service at +50% surcharge with 2-day turnaround."},
                    {"sender": "M. de Vries", "date": "2025-11-14 14:10", "body": "Thank you for the quick response. We'll go with the standard 5-day turnaround. Can you confirm the sampling containers we should use?"},
                    {"sender": "ASM Customer Service", "date": "2025-11-15 08:30", "body": "For PAH in soil, please use glass jars (250ml minimum). We can ship pre-labelled containers if needed. Shall I arrange that?"},
                ],
            },
            {
                "id": "TKT-2025-07318",
                "date": "2025-09-03",
                "sender": "J. Bakker — Waternet",
                "subject": "Question about heavy metals analysis methods",
                "snippet": "We need to know which methods you use for heavy metals in water. Specifically, are you accredited for EN-ISO 17294?",
                "similarity": 78,
                "status": "Resolved",
                "response_summary": "Confirmed accreditation for EN-ISO 17294-2 (ICP-MS). Sent method sheet.",
                "thread": [
                    {"sender": "J. Bakker", "date": "2025-09-03 11:00", "body": "We need to know which methods you use for heavy metals in water. Specifically, are you accredited for EN-ISO 17294?"},
                    {"sender": "ASM Customer Service", "date": "2025-09-03 14:15", "body": "Yes, we are accredited for EN-ISO 17294-2 (ICP-MS) for heavy metals in water. I've attached our method sheet and accreditation scope for your reference."},
                ],
            },
            {
                "id": "TKT-2026-00214",
                "date": "2026-01-20",
                "sender": "A. Jansen — Rijkswaterstaat",
                "subject": "Container requirements for water samples",
                "snippet": "What containers should we use for the PFAS water sampling campaign? Do you supply pre-labelled containers?",
                "similarity": 65,
                "status": "Resolved",
                "response_summary": "HDPE 500ml bottles required. Pre-labelled containers shipped on request.",
                "thread": [
                    {"sender": "A. Jansen", "date": "2026-01-20 08:45", "body": "What containers should we use for the PFAS water sampling campaign? Do you supply pre-labelled containers?"},
                    {"sender": "ASM Customer Service", "date": "2026-01-20 10:20", "body": "For PFAS water sampling, HDPE 500ml bottles are required. We do supply pre-labelled containers — how many do you need and where should we ship them?"},
                    {"sender": "A. Jansen", "date": "2026-01-20 13:30", "body": "We need 50 bottles shipped to our Utrecht office. Can you include chain-of-custody forms?"},
                ],
            },
            {
                "id": "TKT-2026-02891",
                "date": "2026-02-28",
                "sender": "P. Smit — Gemeente Amsterdam",
                "subject": "Pricing for asbestos identification batch",
                "snippet": "We have a batch of 25 samples for asbestos identification. Can you provide a volume discount?",
                "similarity": 51,
                "status": "Pending",
                "response_summary": "Quotation CLQ-2026-005102 sent with 10% batch discount.",
            },
        ]
    })


# =============================
# CLO DATA SEARCH
# =============================

@app.route("/api/clo-search", methods=["POST"])
def clo_search():
    """
    Search across all lab data indexes.
    In production, calls agent_core.search_all_indexes().
    For demo, returns mock structured results.
    """
    body = request.get_json(force=True)
    query = body.get("query", "").strip()
    if not query:
        return jsonify({"sections": []})

    def _sanitize_value(value):
        if isinstance(value, dict):
            cleaned = {
                k: _sanitize_value(v)
                for k, v in value.items()
                if not str(k).startswith("@search.")
            }
            return {
                k: v for k, v in cleaned.items()
                if v not in (None, "", [], {})
            }
        if isinstance(value, list):
            cleaned = [_sanitize_value(v) for v in value]
            return [v for v in cleaned if v not in (None, "", [], {})]
        return value

    def _sanitize_sections(payload):
        sections = payload.get("sections", []) if isinstance(payload, dict) else []
        normalized = []
        for section in sections:
            title = section.get("title", "")
            rows = section.get("results", [])
            cleaned_rows = []
            for row in rows:
                if isinstance(row, dict):
                    cleaned_rows.append(_sanitize_value(row))
                else:
                    cleaned_rows.append(row)
            normalized.append({"title": title, "results": cleaned_rows})
        return {"sections": normalized}

    # Try real search if available
    try:
        from agent_core import search_all_indexes
        results = search_all_indexes(query)
        return jsonify(_sanitize_sections(results))
    except (ImportError, Exception):
        pass

    # Fallback mock data
    return jsonify({
        "sections": [
            {
                "title": "Test Portfolio",
                "results": [
                    {"Test Code": "PAH-16", "Name": "PAH 16 EPA", "Matrix": "Soil", "Method": "GC-MS", "Accredited": "Yes", "TAT": "5 days"},
                    {"Test Code": "HM-ICP", "Name": "Heavy Metals ICP-MS", "Matrix": "Water", "Method": "EN-ISO 17294-2", "Accredited": "Yes", "TAT": "3 days"},
                ],
            },
            {
                "title": "Sample Logistics",
                "results": [
                    {"Sample ID": "SMP-2026-001", "Status": "In Transit", "Origin": "Utrecht", "ETA": "2026-03-15", "Container": "Glass Jar 250ml"},
                ],
            },
            {
                "title": "Turnaround Times",
                "results": [
                    {"Test": "PAH-16", "Standard": "5 days", "Rush": "2 days", "Rush Surcharge": "+50%"},
                    {"Test": "HM-ICP", "Standard": "3 days", "Rush": "1 day", "Rush Surcharge": "+75%"},
                ],
            },
            {
                "title": "Containers",
                "results": [
                    {"Code": "HDPE-500", "Name": "HDPE Bottle 500ml", "For": "Water/PFAS", "Preservative": "None"},
                    {"Code": "GLASS-250", "Name": "Glass Jar 250ml", "For": "Soil/PAH", "Preservative": "None"},
                ],
            },
        ]
    })


# =============================
# QUICK ATTACHMENTS API
# =============================

@app.route("/api/quick-attachments", methods=["GET"])
def list_quick_attachments():
    files = sorted(os.listdir(QUICK_ATTACHMENTS_DIR))
    return jsonify({"files": files})

@app.route("/api/quick-attachments/upload", methods=["POST"])
def upload_quick_attachment():
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify({"error": "No file provided"}), 400
    fname = secure_filename(f.filename)
    f.save(os.path.join(QUICK_ATTACHMENTS_DIR, fname))
    return jsonify({"ok": True, "filename": fname})

@app.route("/api/quick-attachments/<filename>", methods=["DELETE"])
def delete_quick_attachment(filename):
    fname = secure_filename(filename)
    fpath = os.path.join(QUICK_ATTACHMENTS_DIR, fname)
    if os.path.isfile(fpath):
        os.remove(fpath)
    return jsonify({"ok": True})

@app.route("/api/quick-attachments/<filename>", methods=["GET"])
def serve_quick_attachment(filename):
    fname = secure_filename(filename)
    fpath = os.path.join(QUICK_ATTACHMENTS_DIR, fname)
    if not os.path.isfile(fpath):
        return jsonify({"error": "Not found"}), 404
    from flask import send_file
    return send_file(fpath, as_attachment=True, download_name=fname)


# =============================
# QUICK OVERVIEW API
# =============================

@app.route("/api/quick-overview", methods=["GET"])
def list_quick_overview():
    files = sorted(f for f in os.listdir(QUICK_OVERVIEW_DIR) if f.lower().endswith('.pdf'))
    return jsonify({"files": files})

@app.route("/api/quick-overview/upload", methods=["POST"])
def upload_quick_overview():
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify({"error": "No file provided"}), 400
    fname = secure_filename(f.filename)
    if not fname.lower().endswith('.pdf'):
        return jsonify({"error": "Only PDF files are accepted"}), 400
    f.save(os.path.join(QUICK_OVERVIEW_DIR, fname))
    return jsonify({"ok": True, "filename": fname})

@app.route("/api/quick-overview/<filename>", methods=["DELETE"])
def delete_quick_overview(filename):
    fname = secure_filename(filename)
    fpath = os.path.join(QUICK_OVERVIEW_DIR, fname)
    if os.path.isfile(fpath):
        os.remove(fpath)
    return jsonify({"ok": True})

@app.route("/api/quick-overview/<filename>", methods=["GET"])
def serve_quick_overview(filename):
    fname = secure_filename(filename)
    fpath = os.path.join(QUICK_OVERVIEW_DIR, fname)
    if not os.path.isfile(fpath):
        return jsonify({"error": "Not found"}), 404
    from flask import send_file
    return send_file(fpath, download_name=fname)


# =============================
# ENTRY POINT
# =============================

if __name__ == "__main__":
    _initialize_runtime(auto_start_poller=True)

    port = int(os.getenv("PORT", "5000"))
    debug = _is_truthy(os.getenv("FLASK_DEBUG", "false"))

    # use_reloader=False prevents Flask from restarting mid-request
    # when watchdog detects changes in unrelated system files
    app.run(host="0.0.0.0", debug=debug, port=port, threaded=True, use_reloader=False)
