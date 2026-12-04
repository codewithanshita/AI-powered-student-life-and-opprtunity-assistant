# Orbit Student Life and Opportunity Assistant

Orbit is a React and Express student workspace for managing assignments, tasks, deadlines, scholarships, opportunities, and AI-assisted study planning. The default local setup uses isolated in-memory mock data; it does not need PostgreSQL.

## Features

- Email/password registration and login, Google Identity Services sign-in, session cookies, logout, and profile editing.
- Assignment and task CRUD, completion tracking, priorities, and due dates.
- Opportunity and scholarship lists with saved state and application tracking.
- Personalized dashboard, deadline summaries, and read/unread notifications.
- AI assignment analysis and chat through a server-side OpenAI-compatible API.
- Gmail read-only OAuth integration when Google OAuth credentials are configured.
- Light/dark theme and responsive dashboard layout.

External data providers and OAuth connections are not simulated as successful. The other integration cards explain when a provider's official OAuth flow is unavailable.

## Technology

- **React 19 and TypeScript** provide the typed, interactive frontend.
- **Vite** serves the frontend during development and creates the production assets.
- **Node.js and Express 5** provide the authenticated JSON API.
- **PostgreSQL and `pg`** are available for persistent database mode; mock mode is the default local development option.
- **bcryptjs and JWT HttpOnly cookies** support password hashing and browser sessions.
- **Google Identity Services and `google-auth-library`** implement Google account sign-in.
- **OpenAI-compatible chat completions** power optional AI features; provider credentials stay on the backend.

## Requirements

- Node.js 20.19+ or 22.12+.
- npm.

## Run locally (mock mode)

From the project directory:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

The supplied `.env.example` sets `USE_MOCK_DATA=true`. The backend runs at `http://127.0.0.1:5000` and the Vite frontend at `http://127.0.0.1:5173`. You can also use `npm run dev:mock`, which explicitly forces mock mode.

Mock records are kept in process memory, scoped per account, and reset when the backend restarts. Google sign-in and AI features need their respective credentials; without them, the app reports that they are not configured rather than returning a fake success.

Keep actual secrets in `.env`. Never commit `.env` or place server credentials in a `VITE_` variable. The checked-in `.env.example` contains placeholders only.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Use `development` locally. |
| `USE_MOCK_DATA` | Set to `true` for the default in-memory development mode. |
| `PORT` | Backend port; defaults to `5000`. |
| `FRONTEND_URL` | Frontend origin used for CORS and OAuth redirects. |
| `JWT_SECRET` | Server-side session signing secret; production requires at least 32 bytes. |
| `BCRYPT_SALT_ROUNDS` | Password hash cost; supported values are 10 through 14. |
| `VITE_GOOGLE_CLIENT_ID` | Public Google Identity Services web client ID used by the frontend. |
| `GOOGLE_SIGNIN_CLIENT_ID` | Matching server-side audience for Google ID-token verification. |
| `AI_API_KEY` | Optional backend-only API key for the configured AI provider. |
| `AI_BASE_URL` | Optional OpenAI-compatible API base URL. |
| `AI_MODEL` | Optional model identifier. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Backend-only Gmail OAuth settings; see [Gmail setup](docs/GMAIL_SETUP.md). |
| `DATABASE_URL` | PostgreSQL connection string used only when `USE_MOCK_DATA=false`. |

Use the dedicated Google sign-in setup guide in [docs/GOOGLE_SIGNIN_SETUP.md](docs/GOOGLE_SIGNIN_SETUP.md). Gmail OAuth is a separate consent flow from account sign-in.

## Project structure

```text
src/
  ai/                 AI provider and assignment analysis
  middleware/         Express error handling
  routes/             Authenticated API routes
  services/           Gmail OAuth service
  server.ts           Express app and server startup
  mockRepository.ts   In-memory, per-user repositories
public/
  App.tsx             Main authenticated dashboard
  *Section.tsx        Dashboard feature sections
  studentApi.ts       Frontend API client
  styles.css          Orbit UI styles
test/                 Node test-runner API and service tests
docs/                 Provider setup guides
```

## Commands

```powershell
npm run dev          # Build, then run backend and frontend
npm run dev:mock     # Force mock mode, then run backend and frontend
npm test             # Build and run the test suite
npm run build        # Backend compile, frontend type-check, and Vite production build
npm start            # Start the compiled backend
```

When using PostgreSQL mode (`USE_MOCK_DATA=false`), provide a valid `DATABASE_URL`; the server initializes the schema at startup. Mock mode never contacts PostgreSQL. Do not use mock mode for production.

## AI behavior

AI endpoints require `AI_API_KEY` and `AI_MODEL`. If these are missing or the provider is unavailable, the API returns an explicit error. Assignment analysis produces a reviewable draft; it does not save assignments or tasks automatically, and it asks the student to confirm ambiguous deadlines.

## Integrations and limitations

- Google account sign-in verifies an ID token. It does not grant Gmail access.
- Gmail uses the official read-only OAuth scope and returns message metadata only. For this implementation, OAuth state and Gmail tokens are held in backend memory and are lost on restart; configure it for local evaluation only, not as durable production credential storage.
- Google Classroom, Calendar, WhatsApp, LinkedIn, GitHub, and Instagram do not have configured provider OAuth flows in this project. The UI does not report them as connected.
- Real external sign-in, Gmail access, and AI responses cannot be validated without credentials and provider approval.

## Security notes

Passwords are hashed with bcrypt. Session JWTs are sent in HttpOnly, SameSite cookies and checked against server-side session state. Private API records are scoped to the signed-in user and database queries use parameters. Authentication endpoints are rate limited, request bodies are size limited, and non-safe API requests require an allowed origin.

## Tests

Run `npm test` to compile both projects and execute the Node test suite. Tests cover authentication and Google-token verification, user-isolated mock CRUD, dashboards, notifications, AI provider success/error behavior, and Gmail OAuth service behavior. They do not make real Google or AI provider requests and are not browser end-to-end tests.
"# AI-powered-student-life-and-opprtunity-assistant" 
