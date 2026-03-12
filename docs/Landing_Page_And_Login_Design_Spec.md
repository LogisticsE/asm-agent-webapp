# Landing Page and Login Design Spec

## Purpose
This document describes:
1. How the current tool is styled and works today.
2. What a new pre-login and landing page should include.
3. How login must be connected to agent identity so each user sees only their own email scope.

The goal is to help a frontend/backend developer implement this without changing the core agent behavior.

## Current Product Snapshot

### Current UI architecture
- Entry route: `GET /` renders `demo/templates/index.html`.
- Main app: `demo/static/app.jsx` (React in-browser JSX).
- API server: `demo/web_app.py` (Flask).

### Current visual style
The current interface follows a functional operations-desk layout:
- Three-column workspace (Inbox, Email/Draft, Info panel).
- Eurofins-aligned colors with design tokens in `app.jsx`:
  - Brand blue: `#003883`
  - Accent orange: `#EE7D11`
  - Neutral greys for surfaces and borders
- Dense productivity UI:
  - Toolbars, tabs, compact controls, status chips.
  - Resizable panels for side-by-side work.
- Typography: system stack for performance and readability.

### Current functional flow
1. User selects an email in Inbox.
2. User clicks `Generate Draft`.
3. Frontend calls `POST /api/process-email`.
4. Backend runs orchestrator (LabDataAgent + EmailAgent).
5. Frontend receives live progress via `GET /api/stream/<job_id>` (SSE).
6. Draft appears in editable panel with:
  - Token usage
  - Estimated spend
  - Reasoning info
  - Agent activity timeline
7. User can send, forward, flag, or manually respond.

### Current limitation relevant to this request
- There is no real authentication gate yet.
- "Current user" is a local dropdown in the header, not a secure identity.
- Email visibility is not identity-enforced by backend login context.

## Target UX: Login -> Landing -> Workspace

### Required navigation sequence
1. Login screen (mandatory).
2. Landing page (post-login dashboard).
3. Existing workspace UI (current interface) when user opens an agent tile/button.

Do not remove the current workspace. The new pages are an outer shell before entering it.

## Login Requirements (Identity Bound to Agent Scope)

### Business requirement
After login, the app must use that identity to scope data and actions:
- Show only emails the logged-in person is allowed to see.
- Use logged-in identity for send/forward/audit events.
- Remove trust in client-only user dropdown for authorization.

### Recommended auth model
- Use enterprise SSO (Microsoft Entra ID / OAuth2/OpenID Connect) for web login.
- Backend issues secure session after token validation.
- Session includes:
  - `user_id`
  - `display_name`
  - `email`
  - `roles`
  - `mailbox_scope` (or mapping key to resolve scope)

### Backend enforcement rules
All email/tool endpoints must read identity from server session/JWT, not request body fields like `current_user`.

Minimum enforcement points in `demo/web_app.py`:
- `/api/process-email`
- `/api/watch-folder`
- `/api/upload-email`
- `/api/feedback`
- `/api/forward-email`
- any future "list inbox" endpoint

### Data access behavior
- If user has personal mailbox scope: show only own mailbox emails.
- If user has team queue role: show assigned queue plus assignment rights.
- If user has admin role: broader access plus audit visibility.

## Landing Page Requirements

### Intent
Provide an operational overview before entering the full tri-panel workspace.

### Primary sections
1. Top identity bar
- Logged-in name, role, mailbox scope.
- Environment badge (Demo/UAT/Prod).
- Sign out button.

2. KPI metrics row
- My open emails
- My processed today
- Average response time
- Draft generation success rate
- Tokens used today
- Estimated spend today

3. Agent cards (multiple agents)
Each card should include:
- Agent name (for example: LabDataAgent, EmailAgent, Orchestrator view)
- Short purpose
- Health/status (Online, Degraded, Offline)
- Last run time
- Optional quick metric (jobs today, avg latency)
- Primary CTA: `Open Workspace`

4. Queue snapshot
- "Assigned to me"
- "Unassigned"
- "Flagged"
- "Needs manual response"

5. Activity feed
- Last 10 significant events (generated draft, sent reply, forwarded, flagged)
- Filterable by user/team

### Navigation behavior
- Clicking an agent card opens existing interface route (workspace).
- Workspace should open with context pre-selected for that agent or queue.
- Back navigation returns to landing page without logging out.

## Visual Design Direction for Landing Page

### Keep consistency with current product
- Reuse current color system and spacing rhythm.
- Keep enterprise/professional tone.
- Preserve dense information layout suitable for support operations.

### Layout suggestion
- Desktop: 12-column grid, card-based dashboard.
- Mobile/tablet: stacked cards and condensed KPI row.
- Use subtle gradients/surface contrast for hierarchy, not heavy decoration.

### Component guidance
- KPI cards: compact, scannable, icon + value + trend.
- Agent cards: stronger visual emphasis than KPI cards.
- Status chips: consistent color logic:
  - Success green
  - Warning amber
  - Error red
  - Neutral grey/blue

## Technical Integration Plan

### Frontend route structure
- `/login` -> Auth screen
- `/landing` -> New dashboard page
- `/workspace` -> Existing React workspace (current `WorkspacePage`)

### Suggested frontend refactor
Current app in `demo/static/app.jsx` can be split into:
- `LoginPage`
- `LandingPage`
- `WorkspacePage` (existing implementation)
- App-level router + auth guard

### Session and auth API endpoints (minimum)
- `GET /api/auth/me` -> current logged user + scopes
- `POST /api/auth/login` or OIDC redirect flow endpoint
- `POST /api/auth/logout`
- Optional: `GET /api/landing/metrics`
- Optional: `GET /api/landing/agents`

### Metrics aggregation source
Landing KPIs can be derived from:
- Existing usage events from process/feedback/forward endpoints
- Tool events from SSE lifecycle
- New lightweight audit table/log for user-scoped daily aggregates

## Non-Functional Requirements
- Security: all protected routes require authenticated session.
- Authorization: mailbox/email data must be scope-filtered server-side.
- Auditability: send/forward/flag actions record authenticated `user_id`.
- Performance: landing page KPIs should load quickly (<2s target in normal load).
- Resilience: workspace remains usable even if one KPI/agent status widget fails.

## Acceptance Criteria
1. Unauthenticated users are always redirected to login.
2. After login, user lands on landing dashboard.
3. Landing page shows agent cards and operational metrics.
4. Clicking an agent card opens current workspace experience.
5. Logged-in user only sees authorized emails/threads.
6. Send/forward/feedback actions are attributed to authenticated identity.
7. No regression in existing draft generation and SSE progress flow.

## Implementation Phasing

### Phase 1: Auth foundation
- Add login/logout/session endpoints.
- Add auth middleware and protect API routes.
- Replace client-side `currentUser` trust model with server identity.

### Phase 2: Landing page
- Add landing route and UI components.
- Add KPI and agent status APIs.
- Add navigation to existing workspace.

### Phase 3: Identity-scoped inbox
- Integrate real mailbox source and role/scope mapping.
- Enforce filtering and assignment rules in backend.
- Add audit logging for compliance.

## Notes for Developer Handoff
- Keep existing workspace interactions unchanged unless required for auth.
- Prioritize backend auth enforcement before UI-only user selection changes.
- Treat header user dropdown as presentation only, then deprecate it once identity is server-driven.
- Reuse existing token/spend and activity data already emitted in SSE for dashboard metrics where possible.
