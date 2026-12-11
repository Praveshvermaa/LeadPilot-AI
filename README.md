# LeadPilot AI — Agentic CRM Copilot

A full-stack CRM application that combines a deterministic lead-management workspace with a stateful, **Human-in-the-Loop (HITL) AI Copilot** powered by LangGraph, FastAPI, PostgreSQL, and Google's Gmail MCP Server.

Users can manage leads, log activities, and schedule follow-ups either directly through the React UI or conversationally through the Copilot—with explicit human approval gates before any CRM write or external MCP elicitation executes.

---

## Table of Contents

- [Key Capabilities](#key-capabilities)
- [System Architecture](#system-architecture)
- [Design & Core Flows](#design--core-flows)
  - [Database & Entity Design](#database--entity-design)
  - [LangGraph Agent & Dual-Interrupt HITL Flow](#langgraph-agent--dual-interrupt-hitl-flow)
  - [Gmail OAuth 2.0 & Token Security Flow](#gmail-oauth-20--token-security-flow)
  - [Security & Multi-Tenant Isolation](#security--multi-tenant-isolation)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Running Locally](#running-locally)
- [Assumptions](#assumptions)
- [Future Improvements](#future-improvements)

---

## Key Capabilities

- **Lead Pipeline Management**: Create, edit, search (name, email, company), filter by status (`new`, `contacted`, `qualified`, `lost`), paginate, and delete leads.
- **Activities & Follow-ups**: Track per-lead interactions (`call`, `email`, `meeting`, `note`) and manage scheduled follow-ups (`pending`, `completed`, `cancelled`) via a slide-over drawer.
- **Conversational CRM Copilot**: Stateful multi-turn LangGraph agent backed by PostgreSQL checkpoints (`AsyncPostgresSaver`) with batch CRM tools and timezone-aware scheduling (`Asia/Kolkata` default).
- **Human-in-the-Loop Guardrails**: Every AI write action (`create_leads`, `update_leads`, `log_lead_activities`, `create_followups`, `update_followups`) pauses via LangGraph `interrupt()` for explicit user approval or rejection.
- **Google Gmail MCP Integration**: Per-user OAuth 2.0 integration with encrypted refresh-token storage and dynamic UI rendering for `mcp_elicitation` (`form` and `url` modes) interrupts.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Browser["Client (React 19 + Vite)"]
        UI["Dashboard / LeadDrawer"]
        Copilot["CopilotPanel + HITL & MCP Cards"]
        OAuthPopup["OAuth Popup / Callback"]
    end

    subgraph Backend["Server (FastAPI + LangGraph)"]
        API["REST Routers (/api/auth, /leads, /agent, /integrations)"]
        Graph["LangGraph StateGraph (llm and tools loop)"]
        CRMTools["CRM Lead/Activity/FollowUp Tools"]
        GmailTool["Gmail MCP Tool (search_gmail_threads)"]
        OAuthSvc["Google OAuth & Fernet Token Crypto"]
    end

    subgraph Data["Persistence (PostgreSQL)"]
        AppTables["ORM Tables (users, leads, activities, followups, gmail_integrations, oauth_states)"]
        Checkpoints["LangGraph Checkpoints (AsyncPostgresSaver)"]
    end

    subgraph External["External Services"]
        LLM["OpenAI-Compatible LLM"]
        GoogleAuth["Google OAuth 2.0 & UserInfo"]
        GmailMCP["Google Gmail MCP Server"]
    end

    UI -->|httpOnly JWT Cookie| API
    Copilot -->|"/agent/chat & /agent/approval"| API
    OAuthPopup -->|"/integrations/gmail/*"| API

    API --> AppTables
    API --> Graph
    API --> OAuthSvc

    Graph --> Checkpoints
    Graph --> LLM
    Graph --> CRMTools
    Graph --> GmailTool

    CRMTools --> AppTables
    GmailTool --> OAuthSvc
    GmailTool --> GmailMCP
    OAuthSvc --> GoogleAuth
    OAuthSvc --> AppTables
```

---

## Design & Core Flows

### Database & Entity Design

All domain entities are strictly scoped to an owning `user_id` with cascading deletes (`ON DELETE CASCADE`) at the database level.

```mermaid
erDiagram
    users ||--o{ leads : owns
    users ||--o{ activities : logs
    users ||--o{ followups : schedules
    users ||--o| gmail_integrations : connects
    users ||--o{ oauth_states : initiates
    leads ||--o{ activities : has
    leads ||--o{ followups : has

    users {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
        datetime updated_at
    }

    leads {
        int id PK
        int user_id FK
        string name
        string email
        string phone
        string company
        string source
        string status
        datetime created_at
        datetime updated_at
    }

    activities {
        int id PK
        int lead_id FK
        int user_id FK
        string type
        text description
        datetime created_at
    }

    followups {
        int id PK
        int lead_id FK
        int user_id FK
        string title
        text description
        datetime scheduled_at
        string status
        datetime created_at
    }

    gmail_integrations {
        int id PK
        int user_id FK
        string email
        string refresh_token_encrypted
        string scopes
        datetime created_at
        datetime updated_at
    }

    oauth_states {
        int id PK
        int user_id FK
        string state_hash UK
        datetime expires_at
        datetime consumed_at
        datetime created_at
    }
```

### LangGraph Agent & Dual-Interrupt HITL Flow

The agent runs a compiled `StateGraph` (`START -> llm -> tools_condition -> tools -> llm`) backed by `AsyncPostgresSaver`. When a tool calls `interrupt()`, execution suspends and persists state to PostgreSQL. The backend inspects `snapshot.interrupts` on `/api/agent/approval` to route either a **CRM boolean approval** or a **structured MCP elicitation response**.

```mermaid
sequenceDiagram
    actor User
    participant UI as CopilotPanel
    participant API as FastAPI (/api/agent)
    participant Graph as LangGraph + Checkpointer
    participant MCP as Gmail MCP Server

    User->>UI: Send prompt ("Search recent emails" or "Add lead")
    UI->>API: POST /api/agent/chat { message, thread_id }
    API->>Graph: graph.ainvoke(HumanMessage, thread_id=user_{id}_{thread_id})

    alt Read-only query
        Graph-->>API: Final AIMessage
        API-->>UI: { status: "completed", response }
    else CRM Write Tool (interrupt)
        Graph-->>API: __interrupt__ { action, message, payload }
        API-->>UI: { status: "approval_required", pending_approval }
        UI-->>User: Render Approval Card (Approve / Reject)
        User->>UI: Click Approve or Reject
        UI->>API: POST /api/agent/approval { thread_id, approved }
        API->>Graph: graph.ainvoke(Command(resume=approved))
        Graph-->>API: Final AIMessage (or chained interrupt)
        API-->>UI: { status: "completed", response }
        UI->>UI: Refresh Leads & Drawer
    else Google MCP Elicitation (interrupt)
        Graph->>MCP: search_threads(...)
        MCP-->>Graph: InputRequiredResult
        Graph-->>API: __interrupt__ { type: "mcp_elicitation", tool_name, requests }
        API-->>UI: { status: "approval_required", pending_approval }
        UI-->>User: Render McpElicitationCard (form or url mode)
        User->>UI: Submit form / Accept / Decline / Cancel
        UI->>API: POST /api/agent/approval { thread_id, elicitation_response }
        API->>API: Validate schema, required fields & enum choices
        API->>Graph: graph.ainvoke(Command(resume=elicitation_response))
        Graph->>MCP: Resume tool call with answers
        MCP-->>Graph: Tool result
        Graph-->>API: Final AIMessage
        API-->>UI: { status: "completed", response }
    end
```

### Gmail OAuth 2.0 & Token Security Flow

OAuth state tokens are single-use, time-bounded, user-bound, and stored hashed in PostgreSQL. Refresh tokens are encrypted with Fernet before persistence, and short-lived Google access tokens are minted on demand per tool call.

```mermaid
sequenceDiagram
    actor User
    participant UI as React Client
    participant API as FastAPI (/integrations/gmail)
    participant DB as PostgreSQL
    participant Google as Google OAuth 2.0

    User->>UI: Click "Connect Gmail"
    UI->>API: GET /api/integrations/gmail/connect
    API->>DB: Insert OAuthState(sha256(state), user_id, expires_at=+10m)
    API-->>UI: { authorization_url }
    UI->>Google: Open Popup to authorization_url

    User->>Google: Grant Gmail scopes (readonly, compose, modify)
    Google-->>API: Redirect to /callback?code=...&state=...
    API->>DB: SELECT OAuthState FOR UPDATE (verify user, expiry, unconsumed)
    API->>DB: Set consumed_at = now()
    API->>Google: Exchange code for tokens + fetch verified email
    API->>API: Verify required scopes & encrypt refresh_token (Fernet)
    API->>DB: Upsert GmailIntegration
    API-->>UI: { message: "Gmail connected successfully", email }
```

### Security & Multi-Tenant Isolation

| Layer | Design Choice |
|---|---|
| **Authentication** | JWT (`PyJWT`, `HS256`) stored in `httpOnly`, `SameSite=Lax` cookie (`access_token`); 30-minute default lifetime |
| **Password Hashing** | Argon2 via `pwdlib[argon2]` (`PasswordHash.recommended()`) |
| **Tenant Isolation** | Every ORM query filters by `current_user.id`; `user_id` is injected server-side into LangGraph `RunnableConfig` |
| **Thread Isolation** | LangGraph thread IDs are namespaced server-side as `user_{current_user.id}_{thread_id}` |
| **OAuth CSRF / Replay** | `secrets.token_urlsafe(32)` stored as SHA-256 hash; locked with `SELECT ... FOR UPDATE` and single-use `consumed_at` |
| **Token Confidentiality** | Google OAuth refresh tokens are encrypted at rest with `cryptography.fernet.Fernet` (`TOKEN_ENCRYPTION_KEY`) |
| **MCP Input Validation** | `validate_mcp_elicitation_response` checks exact request keys, allowed actions (`accept`/`decline`/`cancel`), required fields, and enum constraints before resuming the graph |

---

## Tech Stack

### Frontend (`client/`)

| Technology | Purpose |
|---|---|
| **React 19** + **Vite 8** | Component UI and fast HMR build toolchain |
| **Tailwind CSS v4** | Utility-first styling (`@tailwindcss/vite`) |
| **React Router v7** | Declarative routes and `<ProtectedRoute />` guard |
| **Axios** | Cookie-enabled HTTP client (`withCredentials: true`) + FastAPI `detail` error parser |
| **Lucide React** | Lightweight icon set |

### Backend (`server/`)

| Technology | Purpose |
|---|---|
| **FastAPI** | Async REST API with Pydantic v2 validation and CORS middleware |
| **PostgreSQL** + **SQLAlchemy 2 (Async)** | Primary relational store using `psycopg` / `asyncpg` |
| **Alembic** | Versioned database schema migrations |
| **LangGraph** + `langgraph-checkpoint-postgres` | Stateful agent graph and persistent PostgreSQL checkpoints |
| **LangChain** + `langchain[mcp]` + `mcp` | OpenAI-compatible tool-calling LLM + Google Gmail MCP client adapter |
| **PyJWT** + **pwdlib[argon2]** + **cryptography** | Authentication, password hashing, and Fernet OAuth token encryption |
| **httpx** | Async HTTP client for Google OAuth token exchange and refresh |

---

## Project Structure

```text
lead-manager/
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── api/                    # Axios instance, FastAPI error normalizer, API modules
│   │   │   ├── agent.js            # /agent/chat & /agent/approval
│   │   │   ├── axios.js            # Shared instance + getErrorMessage()
│   │   │   ├── integrations.js     # /integrations/gmail/connect & callback
│   │   │   └── leads.js            # Leads, activities, and follow-ups CRUD
│   │   ├── components/
│   │   │   ├── ConfirmDialog.jsx   # Lead deletion confirmation modal
│   │   │   ├── CopilotPanel.jsx    # AI chat, CRM approval card, MCP elicitation router
│   │   │   ├── LeadDrawer.jsx      # Slide-over drawer for lead activities & follow-ups
│   │   │   ├── LeadForm.jsx        # Create / Edit lead form
│   │   │   ├── LeadTable.jsx       # Lead list with inline status updates
│   │   │   ├── McpElicitationCard.jsx # Dynamic JSON-schema & URL resume UI for Gmail MCP
│   │   │   ├── Navbar.jsx          # Brand header, Gmail connect, Copilot toggle, Logout
│   │   │   └── ProtectedRoute.jsx  # Auth gate redirecting to /login
│   │   ├── constants/
│   │   │   └── leadConstants.js    # Lead status enums and badge styles
│   │   ├── context/
│   │   │   ├── AuthContext.jsx     # AuthProvider state
│   │   │   └── useAuth.js          # AuthContext & useAuth hook
│   │   ├── hooks/
│   │   │   └── useGmailConnect.js  # OAuth popup lifecycle & fallback handling
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx       # Main workspace (table, drawer, copilot)
│   │   │   ├── GmailCallback.jsx   # Optional frontend OAuth callback handler
│   │   │   ├── Login.jsx           # User sign-in page
│   │   │   └── Signup.jsx          # User registration page
│   │   └── App.jsx                 # Route table
│   ├── .env                        # VITE_API_URL
│   └── package.json
│
└── server/                         # FastAPI + LangGraph backend
    ├── app/
    │   ├── agent/
    │   │   ├── graph.py            # StateGraph builder (llm <-> tools)
    │   │   ├── llm.py              # ChatOpenAI client & tool bindings
    │   │   └── prompt.py           # CRM Copilot system prompt & timezone rules
    │   ├── api/
    │   │   ├── dependencies.py     # get_current_user cookie JWT dependency
    │   │   ├── router.py           # Mounts auth, leads, agent, integrations routers
    │   │   └── routes/
    │   │       ├── agent.py        # /agent/chat & /agent/approval (+ MCP validation)
    │   │       ├── auth.py         # /auth/register, /login, /me, /logout
    │   │       ├── integrations.py # /integrations/gmail/connect & /callback
    │   │       └── leads.py        # Leads, activities, and follow-ups endpoints
    │   ├── config/settings.py      # Pydantic BaseSettings
    │   ├── core/
    │   │   ├── encryption.py       # Fernet encrypt_token / decrypt_token
    │   │   ├── jwt.py              # JWT creation
    │   │   ├── logging_config.py   # Structured logging configuration
    │   │   └── security.py         # Argon2 password hash/verify
    │   ├── models/                 # SQLAlchemy ORM models
    │   ├── schemas/                # Pydantic v2 request/response schemas
    │   ├── services/
    │   │   ├── gmail_mcp.py        # FastMCP + MCPAdapter client for Gmail MCP
    │   │   ├── gmail_oauth.py      # Google OAuth URL, token exchange, UserInfo
    │   │   └── google_tokens.py    # Refresh token decryption & access token minting
    │   ├── tools/
    │   │   ├── gmail_tools.py      # search_gmail_threads tool
    │   │   └── lead_tools.py       # Read & batch-HITL write tools for CRM
    │   ├── database.py             # Async SQLAlchemy engine & session dependency
    │   └── main.py                 # FastAPI app, lifespan checkpointer setup, /health
    ├── migrations/                 # Alembic migration versions
    ├── alembic.ini
    └── pyproject.toml
```

---

## API Reference

All API routes (except `/` and `/health`) are mounted under `/api`.

### Health
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/` | No | Service status string |
| `GET` | `/health` | No | Executes `SELECT 1` to verify PostgreSQL connectivity |

### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | No | Create user (`name`, `email`, `password`) and set `access_token` cookie |
| `POST` | `/api/auth/login` | No | Verify credentials and set `access_token` cookie |
| `GET` | `/api/auth/me` | Yes | Return authenticated user profile |
| `POST` | `/api/auth/logout` | No | Clear `access_token` cookie |

### Leads, Activities & Follow-ups (`/api/leads` — all require auth)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/leads/` | Create lead (`name`, `email` required; `phone`, `company`, `source` optional) |
| `GET` | `/api/leads/` | List user's leads (`?search=`, `?status_filter=`, `?skip=0`, `?limit=20`) |
| `GET` | `/api/leads/{lead_id}` | Get single lead details |
| `PATCH` | `/api/leads/{lead_id}` | Partially update lead fields or `status` |
| `DELETE` | `/api/leads/{lead_id}` | Delete lead and cascade activities/follow-ups |
| `POST` | `/api/leads/{lead_id}/activities` | Log activity (`call`, `email`, `meeting`, `note`) |
| `GET` | `/api/leads/{lead_id}/activities` | List lead activities (newest first) |
| `POST` | `/api/leads/{lead_id}/followups` | Schedule follow-up (`title`, `description?`, timezone-aware `scheduled_at`) |
| `GET` | `/api/leads/{lead_id}/followups` | List follow-ups (`?status_filter=pending\|completed\|cancelled`) |
| `PATCH` | `/api/leads/{lead_id}/followups/{followup_id}` | Update follow-up title, description, time, or status |
| `DELETE` | `/api/leads/{lead_id}/followups/{followup_id}` | Delete follow-up |

### Agentic Copilot (`/api/agent` — all require auth)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/agent/chat` | Send `{ message, thread_id }`; returns `completed` or `approval_required` |
| `POST` | `/api/agent/approval` | Resume paused graph with `{ thread_id, approved }` or `{ thread_id, elicitation_response }` |

### Gmail Integration (`/api/integrations/gmail` — all require auth)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/integrations/gmail/connect` | Persist hashed `OAuthState` and return Google `authorization_url` |
| `GET` | `/api/integrations/gmail/callback` | Validate state, exchange `code`, verify scopes, encrypt & store refresh token |

---

## Running Locally

### Prerequisites

- **Python** `3.13+` and **[uv](https://docs.astral.sh/uv/)** (recommended)
- **Node.js** `18+` and **npm**
- **PostgreSQL** `15+` running locally or via cloud/Docker
- **LLM API key** (configured for `gen.pollinations.ai` or another OpenAI-compatible endpoint)
- **Google Cloud OAuth 2.0 credentials** (for the Connect Gmail & Gmail MCP features)

### 1 — Start PostgreSQL & configure the Backend

```bash
cd server
```

Create `server/.env` with your environment variables:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/lead_manager
DEFAULT_TIMEZONE=Asia/Kolkata

SECRET_KEY=replace_with_a_strong_random_jwt_secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

POLLINATIONS_API_KEY=your_llm_api_key
LLM_BASE_URL=https://gen.pollinations.ai/v1
LLM_MODEL=openai/gpt-5.4-nano

GOOGLE_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
GOOGLE_REDIRECT_URI=http://localhost:8000/api/integrations/gmail/callback

# Generate with: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
TOKEN_ENCRYPTION_KEY=your_fernet_base64_key
```

Install dependencies, run Alembic migrations, and start FastAPI:

```bash
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

> On startup, FastAPI's lifespan handler automatically initializes the LangGraph PostgreSQL checkpointer tables via `AsyncPostgresSaver.setup()`.
>
> **Windows note**: On Windows with `psycopg` async, if `SelectorEventLoop` is required outside standard uvicorn startup, refer to the loop factory pattern in `app/test/test_agent.py`.

### 2 — Configure & start the Frontend

```bash
cd ../client
```

Verify `client/.env`:

```env
VITE_API_URL=http://localhost:8000/api
```

Install dependencies and start Vite:

```bash
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Assumptions

1. **Same-site localhost cookies in development**: `auth.py` sets `httponly=True`, `secure=False`, `samesite="lax"`. Cross-origin production deployments over HTTPS require `secure=True` and `samesite="none"`, plus updating `allow_origins` in `app/main.py`.
2. **Backend-hosted OAuth callback by default**: `GOOGLE_REDIRECT_URI` defaults to `http://localhost:8000/api/integrations/gmail/callback`. The UI opens Google OAuth in a popup so the dashboard preserves state; a `/integrations/gmail/callback` frontend route is also available if you point `GOOGLE_REDIRECT_URI` to the client.
3. **Gmail connection status is session-hinted**: There is currently no `/api/integrations/gmail/status` endpoint, so the UI shows `"Connect Gmail"` by default (reconnecting updates the existing record idempotently) and surfaces a quick-connect button if the agent reports Gmail is disconnected.
4. **Single-user CRM tenancy**: Leads, activities, follow-ups, Gmail tokens, and Copilot threads are isolated per user with no shared team workspaces or role-based permissions.
5. **Offset pagination**: `GET /api/leads/` uses `skip` and `limit` (default `20`, max `100`).
6. **Single active interrupt per thread**: `/api/agent/approval` enforces `len(pending_interrupts) == 1` per resume round, though chained sequential interrupts across rounds are supported.

---

## Future Improvements

- **Gmail Status & Disconnect Endpoints**: Add `GET /api/integrations/gmail/status` and `DELETE /api/integrations/gmail` so the navbar displays persistent connection state (`email`) and lets users revoke tokens cleanly.
- **Token Streaming (SSE / WebSockets)**: Stream LangGraph tokens and tool-execution steps to `CopilotPanel` instead of waiting for full-turn completion.
- **Persistent Copilot Threads**: Expose `GET /api/agent/threads` and message history endpoints so users can reload past conversations across browser refreshes.
- **Refresh Tokens & Rate Limiting**: Add rotating refresh tokens alongside the 30-minute access token and rate-limit `/api/auth/*` and `/api/agent/*`.
- **Production Cookie & CORS Settings**: Drive `cookie_secure`, `cookie_samesite`, and `allow_origins` from `settings.py` environment variables.
- **Automated Test Suite**: Add `pytest` + `httpx.AsyncClient` integration tests for FastAPI routes/HITL validation and Playwright E2E tests for the React client.
