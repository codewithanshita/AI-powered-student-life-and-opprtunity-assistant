# Orbit — Student Life and Opportunity Assistant

**Live App:** https://ai-powered-student-life-and-opprtunity.onrender.com

Orbit is a React, Express, and PostgreSQL student workspace for managing assignments, tasks, deadlines, scholarships, opportunities, and AI-assisted study planning.

## Features

- **Clerk Authentication**: Sign-up, sign-in, Google social login, and user profile menu via `@clerk/react` and `@clerk/express`.
- **Assignments & Tasks CRUD**: Completion tracking, priorities (`High`, `Medium`, `Low`), categories, and due dates.
- **Opportunities & Scholarships**: Filterable catalog with saved bookmarks, application tracking (`Interested`, `Applied`, `Shortlisted`, `Rejected`, `Selected`), and compatibility scoring.
- **Personalized Dashboard & Notifications**: Overview metrics, upcoming deadlines, application progress, and read/unread notifications.
- **AI Assignment Assistant & AI Chat**: Powered by any OpenAI-compatible `/chat/completions` API (such as Groq or OpenAI) to turn instructions into reviewable task drafts and answer study-planning questions.
- **Neon PostgreSQL & Mock Mode**: Persistent storage on Neon PostgreSQL (`USE_MOCK_DATA=false`) or isolated in-memory mock mode (`USE_MOCK_DATA=true`) for offline testing.
- **Light/Dark Theme**: Responsive dashboard UI with theme persistence.

## Technology

- **Frontend:** React 19, TypeScript, Vite, `@clerk/react`
- **Backend:** Node.js, Express 5, TypeScript, `@clerk/express`
- **Database:** Neon PostgreSQL (`pg`) with pooled runtime queries and unpooled migrations
- **AI:** OpenAI-compatible chat completions (configured for Groq by default)

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

3. Fill in your keys in `.env` (or pull them with `clerk env pull --file .env` and `neon deploy`):
   - **Clerk:** `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
   - **Database:** `USE_MOCK_DATA=false` with `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (or set `USE_MOCK_DATA=true` to run without PostgreSQL)
   - **AI (optional):** `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY` (e.g., Groq `https://api.groq.com/openai/v1` with `openai/gpt-oss-120b`)
   - **Port:** On macOS, use `PORT=5001` in `.env` to avoid AirPlay Receiver on port `5000`.

4. Start both backend and frontend:

```bash
npm run dev
```

* **Frontend (Vite):** `http://127.0.0.1:5173/`
* **Backend (Express API):** `http://127.0.0.1:5001/` (or `PORT` from `.env`)

*(Note for Brave users: turn off Brave Shields for `127.0.0.1` if Clerk is blocked from reaching `*.clerk.accounts.dev`.)*

## Adding Calendar & Other Items Manually (No Google Cloud Required)

You do **not** need a Google Cloud project or OAuth app to use Orbit:

1. **Calendar & Exam Deadlines (Manual):**
   - Use **Assignments** or **Tasks** in the dashboard to add classes, exams, events, and deadlines with dates, categories, and priorities.
   - Or copy/paste event descriptions, syllabi, or announcement emails into **AI Assignment Assistant** — it automatically extracts the title, subject, due date, and subtasks for you to review and save.
   - *(Optional iCal alternative)*: If you want automatic calendar sync later without Google Cloud, use a private **`.ics` (iCalendar) feed URL** from Google Calendar (*Settings → Integrate calendar → Secret address in iCal format*), Apple Calendar, or your college portal.
2. **Email / Announcements (Without Google Cloud):**
   - Paste any email or notice text into **AI Assignment Assistant** to turn it into structured tasks.
   - *(Optional IMAP alternative)*: Instead of Google Cloud OAuth, Gmail/Outlook support **App Passwords + IMAP** on the backend.
   - *(Optional Google Cloud Gmail OAuth)*: If you still want 1-click Gmail read-only sync, see [docs/GMAIL_SETUP.md](docs/GMAIL_SETUP.md).
3. **Other Platforms (`Calendar`, `Classroom`, `GitHub`, `LinkedIn`, `WhatsApp`, `Instagram`):**
   - Shown as **Coming soon** in **Connections** and are never simulated as connected.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` locally, `production` when hosted. |
| `USE_MOCK_DATA` | `false` for Neon PostgreSQL, `true` for in-memory mock data. |
| `PORT` | Backend port (`5001` recommended on macOS; `5000` default). |
| `FRONTEND_URL` | Frontend origin for CORS and origin checks (e.g., `http://127.0.0.1:5173`). |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for Vite frontend (`pk_test_...` / `pk_live_...`). |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key for Express backend. |
| `CLERK_SECRET_KEY` | Clerk secret key for Express backend (`sk_test_...` / `sk_live_...`). |
| `DATABASE_URL` | Pooled PostgreSQL connection string (used at runtime). |
| `DATABASE_URL_UNPOOLED` | Direct PostgreSQL connection string (used for migrations). |
| `AI_BASE_URL` | OpenAI-compatible API base URL (e.g., `https://api.groq.com/openai/v1`). |
| `AI_MODEL` | Model name (e.g., `openai/gpt-oss-120b`). |
| `AI_API_KEY` | Backend-only AI API key. |

## Commands

```bash
npm run dev       # Build TypeScript + Vite, then run backend and frontend
npm run dev:mock  # Force mock mode, then run backend and frontend
npm test          # Build and run the Node test suite
npm run build     # Compile backend, type-check frontend, and build dist/public/
npm start         # Run compiled production server (serves API + dist/public/)
```

## Hosting (Render / Railway)

1. Set **Build Command** to `npm install && npm run build` and **Start Command** to `npm start`.
2. Set **Health Check Path** to `/api/health`.
3. Add all environment variables above in your host dashboard with `NODE_ENV=production`, `USE_MOCK_DATA=false`, and `FRONTEND_URL=https://<your-live-domain>`.
