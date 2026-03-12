"""
Microsoft Graph mailbox service.

Centralises all Graph API calls for reading, sending, and moving mail
in the shared mailbox.  This module never touches Flask or UI concerns.
"""

import logging
import os
from datetime import datetime, timezone

import requests

logger = logging.getLogger(__name__)

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
SHARED_MAILBOX = os.getenv("SHARED_MAILBOX", "")
MONITOR_FOLDER_NAME = os.getenv("MONITOR_FOLDER_NAME", "Inbox")
PROCESSED_FOLDER_NAME = os.getenv("PROCESSED_FOLDER_NAME", "Processed")
SEND_IMMEDIATELY = os.getenv("SEND_IMMEDIATELY", "true").lower() == "true"


# ---------------------------------------------------------------------------
# Low-level HTTP helper
# ---------------------------------------------------------------------------

def _headers(access_token: str) -> dict:
    return {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }


def _graph_get(url: str, token: str, params: dict | None = None) -> dict:
    r = requests.get(url, headers=_headers(token), params=params, timeout=30)
    r.raise_for_status()
    return r.json()


def _graph_post(url: str, token: str, body: dict | None = None) -> dict:
    r = requests.post(url, headers=_headers(token), json=body, timeout=30)
    r.raise_for_status()
    return r.json() if r.content else {}


# ---------------------------------------------------------------------------
# Shared-mailbox base URL
# ---------------------------------------------------------------------------

def _mailbox_url(path: str = "") -> str:
    """Build a Graph URL targeting the shared mailbox."""
    return f"{GRAPH_BASE}/users/{SHARED_MAILBOX}{path}"


# ---------------------------------------------------------------------------
# Validation (Phase 3)
# ---------------------------------------------------------------------------

def validate_mailbox_access(access_token: str) -> dict:
    """
    Validate that the authenticated user can access the shared mailbox.

    Returns a dict:
        ok              (bool)  - overall pass/fail
        can_read        (bool)  - can read the monitor folder
        monitor_folder_id (str|None)  - folder id for the monitored folder
        processed_folder_id (str|None)  - folder id if found
        errors          (list[str])     - human-readable problems
    """
    result = {
        "ok": False,
        "can_read": False,
        "monitor_folder_id": None,
        "processed_folder_id": None,
        "errors": [],
    }

    # 1. Resolve the monitor folder
    monitor_path = "/mailFolders/Inbox"  # well-known name shortcut
    if MONITOR_FOLDER_NAME.lower() != "inbox":
        # Custom folder — look up by displayName
        try:
            folders = _graph_get(
                _mailbox_url("/mailFolders"),
                access_token,
                params={"$filter": f"displayName eq '{MONITOR_FOLDER_NAME}'"},
            )
            items = folders.get("value", [])
            if items:
                result["monitor_folder_id"] = items[0]["id"]
                monitor_path = f"/mailFolders/{items[0]['id']}"
            else:
                result["errors"].append(
                    f"Monitor folder '{MONITOR_FOLDER_NAME}' not found in shared mailbox '{SHARED_MAILBOX}'."
                )
                return result
        except requests.HTTPError as exc:
            result["errors"].append(f"Failed to look up monitor folder: {exc}")
            return result

    # 2. Try to read a single message from the monitor folder
    try:
        _graph_get(
            _mailbox_url(f"{monitor_path}/messages"),
            access_token,
            params={"$top": "1", "$select": "id"},
        )
        result["can_read"] = True
    except requests.HTTPError as exc:
        status = exc.response.status_code if exc.response is not None else 0
        if status == 403:
            result["errors"].append(
                f"Access denied reading shared mailbox '{SHARED_MAILBOX}'. "
                "Check Mail.Read.Shared permission and Exchange mailbox delegation."
            )
        else:
            result["errors"].append(f"Failed to read shared mailbox: {exc}")
        return result

    # 3. Look for the Processed folder
    try:
        folders = _graph_get(
            _mailbox_url("/mailFolders"),
            access_token,
            params={"$filter": f"displayName eq '{PROCESSED_FOLDER_NAME}'"},
        )
        items = folders.get("value", [])
        if items:
            result["processed_folder_id"] = items[0]["id"]
        else:
            result["errors"].append(
                f"Folder '{PROCESSED_FOLDER_NAME}' not found in shared mailbox '{SHARED_MAILBOX}'."
            )
    except requests.HTTPError as exc:
        result["errors"].append(f"Failed to list mailbox folders: {exc}")

    result["ok"] = result["can_read"] and result["processed_folder_id"] is not None
    return result


