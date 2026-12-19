# Year-in-Review Analyst

A GenAI-powered assistant that turns personal or team artifacts (journal notes, calendar exports, expense/activity CSVs, project logs, retrospectives) into honest, evidence-cited reflection—with plain thin-evidence admissions, conversational Q&A and reshaping, a realistic year-ahead plan, and a privacy-safe shareable story.

## Stack

- **Frontend:** Next.js 15 + React 19 + TypeScript
- **Styling:** Tailwind CSS
- **Backend:** ASP.NET Core Web API (`backend/`)
- **Database:** PostgreSQL (EF Core + Npgsql)
- **AI Engine:** Google Gemini API (`v1beta` REST via `x-goog-api-key` header)
- **Charts:** Recharts (with accessible ARIA descriptions and `sr-only` data tables)
- **Authentication:** NextAuth (Credentials) + JWT Bearer tokens (salted PBKDF2-SHA256 at 210,000 iterations, 24h expiry)
- **File Processing:** CSV (`CsvHelper`), JSON (`System.Text.Json`), and TXT parsers with month/date detection

## Connected Workflows

1. **Auth (`/auth`)**: Register and sign in against PostgreSQL (`POST /api/auth/register`, `POST /api/auth/login`). NextAuth stores the signed JWT from ASP.NET Core. Minimum password length is 8 characters.
2. **Bring Your Year (`ArtifactsController`)**: Upload `.csv`, `.json`, or `.txt` files (`POST /api/artifacts/upload`, max 5 MB, binary null-byte check, filename sanitization), paste content (`POST /api/artifacts`), or load sample data (`POST /api/artifacts/sample`). Toggle **Private** on any artifact (`PATCH /api/artifacts/{id}/privacy`) and inspect parsed summaries + detected month coverage.
3. **Honest Analysis (`POST /api/analysis/run`, `GET /api/analysis/latest`)**: Uses Gemini to uncover **Patterns**, **Turning Points**, and **Blind Spots**. Every insight cites exact artifact titles, dates, and excerpts. Server-side normalization (`AnalysisJsonService`) enforces zeroed scores and explicit `missing` status for uncovered months alongside thin-evidence notes. Visualized with Recharts (`MonthlyPulseChart` + `EvidenceCoverageChart`).
4. **Ask & Reshape (`POST /api/analysis/ask`, `POST /api/analysis/reshape`)**: Persisted Q&A grounded in uploaded artifacts. Users can challenge any conclusion in chat or inline on any insight card; Gemini incorporates the user's context, updates the saved `AnalysisSnapshot` in PostgreSQL, and flags Plan/Story for regeneration.
5. **Year-Ahead Plan (`POST /api/analysis/plan`)**: Converts the current (including reshaped) analysis into a realistic quarterly plan with a stated real-world constraint, stop-doing list, and early-warning signals. Copy or export as Markdown.
6. **Privacy-Safe Shareable Story (`POST /api/analysis/story`, `GET /api/analysis/share/{token}`, `/share/[token]`)**: Strict privacy boundary—**only public artifacts are queried and sent to Gemini** (full `AnalysisJson` is intentionally NOT passed to story generation). Defense-in-depth scrubbing removes any accidental private filename references. Marking an artifact private or deleting a public artifact revokes and clears existing public share tokens across all snapshots.

## Quality & Hardening Highlights

- **Security**: `x-goog-api-key` header (never in URL query string), prompt-injection delimiter escaping + Gemini `systemInstruction`, built-in ASP.NET Core rate limiting (`auth`, `ai`, `public-share`, global), strict HTTP security headers on both backend and frontend, fail-closed `JWT_KEY` (32+ bytes) and `NEXTAUTH_SECRET` in production, sanitized global error handler, `rel="noopener noreferrer"` on external share links, and React-only safe Markdown rendering (no `dangerouslySetInnerHTML`).
- **Efficiency**: Composite PostgreSQL indexes (`(UserId, CreatedAt)`, `(UserId, UpdatedAt)`, `(AnalysisSnapshotId, CreatedAt)`, filtered unique `ShareToken`), SQL column projections avoiding multi-MB `RawContent` loads on list/analysis/plan/story calls, total prompt character budgeting (`48,000` chars across artifacts), `CancellationToken` propagation, CSV row/column safety caps, and memoized chart transforms.
- **Accessibility (WCAG 2.1 AA)**: Skip-to-main-content link, keyboard-accessible `sr-only` file upload input, full ARIA `tablist`/`tab`/`tabpanel` with arrow/Home/End navigation, `aria-expanded`/`aria-pressed` controls, `role="alert"` / `role="status"` / `role="log"` live regions, `sr-only` data tables for Recharts visualizations, visible `focus-visible` outlines, high-contrast dark theme text, proper heading hierarchy (`headingOffset`), `autoComplete` on auth forms, and `prefers-reduced-motion` support.

## Required External Setup & API Keys

### 1. PostgreSQL
Run PostgreSQL locally (or use a hosted Postgres instance like Neon/Supabase/Render) and create a database named `year_in_review`.

Set either:
- `ConnectionStrings__DefaultConnection=Host=localhost;Port=5432;Database=year_in_review;Username=postgres;Password=YOUR_PASSWORD`
- **OR** `DATABASE_URL=postgres://user:password@host:5432/dbname?sslmode=require`

Tables (`Users`, `Artifacts`, `Analyses`, `Messages`) and indexes are created automatically on API startup via `EnsureCreatedAsync()`.

### 2. Google Gemini API Key
Create an API key in Google AI Studio and set:
- `GEMINI_API_KEY=your-gemini-api-key`
- Optional: `GEMINI_MODEL=gemini-2.5-flash` (default)

For quick testing, users can also paste a key into the header input (held in browser memory only and sent via `X-Gemini-Api-Key` header; never logged or stored in PostgreSQL).

### 3. Auth Secrets
- Backend: `JWT_KEY=<random 32+ char string>` (required outside Development)
- Frontend: `NEXTAUTH_SECRET=<random 32+ char string>` (required at runtime in production)

## Running Locally

### Backend (ASP.NET Core Web API — port 5000)
Copy `backend/.env.example` values into environment variables (or `backend/appsettings.Development.json`, not committed), then:

```powershell
cd backend
dotnet restore
dotnet run
```

- API base URL: `http://localhost:5000`
- Swagger UI (Development): `http://localhost:5000/swagger`
- Health check: `http://localhost:5000/api/health`

### Frontend (Next.js — port 3000)
Copy `frontend/.env.example` to `frontend/.env.local`, fill in `NEXTAUTH_SECRET`, then:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Automated Tests

```powershell
# Backend unit tests (no PostgreSQL or live Gemini key required)
dotnet run --project backend.Tests/YearInReview.Tests.csproj

# Frontend typecheck, unit tests, and production build
cd frontend
npx tsc --noEmit
npm test
npm run build
```
