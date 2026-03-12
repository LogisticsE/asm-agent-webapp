# 🧪 Eurofins Lab Data Agent

A multi-agent AI system that searches laboratory databases and formats professional email responses.

## 💡 Why Multi-Agent Architecture?

This system uses a **separation of concerns** design where each agent focuses on a specific task:

| Single Agent (❌ Problem) | Multi-Agent (✅ Solution) |
|---------------------------|---------------------------|
| One agent handles everything | Each agent has a focused goal |
| Overwhelmed with complex prompts | Simple, specialized prompts |
| Mixing search + formatting logic | Clean separation of responsibilities |
| Harder to debug and maintain | Easy to test and improve individually |
| Performance degrades with scope | Each agent optimized for its task |

### How It Works

```
┌─────────────────────────────────────────────────────────────────┐
│  LabDataAgent                    │  EmailAgent                  │
│  ─────────────                   │  ──────────                  │
│  🎯 GOAL: Search & retrieve      │  🎯 GOAL: Format emails      │
│                                  │                              │
│  ✓ Focus: Database queries       │  ✓ Focus: Email styling      │
│  ✓ Tools: Collection of search   │  ✓ Tools: Collection of      │
│           tools that power       │           email tools that   │
│           database lookups       │           power formatting   │
│  ✓ Output: Technical answer      │  ✓ Output: Professional email│
│                                  │                              │
│  ✗ NOT responsible for:         │  ✗ NOT responsible for:      │
│    - Email formatting            │    - Database searches       │
│    - Tone matching               │    - Technical accuracy      │
│    - Thread history              │    - Tool call decisions     │
└─────────────────────────────────────────────────────────────────┘
```

**Benefits:**
- **LabDataAgent** focuses 100% on accurate database retrieval without worrying about email formatting
- **EmailAgent** focuses 100% on professional email formatting without complex search logic
- Each agent has a smaller, focused prompt → better performance and reliability
- Easy to update one agent without affecting the other
- Can reuse agents independently (e.g., use LabDataAgent in an API without email formatting)

## Features

- **LabDataAgent**: Searches 4 database tables for technical lab data (test codes, containers, TAT, detection limits)
- **EmailAgent**: Formats professional customer service emails with language detection and tone matching
- **LangGraph Orchestration**: Intelligent routing - only formats emails when technical data is present (≥2 tool calls)
- **Flask + React UI**: Modern web interface with real-time SSE streaming (see `demo/` folder)
- **Multi-Language Support**: Auto-detects customer language (Dutch/German/English) and responds accordingly
- **Conversation History**: EmailAgent receives previous replies from frontend for context-aware responses

## 📋 Prerequisites

- Python 3.8 or higher
- Azure OpenAI API access
- Azure AI Search service with indexed lab data

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd LabDataAgent
```

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Set Up Environment Variables

Create two environment files in the project root:

#### `azure.env`
```env
AZURE_OPENAI_ENDPOINT=https://your-openai-endpoint.openai.azure.com/
AZURE_OPENAI_API_KEY=your-api-key-here
AZURE_OPENAI_MODEL=gpt-4o
```

```

### 4. Run the Application

```bash
cd demo
python web_app.py
```
Open browser at `http://localhost:5000`

## 📦 Project Structure

```
LabDataAgent/
├── orchestrator.py             # LangGraph multi-agent orchestrator
├── azure.env                   # Azure credentials (create this)
├── requirements.txt            # Dependencies (includes langgraph)
├── README.md                   # This file
│
├── LabDataAgent/               # LabDataAgent module
│   ├── __init__.py             # Module exports
│   ├── agent.py                # Agent logic, SYSTEM_PROMPT, run_agent()
│   ├── search_functions.py     # Azure AI Search & lookup functions
│   └── tools_schema.py         # Collection of search tools
│
├── EmailAgent/                 # EmailAgent module
│   ├── agent.py                # EmailAgent - formats emails with language detection
│   ├── tools.py                # Database tools (kept for future use)
│   └── tools_schema.py         # Tool schemas (kept for future use)
│
└── ../demo/                    # Flask + React Demo App
    ├── web_app.py              # Flask server
    ├── agent_core.py           # Bridge to LabDataAgent
    └── static/app.jsx          # React frontend
```