# ---------------------------------------------------------------------------
# Read messages
# ---------------------------------------------------------------------------

def list_inbox_messages(
    access_token: str,
    top: int = 25,
    skip: int = 0,
    since: str | None = None,
    monitor_folder_id: str | None = None,
) -> list[dict]:
    """
    Return messages from the monitored folder in the shared mailbox, newest first.

    Args:
        since: ISO-8601 datetime string; only messages received after this are returned.
        monitor_folder_id: Graph folder ID to read from. If None, uses the
                           well-known Inbox or resolves MONITOR_FOLDER_NAME.
    """
    params: dict = {
        "$top": str(top),
        "$skip": str(skip),
        "$orderby": "receivedDateTime desc",
        "$select": "id,conversationId,subject,from,receivedDateTime,isRead,body,bodyPreview,hasAttachments",
    }
    if since:
        params["$filter"] = f"receivedDateTime ge {since}"

    if monitor_folder_id:
        folder_path = f"/mailFolders/{monitor_folder_id}"
    else:
        folder_path = "/mailFolders/Inbox"

    url = _mailbox_url(f"{folder_path}/messages")
    print(f"[GRAPH] list_inbox_messages URL: {url}", flush=True)
    print(f"[GRAPH] list_inbox_messages params: {params}", flush=True)

    data = _graph_get(url, access_token, params=params)

    count = len(data.get("value", []))
    print(f"[GRAPH] list_inbox_messages returned {count} message(s)", flush=True)
    if count == 0:
        # Print raw keys to see if there's an error or unexpected structure
        print(f"[GRAPH] Response keys: {list(data.keys())}", flush=True)

    return data.get("value", [])


def get_message(access_token: str, message_id: str) -> dict:
    """Fetch a single message by ID (full body + attachments metadata)."""
    return _graph_get(
        _mailbox_url(f"/messages/{message_id}"),
        access_token,
        params={"$select": "id,conversationId,subject,from,toRecipients,ccRecipients,"
                           "receivedDateTime,body,bodyPreview,hasAttachments,internetMessageHeaders"},
    )


def get_conversation_messages(access_token: str, conversation_id: str) -> list[dict]:
    """Return all messages in a conversation thread, oldest first."""
    params: dict = {
        "$filter": f"conversationId eq '{conversation_id}'",
        "$orderby": "receivedDateTime asc",
        "$select": "id,conversationId,subject,from,receivedDateTime,body,bodyPreview",
        "$top": "50",
    }
    data = _graph_get(
        _mailbox_url("/messages"),
        access_token,
        params=params,
    )
    return data.get("value", [])


def get_attachments(access_token: str, message_id: str) -> list[dict]:
    """Return attachments for a message."""
    data = _graph_get(
        _mailbox_url(f"/messages/{message_id}/attachments"),
        access_token,
    )
    return data.get("value", [])


# ---------------------------------------------------------------------------
# Normalise a Graph message into the app's internal format
# ---------------------------------------------------------------------------

