"""
Microsoft Entra ID (Azure AD) authentication via MSAL.

Provides authorization-code-flow login, token caching, and silent refresh
for delegated Microsoft Graph access to a shared mailbox.
"""

import os
import logging

import msal

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Configuration — all values come from environment / azure.env
# ---------------------------------------------------------------------------

ENTRA_CLIENT_ID = os.getenv("ENTRA_CLIENT_ID", "")
ENTRA_TENANT_ID = os.getenv("ENTRA_TENANT_ID", "")
ENTRA_CLIENT_SECRET = os.getenv("ENTRA_CLIENT_SECRET", "")
ENTRA_REDIRECT_URI = os.getenv("ENTRA_REDIRECT_URI", "http://localhost:5000/getAToken")
SHARED_MAILBOX = os.getenv("SHARED_MAILBOX", "")
GRAPH_SCOPES = [
    "Mail.Read.Shared",
    "Mail.Send.Shared",
    "User.Read",
]

AUTHORITY = f"https://login.microsoftonline.com/{ENTRA_TENANT_ID}" if ENTRA_TENANT_ID else ""

# ---------------------------------------------------------------------------
# Startup validation
# ---------------------------------------------------------------------------

_MISSING: list[str] = []
for _name, _val in [
    ("ENTRA_CLIENT_ID", ENTRA_CLIENT_ID),
    ("ENTRA_TENANT_ID", ENTRA_TENANT_ID),
    ("ENTRA_CLIENT_SECRET", ENTRA_CLIENT_SECRET),
    ("SHARED_MAILBOX", SHARED_MAILBOX),
]:
    if not _val:
        _MISSING.append(_name)

if _MISSING:
    logger.warning(
        "Entra ID config incomplete (missing: %s). "
        "Graph-based mailbox features will be disabled.",
        ", ".join(_MISSING),
    )

ENTRA_CONFIGURED = len(_MISSING) == 0

# ---------------------------------------------------------------------------
# MSAL confidential client (singleton, serialisable token cache)
# ---------------------------------------------------------------------------

_token_cache = msal.SerializableTokenCache()
_TOKEN_CACHE_FILE = os.path.join(os.path.dirname(__file__), ".token_cache.bin")


def _load_cache() -> msal.SerializableTokenCache:
    if os.path.exists(_TOKEN_CACHE_FILE):
        _token_cache.deserialize(open(_TOKEN_CACHE_FILE, "r").read())
    return _token_cache


def _save_cache() -> None:
    if _token_cache.has_state_changed:
        with open(_TOKEN_CACHE_FILE, "w") as f:
            f.write(_token_cache.serialize())


def _build_msal_app(
    cache: msal.SerializableTokenCache | None = None,
) -> msal.ConfidentialClientApplication:
    return msal.ConfidentialClientApplication(
        ENTRA_CLIENT_ID,
        authority=AUTHORITY,
        client_credential=ENTRA_CLIENT_SECRET,
        token_cache=cache,
    )


def get_msal_app() -> msal.ConfidentialClientApplication:
    """Return the singleton MSAL confidential-client app with a loaded cache."""
    cache = _load_cache()
    return _build_msal_app(cache)


# ---------------------------------------------------------------------------
# Auth-code flow helpers
# ---------------------------------------------------------------------------


def get_auth_url(state: str | None = None) -> str:
    """Build the Entra sign-in URL that redirects to ENTRA_REDIRECT_URI."""
    app = get_msal_app()
    flow = app.initiate_auth_code_flow(
        scopes=GRAPH_SCOPES,
        redirect_uri=ENTRA_REDIRECT_URI,
        state=state,
    )
    # Store the flow object so we can complete it later
    _active_flows[flow.get("state", state or "")] = flow
    return flow["auth_uri"]


# Temporary store for in-flight auth-code flows (keyed by state).
_active_flows: dict[str, dict] = {}


def complete_auth_flow(query_params: dict) -> dict | None:
    """
    Complete the authorization-code flow after redirect.

    Args:
        query_params: The query string parameters from the redirect (code, state, etc.)

    Returns:
        Token result dict with 'access_token', 'id_token_claims', etc.
        or None on failure.
    """
    state = query_params.get("state", "")
    flow = _active_flows.pop(state, None)
    if not flow:
        logger.error("No matching auth flow for state=%s", state)
        return None

    app = get_msal_app()
    result = app.acquire_token_by_auth_code_flow(flow, query_params)
    _save_cache()

    if "access_token" in result:
        return result

    logger.error("Token acquisition failed: %s", result.get("error_description", result))
    return None


def acquire_token_silent(account: dict) -> dict | None:
    """
    Silently acquire a fresh token using cached refresh tokens.

    Args:
        account: MSAL account object (from token cache).

    Returns:
        Token result dict or None.
    """
    app = get_msal_app()
    result = app.acquire_token_silent(GRAPH_SCOPES, account=account)
    _save_cache()

    if result and "access_token" in result:
        return result
    return None


def get_accounts() -> list[dict]:
    """Return all cached MSAL accounts."""
    app = get_msal_app()
    return app.get_accounts()


def remove_account(account: dict) -> None:
    """Remove a cached account (logout)."""
    app = get_msal_app()
    app.remove_account(account)
    _save_cache()
