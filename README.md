# Eurofins AI Email Assistant - Demo

Flask + React application for automated customer email responses using multi-agent AI system.

## Features

- **Multi-Agent System**: LabDataAgent (technical lookup) + EmailAgent (email formatting)
- **Dual Draft Generation**: Claude Opus 4.6 and GPT-5 drafts side-by-side
- **Conversation History**: Tracks email thread context for better responses
- **Language Detection**: Auto-responds in customer's language (Dutch, German, English)
- **Email Import**: Upload .msg/.eml files or watch folder for new emails
- **Draft Editing**: Rich text toolbar + AI-powered rewriting (make concise, formal, translate)
- **Real-time Progress**: SSE streaming shows agent activity and tool calls

## Architecture

![Multi-Agent Orchestrator Flow](arch.png)

```
Frontend (React)          Backend (Flask)              AI Agents
     |                         |                           |
app.jsx  ──POST──>  web_app.py  ──>  agent_core.py  ──>  orchestrator.py
     |                         |                           |
     <──SSE stream──           |                    LabDataAgent (search DB)
                               |                           |
                               |                    EmailAgent (format reply)
```

## Quick Start

```bash
# 1. Navigate to demo folder
cd demo

# 2. Install dependencies (if not done)
pip install -r ../LabDataAgent/requirements.txt

# 3. Run the application
python web_app.py

# 4. Open browser
http://localhost:5000
```

## Configuration

Environment variables in `LabDataAgent/azure.env`:
- `MODEL_A_*` - Claude Opus 4.6 Foundry credentials (provider, endpoint, api key, deployment name)
- `MODEL_B_*` or `AZURE_OPENAI_*_5` - GPT-5 Azure OpenAI credentials
- `AZURE_SEARCH_*` - Azure Cognitive Search for database lookup
- `WATCH_FOLDER_PATH` - Optional: folder to watch for new emails

Use [LabDataAgent/azure.env.example](LabDataAgent/azure.env.example) as the template for the new Claude + GPT configuration.

## Workflow

1. **Select email** from inbox
2. **Click "Generate Draft"** - triggers multi-agent pipeline
3. **LabDataAgent** searches database (parameters, containers, TAT, etc.)
4. **EmailAgent** formats response in customer's language
5. **Review/edit** draft using toolbar or AI suggestions
6. **Send** - marks email as processed

## Key Files

| File | Purpose |
|------|---------|
| `web_app.py` | Flask server, API endpoints, SSE streaming |
| `agent_core.py` | Bridge to LabDataAgent, orchestrator wrapper |
| `static/app.jsx` | React frontend, email UI, draft panels |
| `static/styles.css` | Styling |

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/process-email` | POST | Start draft generation |
| `/api/stream/<job_id>` | GET | SSE stream for progress |
| `/api/rewrite-draft` | POST | AI-powered draft rewriting |
| `/api/upload-email` | POST | Upload .msg/.eml file |
| `/api/watch-folder` | GET | Scan watched folder |
| `/api/feedback` | POST | Store draft feedback |
