"""
Multi-Agent Orchestrator using LangGraph

Coordinates LabDataAgent → EmailAgent pipeline:
1. LabDataAgent: Searches 4 database tables for technical data
2. EmailAgent: Formats technical answer as professional email
"""

from typing import TypedDict
from langgraph.graph import StateGraph, END

# Import agents
from LabDataAgent.LabDataAgent.agent import run_agent, SYSTEM_PROMPT, AZURE_MODEL_4
from LabDataAgent.EmailAgent.agent import run_email_agent_direct


# =============================
# STATE DEFINITION
# =============================

class AgentState(TypedDict):
    """State passed between agent nodes"""
    # Input fields
    user_question: str
    messages_history: list
    model: str
    top_results: int
    conversation_history: list
    on_event: object  # Callback function for progress events
    original_email: str  # Original customer email (for EmailAgent)
    user_signature: str  # Optional per-user signature for generated drafts

    # Output fields
    technical_answer: str
    email_response: str
    tool_call_count: int
    tools_used: list


# =============================
# AGENT NODES
# =============================

def lab_data_node(state: AgentState):
    """
    Node 1: LabDataAgent
    Searches 4 database tables and returns technical answer
    """
    on_event = state.get("on_event")

    def emit(event: dict):
        if on_event:
            on_event(event)

    # Track tools used
    tools_used = []

    def track_event(event):
        if event.get("type") == "tool_start":
            tools_used.append(event.get("name", ""))
        emit(event)

    # Build messages for LabDataAgent
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend(state["messages_history"])
    messages.append({"role": "user", "content": state["user_question"]})

    emit({"type": "agent_start", "agent": "LabDataAgent"})

    # Run LabDataAgent with metadata
    technical_answer, tool_count = run_agent(
        messages,
        max_tool_calls=35,
        model=state["model"],
        top_results=state.get("top_results", 1),
        return_metadata=True,
        on_event=track_event
    )

    emit({"type": "agent_complete", "agent": "LabDataAgent", "tool_count": tool_count})

    return {
        "technical_answer": technical_answer,
        "tool_call_count": tool_count,
        "tools_used": tools_used
    }


def email_node(state: AgentState):
    """
    Node 2: EmailAgent
    Formats technical answer as professional email using conversation history
    """
    on_event = state.get("on_event")

    def emit(event: dict):
        if on_event:
            on_event(event)

    # Get data being passed to EmailAgent
    technical_answer = state["technical_answer"]
    original_email = state.get("original_email", "")
    conversation_history = state.get("conversation_history", [])
    user_signature = state.get("user_signature", "")

    # Emit handoff event showing what's being passed to EmailAgent
    emit({
        "type": "agent_handoff",
        "from_agent": "LabDataAgent",
        "to_agent": "EmailAgent",
        "data": {
            "technical_answer": technical_answer,
            "original_email": original_email,
            "conversation_history": conversation_history,
        }
    })

    emit({"type": "agent_start", "agent": "EmailAgent"})

    # Run EmailAgent direct mode (no tools, conversation_history passed directly)
    # Pass original_email (customer's email) instead of user_question (which has LabDataAgent instructions)
    # Pass same model as LabDataAgent used
    email_response = run_email_agent_direct(
        technical_answer=technical_answer,
        original_email=original_email,
        conversation_history=conversation_history,
        user_signature=user_signature,
        model=state.get("model")
    )

    emit({"type": "agent_complete", "agent": "EmailAgent"})

    return {"email_response": email_response}


# =============================
# INTELLIGENT ROUTING
# =============================

def should_format_as_email(state: AgentState) -> str:
    """
    Decide if email formatting is needed based on tool usage.

    Logic:
    - If LabDataAgent used ≥2 tools → Has technical data → Format as email
    - If LabDataAgent used <2 tools → Just greeting/clarification → Skip email

    Returns:
        "format_email": Route to EmailAgent
        "skip_email": Skip EmailAgent, return technical answer directly
    """
    tool_count = state.get("tool_call_count", 0)

    if tool_count >= 2:
        return "format_email"  # Has technical data
    else:
        # Emit skip event
        on_event = state.get("on_event")
        if on_event:
            on_event({"type": "agent_skipped", "agent": "EmailAgent", "reason": f"tool_count={tool_count} < 2"})
        return "skip_email"    # Simple response, no email needed


# =============================
# LANGGRAPH WORKFLOW
# =============================

workflow = StateGraph(AgentState)
workflow.add_node("lab_data", lab_data_node)
workflow.add_node("email", email_node)

# Conditional routing based on tool usage
workflow.add_conditional_edges(
    "lab_data",
    should_format_as_email,
    {
        "format_email": "email",  # ≥2 tools → format as email
        "skip_email": END         # <2 tools → skip email
    }
)

workflow.add_edge("email", END)
workflow.set_entry_point("lab_data")

# Compile graph
graph_app = workflow.compile()


# =============================
# MAIN ORCHESTRATOR FUNCTION
# =============================

def run_orchestrator(
    user_question: str,
    messages_history: list,
    model: str = None,
    top_results: int = 1,
    conversation_history: list = None,
    user_signature: str = "",
    on_event=None,
    original_email: str = "",
) -> tuple:
    """
    Run LangGraph multi-agent orchestrator with intelligent routing.

    Args:
        user_question: Current user question (for LabDataAgent with instructions)
        messages_history: Full conversation history
        model: Model deployment to use
        top_results: Number of search results per query
        conversation_history: List of previous replies from frontend (for EmailAgent)
        user_signature: Optional signature text to use instead of default sign-off
        on_event: Callback for progress events. Receives dict with 'type' key.
                  Types: 'agent_start', 'agent_complete', 'agent_skipped',
                         'tool_start', 'tool_end', 'limit_warning'
        original_email: Original customer email text (for EmailAgent)

    Returns:
        Tuple of (technical_answer, email_response, tool_count, tools_used)
    """
    if model is None:
        model = AZURE_MODEL_4
    if conversation_history is None:
        conversation_history = []

    result = graph_app.invoke({
        "user_question": user_question,
        "messages_history": messages_history,
        "model": model,
        "top_results": top_results,
        "conversation_history": conversation_history,
        "user_signature": user_signature,
        "on_event": on_event,
        "original_email": original_email,
        # Initialize output fields
        "technical_answer": "",
        "email_response": "",
        "tool_call_count": 0,
        "tools_used": []
    })

    technical_answer = result["technical_answer"]
    # If email was skipped, email_response will be empty - use technical_answer
    email_response = result.get("email_response") or technical_answer
    tool_count = result.get("tool_call_count", 0)
    tools_used = result.get("tools_used", [])

    return technical_answer, email_response, tool_count, tools_used