### Module Organization

The project follows a **clean separation** pattern where:
- **`demo/web_app.py`**: Flask API server for the React frontend
- **`demo/agent_core.py`**: Bridge that imports from LabDataAgent
- **`LabDataAgent/`**: Contains all LabDataAgent logic (can be imported independently)
- **`EmailAgent/`**: Contains EmailAgent logic for email formatting
- **`orchestrator.py`**: Coordinates both agents using LangGraph
## 🏗️ System Architecture

### Multi-Agent Architecture

```
User Question
    ↓
┌───────────────────────────────────────────────────────────────┐
│ LangGraph Orchestrator (orchestrator.py)                      │
│                                                               │
│   ┌─────────────────────────────────────────────────────┐    │
│   │ NODE 1: LabDataAgent (lab_data_node)                │    │
│   │   • Powered by collection of search tools           │    │
│   │   • Searches database tables for technical data     │    │
│   │   • Returns technical_answer + tool_call_count      │    │
│   │   • Streams tool execution via SSE events            │    │
│   └─────────────────────────────────────────────────────┘    │
│                          ↓                                    │
│   ┌─────────────────────────────────────────────────────┐    │
│   │ CONDITIONAL ROUTING: should_format_as_email()       │    │
│   │   • tool_call_count ≥ 2 → "format_email"            │    │
│   │   • tool_call_count < 2 → "skip_email" (END)        │    │
│   └─────────────────────────────────────────────────────┘    │
│                          ↓                                    │
│   ┌─────────────────────────────────────────────────────┐    │
│   │ NODE 2: EmailAgent (email_node)                     │    │
│   │   • Powered by collection of email tools            │    │
│   │   • Receives conversation history from frontend     │    │
│   │   • Formats technical answer as professional email  │    │
│   │   • Matches tone/style from previous staff messages │    │
│   └─────────────────────────────────────────────────────┘    │
│                          ↓                                    │
│                   Return email_response                       │
└───────────────────────────────────────────────────────────────┘
```

**Intelligent Routing**: EmailAgent only runs when LabDataAgent used ≥2 tools (indicating technical data was retrieved)

### Agent Details

| Agent | Tools | Memory | Purpose |
|-------|-------|--------|---------|
| **LabDataAgent** | Collection of search tools | Chat history (Flask session) | Search lab database tables |
| **EmailAgent** | Collection of email tools | None (stateless) | Format email with conversation history |

### Tool Collections

Each agent is powered by its own collection of specialized tools:

**LabDataAgent Tools** (search & lookup):
- Database search tools for test portfolios, containers, turnaround times
- Lookup tools for exact code matching
- Schema tools for understanding database structure

**EmailAgent Tools** (email context):
- Conversation history passed from frontend (previous replies)
- Thread context for understanding previous interactions
- Database tools available for future email API integration

---

## 🔌 Standalone Usage

### Using LabDataAgent Only (No UI)

```python
from LabDataAgent import run_agent, SYSTEM_PROMPT

# Build messages
messages = [
    {"role": "system", "content": SYSTEM_PROMPT},
    {"role": "user", "content": "What bottles for iron in soil?"}
]

# Run LabDataAgent
answer, tool_count, tools_used = run_agent(
    messages,
    max_tool_calls=35,
    model="your-gpt-model",
    top_results=1
)

print(answer)  # Technical answer
```

### Importing Specific Functions

```python
from LabDataAgent import (
    run_agent,
    SYSTEM_PROMPT,
    AZURE_MODEL_4,
    AZURE_MODEL_5,
    search_testportfolio,
    search_testportfolio_default_case,
    lookup_logistics_by_testcode,
    get_final_answer_checkpoint  # Validation checkpoint tool
)
```

### Using EmailAgent Only

