"""
Multi-Agent Core for Flask Integration

This module imports from LabDataAgent and provides orchestration for Flask.
All agent logic, prompts, and tools come from LabDataAgent - no duplication.
"""

import sys
from pathlib import Path
from dotenv import load_dotenv

# Resolve workspace root first so package imports are stable for runtime and analysis
_WORKSPACE_ROOT = Path(__file__).parent.parent

# Resolve path to LabDataAgent parent directory
_LAB_DATA_AGENT_DIR = _WORKSPACE_ROOT / "LabDataAgent"

# Load azure.env BEFORE importing LabDataAgent modules
# (they read env vars at import time)
_ENV_FILE = _LAB_DATA_AGENT_DIR / "azure.env"
if _ENV_FILE.exists():
    load_dotenv(_ENV_FILE)
else:
    print(f"Warning: azure.env not found at {_ENV_FILE}")

# Add workspace root to sys.path for package imports
if str(_WORKSPACE_ROOT) not in sys.path:
    sys.path.insert(0, str(_WORKSPACE_ROOT))

# =============================
# IMPORTS FROM LABDATAAGENT
# =============================

# Now we can import through the workspace package path
from LabDataAgent.LabDataAgent.agent import (
    get_client,
    AZURE_MODEL_4,
    AZURE_MODEL_5,
)
from LabDataAgent.LabDataAgent.model_clients import get_available_models

from LabDataAgent.orchestrator import run_orchestrator as _run_orchestrator_internal

# Optional: search_functions for CLO tab
try:
    from LabDataAgent.LabDataAgent.search_functions import (
        search_testportfolio,
        search_sample_logistic,
        search_turnaround_times,
        search_containers,
    )
    _SEARCH_AVAILABLE = True
except ImportError:
    _SEARCH_AVAILABLE = False


# =============================
# WRAPPER FOR CLIENT INTERFACE
# =============================

def build_messages(email_text: str, sender: str = "Customer", subject: str = "(no subject)") -> list:
    """
    Build messages list from email components (client interface).

    Args:
        email_text: Email body text
        sender: Sender name
        subject: Email subject

    Returns:
        List of message dicts for the agent
    """
    user_message = f"From: {sender}\nSubject: {subject}\n\n{email_text}"
    return [{"role": "user", "content": user_message}]


def run_orchestrator(
    email_text: str = None,
    sender: str = "Customer",
    subject: str = "(no subject)",
    model: str = None,
    top_results: int = 1,
    conversation_history: list = None,
    user_signature: str = "",
    on_event=None,
    enable_email_agent: bool = True,
) -> tuple:
    """
    Run multi-agent orchestrator (client interface wrapper).

    This wraps the LabDataAgent orchestrator to match the client's expected interface.

    Args:
        email_text: Email body text
        sender: Sender name
        subject: Email subject
        model: Model deployment to use
        top_results: Number of search results per query
        conversation_history: List of previous replies from frontend
        user_signature: Optional per-user signature to be used by EmailAgent
        on_event: Callback for progress events
        enable_email_agent: Whether to use EmailAgent (always True in multi-agent mode)

    Returns:
        Tuple of (technical_answer, email_response, tool_count, tools_used)
    """
    # Build user question for LabDataAgent (technical data retrieval only)
    user_question = (
        f"---\n{email_text}\n---\n\n"
        "Analyze this customer email and use the available tools to look up ALL technical details mentioned.\n\n"
        "CRITICAL RULE - ENGLISH ONLY DATABASE:\n"
        "The database contains ONLY English parameter names. Searching with Dutch/German/French words will return EMPTY results.\n"
        "BEFORE calling any search tool, you MUST translate ALL parameter names to English.\n\n"
        "WORKFLOW:\n"
        "1. Identify all parameters mentioned in the email\n"
        "2. Translate each parameter to English\n"
        "3. Search using ONLY English terms\n"
        "4. Provide a complete technical answer with all data retrieved."
    )

    # Build full email context for EmailAgent (includes sender + subject + body)
    # This format works with both hardcoded demo data and real email API integration
    original_email_full = f"From: {sender}\nSubject: {subject}\n\n{email_text}"

    # Build messages history (empty for fresh conversation)
    messages_history = []

    # Call the internal orchestrator
    return _run_orchestrator_internal(
        user_question=user_question,
        messages_history=messages_history,
        model=model,
        top_results=top_results,
        conversation_history=conversation_history,
        user_signature=user_signature,
        on_event=on_event,
        original_email=original_email_full,  # Pass full email context for EmailAgent
    )


def search_all_indexes(query: str, top: int = 3) -> dict:
    """
    Search across all 4 lab data indexes and return structured results.
    Used by the CLO Data tab in the frontend.
    """
    if not _SEARCH_AVAILABLE:
        return {"sections": []}

    sections = []

    try:
        results = search_testportfolio(query, top)
        if results:
            sections.append({"title": "Test Portfolio", "results": results})
    except Exception:
        pass

    try:
        results = search_sample_logistic(query, top)
        if results:
            sections.append({"title": "Sample Logistics", "results": results})
    except Exception:
        pass

    try:
        results = search_turnaround_times(query, top)
        if results:
            sections.append({"title": "Turnaround Times", "results": results})
    except Exception:
        pass

    try:
        results = search_containers(query, top)
        if results:
            sections.append({"title": "Containers", "results": results})
    except Exception:
        pass

    return {"sections": sections}