def normalize_message(msg: dict) -> dict:
    """
    Convert a Graph message object into the app's email dict format.

    The result matches the schema used by _parse_email_file() in web_app.py:
        sender, email, subject, body, html_body, attachments,
        message_id, thread_id, in_reply_to, date, graph_id
    """
    from_field = msg.get("from", {}).get("emailAddress", {})
    body_obj = msg.get("body", {})
    body_type = body_obj.get("contentType", "text")
    content = body_obj.get("content", "")

    # Extract internet message headers for threading
    headers = {
        h["name"]: h["value"]
        for h in msg.get("internetMessageHeaders", [])
    } if msg.get("internetMessageHeaders") else {}

    message_id = headers.get("Message-ID", "").strip("<>")
    in_reply_to = headers.get("In-Reply-To", "").strip("<>")

    import re
    html_content = content if body_type == "html" else ""
    plain_content = content if body_type == "text" else ""
    # Always provide a plain-text body (strip HTML tags if only HTML is available)
    if not plain_content and html_content:
        plain_content = re.sub(r'<[^>]+>', ' ', html_content)
        plain_content = plain_content.replace('&nbsp;', ' ')
        plain_content = re.sub(r'\s+', ' ', plain_content).strip()

    return {
        "sender": from_field.get("name", "Unknown"),
        "email": from_field.get("address", ""),
        "subject": msg.get("subject", "(no subject)"),
        "body": plain_content,
        "html_body": html_content,
        "attachments": [],  # loaded separately if needed
        "message_id": message_id,
        "thread_id": msg.get("conversationId", ""),
        "in_reply_to": in_reply_to,
        "date": msg.get("receivedDateTime", ""),
        "graph_id": msg.get("id", ""),
        "has_attachments": msg.get("hasAttachments", False),
        "is_read": msg.get("isRead", False),
    }


# ---------------------------------------------------------------------------
# Send email from shared mailbox
# ---------------------------------------------------------------------------

def send_mail(
    access_token: str,
    to: list[str],
    subject: str,
    body_html: str,
    cc: list[str] | None = None,
    reply_to_message_id: str | None = None,
) -> dict:
    """
    Send (or create draft of) an email from the shared mailbox.

    Args:
        to: List of recipient email addresses.
        subject: Email subject.
        body_html: HTML body content.
        cc: Optional CC list.
        reply_to_message_id: If set, sends as a reply to this message.

    Returns:
        dict with 'ok', 'message_id', 'error'.
    """
    message = {
        "subject": subject,
        "body": {"contentType": "html", "content": body_html},
        "toRecipients": [{"emailAddress": {"address": a}} for a in to],
        "from": {"emailAddress": {"address": SHARED_MAILBOX}},
    }
    if cc:
        message["ccRecipients"] = [{"emailAddress": {"address": a}} for a in cc]

    try:
        # Use /me/sendMail with "from" set to shared mailbox (Mail.Send.Shared delegated).
        # Creating drafts via /users/{mailbox}/messages requires Mail.ReadWrite.Shared,
        # so we always send directly regardless of SEND_IMMEDIATELY.
        url = f"{GRAPH_BASE}/me/sendMail"
        r = requests.post(
            url,
            headers=_headers(access_token),
            json={"message": message, "saveToSentItems": True},
            timeout=30,
        )
        r.raise_for_status()
        return {"ok": True, "message_id": None}
    except requests.HTTPError as exc:
        error_body = ""
        if exc.response is not None:
            try:
                error_body = exc.response.json().get("error", {}).get("message", str(exc))
            except Exception:
                error_body = exc.response.text[:300]
        return {"ok": False, "error": error_body or str(exc)}


# ---------------------------------------------------------------------------
# Move message to Processed folder
# ---------------------------------------------------------------------------

def move_to_processed(access_token: str, message_id: str, processed_folder_id: str) -> dict:
    """
    Move a message into the Processed folder.

    Returns:
        dict with 'ok' and optional 'error'.
    """
    url = _mailbox_url(f"/messages/{message_id}/move")
    try:
        r = requests.post(
            url,
            headers=_headers(access_token),
            json={"destinationId": processed_folder_id},
            timeout=30,
        )
        r.raise_for_status()
        return {"ok": True}
    except requests.HTTPError as exc:
        error_body = ""
        if exc.response is not None:
            try:
                error_body = exc.response.json().get("error", {}).get("message", str(exc))
            except Exception:
                error_body = exc.response.text[:300]
        return {"ok": False, "error": error_body or str(exc)}