```python
from EmailAgent.agent import run_email_agent_direct

technical_answer = "Iron (Fe) LOQ: 20 mg/kg for soil. Test Code: F1068. Container: Bottle 067."
original_email = "What's the detection limit for iron in soil?"

# conversation_history from frontend (list of previous replies)
conversation_history = [
    {"sender": "Customer", "body": "Original question...", "time": "10:42"},
    {"sender": "Eurofins Support", "body": "Staff reply...", "time": "11:30"}
]

email = run_email_agent_direct(
    technical_answer=technical_answer,
    original_email=original_email,
    conversation_history=conversation_history
)
print(email)  # Professional email format
```

### Using Full Multi-Agent Pipeline

```python
from orchestrator import run_orchestrator

technical_answer, email_response = run_orchestrator(
    user_question="What bottles for iron in soil?",
    messages_history=[],
    model="your-gpt-model",
    top_results=1
)

print(f"Technical: {technical_answer}")
print(f"Email: {email_response}")
```

---

## 📧 Email Conversation History

### Current Implementation (Frontend-Driven)

In the current Flask + React implementation, conversation history is passed directly from the frontend via the `replies[]` array in API requests. This allows the EmailAgent to understand previous interactions without database queries.

```python
# Frontend passes conversation history in API request
{
    "email_text": "Customer question...",
    "replies": [
        {"sender": "Customer", "body": "Original question...", "time": "10:42"},
        {"sender": "Eurofins Support", "body": "Staff reply...", "time": "11:30"}
    ]
}
```

### Future: Database Schema (Optional)

For email API integrations (Outlook, Gmail), you can store conversation history in SQL. The EmailAgent's tools.py has database functions ready for this use case.

### Database Schema

```sql
CREATE TABLE email_conversation_history (
    conversation_id          VARCHAR(50),      -- Thread ID (e.g., "CONV-001")
    message_uuid             VARCHAR(100),     -- Unique message identifier
    date_time                DATETIME,         -- Message timestamp
    parent_message_uuid      VARCHAR(100),     -- Parent message for threading
    referenced_message_uuids VARCHAR(500),     -- Referenced messages
    from_name                VARCHAR(100),     -- Sender name
    from_email               VARCHAR(150),     -- Sender email
    to_recipients            VARCHAR(500),     -- To recipients
    cc_recipients            VARCHAR(500),     -- CC recipients
    bcc_recipients           VARCHAR(500),     -- BCC recipients
    subject                  VARCHAR(300),     -- Email subject
    body_text                TEXT              -- Email body content
);
```

### Integration with Email APIs

When integrating with Outlook, Gmail, or other email APIs:

1. **Extract conversation_id**: Use the email thread ID or conversation ID from the API
2. **Populate database**: Store incoming/outgoing emails with the schema above
3. **Pass dynamically**: Replace the hardcoded `thread_id = "CONV-001"` in `orchestrator.py` with the actual thread ID from your email API

```python
# Example: Dynamic thread_id from Outlook API
from orchestrator import run_orchestrator

# Get thread_id from Outlook/Gmail API
thread_id = outlook_message.conversation_id  # e.g., "AAQkAGI2..."

# Pass to orchestrator (modify orchestrator.py to accept thread_id parameter)
technical_answer, email_response = run_orchestrator(
    user_question=email_body,
    messages_history=[],
    model="gpt-4o",
    thread_id=thread_id  # Dynamic from email API
)
```

### Fields Available from Email APIs

| Field | Outlook API | Gmail API |
|-------|-------------|-----------|
| `conversation_id` | `conversationId` | `threadId` |
| `message_uuid` | `id` | `id` |
| `date_time` | `receivedDateTime` | `internalDate` |
| `from_name` | `from.emailAddress.name` | `payload.headers["From"]` |
| `from_email` | `from.emailAddress.address` | `payload.headers["From"]` |
| `subject` | `subject` | `payload.headers["Subject"]` |
| `body_text` | `body.content` | `payload.body.data` (base64) |

---

## 🎯 Use Cases

1. **Standalone LabDataAgent**: Embed in your API/service for lab data lookups
2. **Standalone EmailAgent**: Format any technical text as professional email
3. **Full Pipeline**: Complete email drafting for customer service
4. **Flask + React UI**: Modern web interface with real-time SSE streaming
5. **Email API Integration**: Connect to Outlook/Gmail for automated email responses