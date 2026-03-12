"""
Durable message state — lightweight SQLite store for tracking imported emails.

Prevents duplicates across restarts and tracks the lifecycle of each message:
import → draft generation → send → move to Processed.
"""

import os
import sqlite3
import threading
from datetime import datetime, timezone

_DB_PATH = os.path.join(os.path.dirname(__file__), "message_state.db")
_local = threading.local()


def _conn() -> sqlite3.Connection:
    """Return a thread-local SQLite connection."""
    if not hasattr(_local, "conn") or _local.conn is None:
        _local.conn = sqlite3.connect(_DB_PATH, check_same_thread=False)
        _local.conn.row_factory = sqlite3.Row
        _local.conn.execute("PRAGMA journal_mode=WAL")
    return _local.conn


def init_db() -> None:
    """Create the messages table if it doesn't exist."""
    conn = _conn()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            graph_id            TEXT PRIMARY KEY,
            conversation_id     TEXT,
            subject             TEXT,
            sender_name         TEXT,
            sender_email        TEXT,
            received_at         TEXT,
            imported_at         TEXT,
            draft_status        TEXT DEFAULT 'pending',
            draft_content       TEXT,
            draft_technical     TEXT,
            tokens_used         INTEGER,
            input_tokens        INTEGER,
            output_tokens       INTEGER,
            estimated_cost      REAL,
            send_status         TEXT DEFAULT 'none',
            processed_status    TEXT DEFAULT 'none',
            last_error          TEXT,
            updated_at          TEXT
        )
    """)
    # Migrate existing tables: add token columns if missing
    try:
        conn.execute("ALTER TABLE messages ADD COLUMN tokens_used INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE messages ADD COLUMN input_tokens INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE messages ADD COLUMN output_tokens INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE messages ADD COLUMN estimated_cost REAL")
    except Exception:
        pass
    conn.commit()


def is_seen(graph_id: str) -> bool:
    """Check whether a message has already been imported."""
    row = _conn().execute(
        "SELECT 1 FROM messages WHERE graph_id = ?", (graph_id,)
    ).fetchone()
    return row is not None


def mark_imported(
    graph_id: str,
    conversation_id: str,
    subject: str,
    sender_name: str,
    sender_email: str,
    received_at: str,
) -> None:
    """Record a newly imported message."""
    now = datetime.now(timezone.utc).isoformat()
    _conn().execute(
        """
        INSERT OR IGNORE INTO messages
            (graph_id, conversation_id, subject, sender_name, sender_email,
             received_at, imported_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (graph_id, conversation_id, subject, sender_name, sender_email,
         received_at, now, now),
    )
    _conn().commit()


def update_draft_status(graph_id: str, status: str, content: str = "", technical: str = "", error: str = "",
                        tokens_used: int = None, input_tokens: int = None,
                        output_tokens: int = None, estimated_cost: float = None) -> None:
    """Update the draft generation status for a message."""
    now = datetime.now(timezone.utc).isoformat()
    _conn().execute(
        """
        UPDATE messages
        SET draft_status = ?, draft_content = ?, draft_technical = ?,
            tokens_used = ?, input_tokens = ?, output_tokens = ?, estimated_cost = ?,
            last_error = ?, updated_at = ?
        WHERE graph_id = ?
        """,
        (status, content, technical, tokens_used, input_tokens, output_tokens, estimated_cost,
         error, now, graph_id),
    )
    _conn().commit()


def update_send_status(graph_id: str, status: str, error: str = "") -> None:
    """Update the send status for a message."""
    now = datetime.now(timezone.utc).isoformat()
    _conn().execute(
        """UPDATE messages SET send_status = ?, last_error = ?, updated_at = ? WHERE graph_id = ?""",
        (status, error, now, graph_id),
    )
    _conn().commit()


def update_processed_status(graph_id: str, status: str, error: str = "") -> None:
    """Update the move-to-Processed status for a message."""
    now = datetime.now(timezone.utc).isoformat()
    _conn().execute(
        """UPDATE messages SET processed_status = ?, last_error = ?, updated_at = ? WHERE graph_id = ?""",
        (status, error, now, graph_id),
    )
    _conn().commit()


def get_message_state(graph_id: str) -> dict | None:
    """Return the full state row for a message, or None."""
    row = _conn().execute(
        "SELECT * FROM messages WHERE graph_id = ?", (graph_id,)
    ).fetchone()
    return dict(row) if row else None


def get_all_messages() -> list[dict]:
    """Return all tracked messages, newest first."""
    rows = _conn().execute(
        "SELECT * FROM messages ORDER BY imported_at DESC"
    ).fetchall()
    return [dict(r) for r in rows]


def get_pending_drafts() -> list[dict]:
    """Return messages that need draft generation."""
    rows = _conn().execute(
        "SELECT * FROM messages WHERE draft_status = 'pending' ORDER BY imported_at ASC"
    ).fetchall()
    return [dict(r) for r in rows]
