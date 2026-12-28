# EnvSync

**Catch configuration errors before they become production incidents.**

EnvSync is a centralized, **zero-secret** MERN stack platform for auditing environment variable metadata and evaluating deployment readiness across **Development, Testing, Staging, and Production** environments — without ever transmitting, logging, or storing actual secret values.

> Built for the **Frigga Cloud Labs** Software Developer Intern Technical Assessment.

[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-4F46E5?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Stack](https://img.shields.io/badge/Stack-MERN%20%2B%20Vite-16A34A?style=flat-square)](#technology-stack)
[![Tests](https://img.shields.io/badge/Tests-34%2F34%20Passing-16A34A?style=flat-square)](#testing-and-verification-results)
[![Lint](https://img.shields.io/badge/ESLint-0%20Errors-16A34A?style=flat-square)](#testing-and-verification-results)
[![Privacy](https://img.shields.io/badge/Secrets%20Stored-ZERO-0F172A?style=flat-square)](#security-and-privacy-architecture)

---

## Table of Contents

- [Problem Statement & Solution](#problem-statement--solution)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Zero-Secret `.env` Import Flow](#zero-secret-env-import-flow)
- [Deployment Readiness Gate](#deployment-readiness-gate)
- [Database Design (ER Diagram)](#database-design-er-diagram)
- [Configuration Version Lifecycle](#configuration-version-lifecycle)
- [Project Folder Structure](#project-folder-structure)
- [Prerequisites & Setup (Windows PowerShell)](#prerequisites--setup-windows-powershell)
- [MongoDB Configuration (Local & Atlas)](#mongodb-configuration-local--atlas)
- [Running the Application](#running-the-application)
- [REST API Overview](#rest-api-overview)
- [Core Algorithms & Complexity](#core-algorithms--complexity)
- [Testing and Verification Results](#testing-and-verification-results)
- [Sample Demonstration Workflow](#sample-demonstration-workflow)
- [Security and Privacy Architecture](#security-and-privacy-architecture)
- [AI-Assisted Development (Code0)](#ai-assisted-development-code0)
- [Screenshots](#screenshots)
- [Known Limitations & Future Improvements](#known-limitations--future-improvements)
- [Deployment Notes](#deployment-notes)
- [Author](#author)

---

## Problem Statement & Solution

### Why Deployments Fail
Applications often work locally and break in staging or production due to:
- Missing required environment variables or empty mandatory keys
- Typographical errors in variable names (e.g., `DATABSE_URL` instead of `DATABASE_URL`)
- Invalid value formats (e.g., non-numeric `PORT`, malformed `DATABASE_URL`)
- Duplicate keys and `UPPER_SNAKE_CASE` naming convention violations
- Configuration drift across environments with no change history
- Manual checklist verification and poor visibility into readiness

### How EnvSync Solves It
EnvSync shifts verification **into the browser first**:
1. Developers upload, drag-and-drop, or paste a `.env` file locally (1 MB limit).
2. A pure client-side parser validates value presence, emptiness, duplicates, naming, and data types **strictly in memory**, then immediately discards raw values.
3. Only sanitized metadata (`key`, `isPresent`, `isEmpty`, `detectedType`, `isValid`, `duplicateCount`, `typeValidations`) is transmitted to the Express API.
4. The backend executes rule auditing, cross-environment `Map`/`Set` drift comparison, Levenshtein typo detection, readiness scoring, atomic snapshot versioning, and sanitized audit reporting.

---

## Key Features

| Module | Highlights |
| --- | --- |
| **Auth & Isolation** | Register, login, logout, profile & password updates; bcrypt hashing; HttpOnly `SameSite=Lax` JWT cookie; double-submit CSRF (`crypto.timingSafeEqual`); strict per-project owner checks |
| **Projects & Environments** | Full CRUD, search/filter/sort, optional auto-creation of `Development`, `Testing`, `Staging`, `Production`, custom environments, cascade delete |
| **Configuration Rules** | Key regex (`UPPER_SNAKE_CASE`), required/optional flag, 7 expected types (`string`, `number`, `boolean`, `url`, `email`, `port`, `json`), 4 severities (`Critical`, `High`, `Medium`, `Low`), environment scoping, enable/disable toggle, `ruleVersion` stale tracking |
| **Secure `.env` Import** | Drag-and-drop, file select, or paste; CRLF/LF, comments, quotes with `#`, values containing `=`, `export KEY=value`, empty/duplicate/invalid-line detection; raw inputs cleared immediately |
| **Comparison Matrix** | Multi-environment matrix with `Only Differences`, `Critical Issues`, `Missing Keys`, key search, and JSON export |
| **Typo Detection** | Advisory Levenshtein suggestions (e.g., `DATABSE_URL` -> `DATABASE_URL`), short-key false-positive guards, comparison cap, dismissible without modifying configs |
| **Readiness Scoring** | `(Valid Required / Total Applicable Required) * 100` with mandatory-failure gate override |
| **Version History** | Atomic `snapshotCounter` numbering, SHA-256 `contentHash` deduplication, snapshot diffs, and non-destructive metadata restore |
| **Reports & Dashboard** | Real MongoDB-aggregated KPI cards, Recharts bar/donut/area charts, JSON download, CWE-1236 formula-safe CSV export, print-friendly PDF view, activity audit log, light/dark mode |

---

## Technology Stack

- **Frontend (`client/`):** React 18, Vite 6, Tailwind CSS 3, React Router DOM 6, Axios, Lucide React, Recharts 2, React Hook Form, Zod, React Hot Toast
- **Backend (`server/`):** Node.js, Express 4, MongoDB, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet, CORS, Express Rate Limit, Cookie Parser, `dotenv`
- **Testing:** Vitest 2, React Testing Library, `jsdom`, Supertest 7, `mongodb-memory-server`
- **Tooling:** npm workspaces, Concurrently, Nodemon, ESLint 9 (flat config), Prettier 3, GitHub Actions CI, Code0 (`frigga.code0`)

---

## System Architecture

```mermaid
flowchart LR
  User["Developer / DevOps"] --> Browser["React 18 + Vite Browser App"]

  subgraph Client["Client Trust Boundary (Browser Memory)"]
    Parser["Secure .env Parser (1 MB cap)"]
    LocalVal["Local Type & Duplicate Validator"]
    UI["Dashboard / Rules / Compare / Reports"]
    Parser --> LocalVal --> UI
  end

  Browser --> Client
  UI -->|"Metadata Only + HttpOnly JWT + X-CSRF-Token"| Gateway["Express.js API (/api/v1)"]

  subgraph Server["Backend Security & Service Layer"]
    Guard["Helmet + CORS + RateLimit + Auth + CSRF"]
    Policy["rejectSecretFields + Zod Strict Schemas"]
    Services["Comparison / Levenshtein / Readiness / Snapshot / CSV"]
    Guard --> Policy --> Services
  end

  Gateway --> Guard
  Services --> DB[("MongoDB via Mongoose ODM (strict: throw)")]
```

---

## Zero-Secret `.env` Import Flow

```mermaid
sequenceDiagram
  autonumber
  actor Dev as Developer
  participant UI as ConfigImportPage (React)
  participant Parser as envParser.js (Browser)
  participant API as Express API (/api/v1)
  participant DB as MongoDB

  Dev->>UI: Drop/select .env file or paste text
  UI->>Parser: parseEnvToMetadata(rawText, rules)
  Parser->>Parser: Validate types, empties, duplicates, syntax
  Parser->>Parser: Drop parsed.value immediately
  Parser-->>UI: Return sanitized metadata only (no value field)
  UI->>UI: Clear raw textarea and file input ref
  Dev->>UI: Review preview & click Confirm
  UI->>API: POST /environments/:id/import (metadata JSON + X-CSRF-Token)
  API->>API: rejectSecretFields + Zod .strict() check
  API->>DB: Save snapshot (atomic version) & ValidationReport
  DB-->>API: Saved metadata records
  API-->>UI: 201 Created (readiness score, status, typos)
```

> **Advisory Disclaimer:** Because secret values never leave the browser, client-reported validation metadata is advisory and cannot independently guarantee that a live production server holds valid credentials.

---

## Deployment Readiness Gate

```mermaid
flowchart TD
  Start["Evaluate Environment Snapshot vs Active Rules"] --> HasRules{"Applicable required rules > 0?"}
  HasRules -- No --> NotEval["NOT_EVALUATED (score: null)"]
  HasRules -- Yes --> HasSnap{"Configuration snapshot imported?"}
  HasSnap -- No --> NotEval
  HasSnap -- Yes --> Calc["Score = (Valid Required / Total Required) * 100"]
  Calc --> Stale{"Rule type changed since last local check?"}
  Stale -- Yes --> NotEvalStale["NOT_EVALUATED (isStale: true)"]
  Stale -- No --> Mand{"Any mandatory check failed? (missing / empty / invalid / duplicate)"}
  Mand -- Yes --> Blocked["BLOCKED (high % never overrides)"]
  Mand -- No --> Opt{"Any optional issue, typo, or naming violation?"}
  Opt -- Yes --> Warning["WARNING"]
  Opt -- No --> Ready["READY"]
```

---

## Database Design (ER Diagram)

```mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  USER ||--o{ ACTIVITY_LOG : performs
  PROJECT ||--o{ ENVIRONMENT : contains
  PROJECT ||--o{ CONFIGURATION_RULE : defines
  PROJECT ||--o{ ACTIVITY_LOG : tracks
  ENVIRONMENT ||--o{ CONFIGURATION_SNAPSHOT : versions
  ENVIRONMENT ||--o{ VALIDATION_REPORT : generates
  CONFIGURATION_SNAPSHOT ||--o{ VALIDATION_REPORT : evaluated_by

  USER {
    ObjectId _id PK
    string name
    string email UK
    string passwordHash "select: false"
  }
  PROJECT {
    ObjectId _id PK
    ObjectId ownerId FK
    string name
    string technologyStack
    number ruleVersion "bumped on rule change"
  }
  ENVIRONMENT {
    ObjectId _id PK
    ObjectId projectId FK
    string name
    string type
    number snapshotCounter "atomic $inc"
    number lastReadinessScore
    string lastStatus
  }
  CONFIGURATION_RULE {
    ObjectId _id PK
    ObjectId projectId FK
    string key
    boolean required
    string expectedType
    string severity
    boolean enabled
  }
  CONFIGURATION_SNAPSHOT {
    ObjectId _id PK
    ObjectId environmentId FK
    number version
    string contentHash "SHA-256 dedup"
    array configurationMetadata "no value field"
    number restoredFromVersion
  }
  VALIDATION_REPORT {
    ObjectId _id PK
    ObjectId environmentId FK
    ObjectId snapshotId FK
    number readinessScore
    string status
    boolean isStale
    array issues
    array typoSuggestions
  }
  ACTIVITY_LOG {
    ObjectId _id PK
    ObjectId userId FK
    ObjectId projectId FK
    string action
    object sanitizedDetails
  }
```

---

## Configuration Version Lifecycle

```mermaid
stateDiagram-v2
  [*] --> NoSnapshot: Environment Created
  NoSnapshot --> v1: Import / Manual Key Add
  v1 --> v1: Identical Re-Import (SHA-256 Dedup, Revalidate Only)
  v1 --> v2: Changed Import / Edit / Remove (atomic snapshotCounter++)
  v2 --> v3: Restore Metadata from v1 (Non-Destructive New Version)
  v3 --> v3: Rule Change Marks Report Stale Until Revalidated
```

---

## Project Folder Structure

```text
EnvSync/
├── .github/workflows/ci.yml      # GitHub Actions: lint, test, build (with MongoDB 7 service)
├── client/                       # React 18 + Vite frontend
│   ├── src/api/client.js         # Axios instance (credentials + X-CSRF-Token)
│   ├── src/components/common/    # Logo, StatusBadge, Modal, ConfirmDialog, Skeleton, etc.
│   ├── src/context/              # AuthContext & ThemeContext
│   ├── src/layouts/AppLayout.jsx # Collapsible sidebar, mobile drawer, header
│   ├── src/pages/                # All 14 application screens
│   ├── src/routes/               # ProtectedRoute guard
│   ├── src/utils/envParser.js    # Zero-secret client-side .env parser
│   └── src/tests/                # Vitest + React Testing Library suites
├── server/                       # Express.js + MongoDB backend
│   ├── src/config/               # Env validation & Mongoose connection
│   ├── src/controllers/          # Auth, Project, Environment, Rule, Config, Report controllers
│   ├── src/middleware/           # JWT/CSRF, rejectSecretFields, Zod, ObjectId, errorHandler
│   ├── src/models/               # 7 strict Mongoose schemas
│   ├── src/routes/               # /api/v1 REST routers
│   ├── src/services/             # Comparison, Levenshtein, Readiness, Snapshot, Activity, CSV
│   ├── src/utils/seed.js         # Optional dev-only fictional demo seeder
│   └── tests/                    # Unit + integration + privacy suites
├── docs/                         # Architecture, API, Test Report, Code0 Log, Limitations, Interview Guide
├── samples/                      # Safe fictional .env.example demo files
├── DEVELOPMENT_PLAN.md
├── package.json                  # npm workspaces root
└── README.md
```

---

## Prerequisites & Setup (Windows PowerShell)

- **Node.js** `>= 18` (verified on `v24.16.0`)
- **npm** `>= 9` (verified on `11.13.0`)
- **MongoDB** (local Community Server `>= 6` or MongoDB Atlas free M0 cluster)

```powershell
# 1. Clone the repository
git clone https://github.com/disha-gowda/EnvSync.git
cd EnvSync

# 2. Install all workspace dependencies
npm install

# 3. Create server environment file
Copy-Item server\.env.example server\.env

# 4. Generate a strong JWT secret (minimum 32 characters)
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Update `server/.env`:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/envsync
JWT_SECRET=<paste-generated-secret-here>
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
```

Optional client override (`client/.env`, copied from `client/.env.example`):
```env
VITE_API_BASE_URL=/api/v1
```
By default, Vite proxies `/api` requests to `http://localhost:5000`.

---

## MongoDB Configuration (Local & Atlas)

- **Local MongoDB:** Ensure the MongoDB service is running (`net start MongoDB` in an elevated PowerShell prompt, or start `mongod.exe`) and set `MONGODB_URI=mongodb://localhost:27017/envsync`.
- **MongoDB Atlas (Free M0):** Create a cluster, add your IP under Network Access, create a database user, and paste the `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/envsync?retryWrites=true&w=majority` connection string into `MONGODB_URI`.

---

## Running the Application

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start backend (`:5000`) and frontend (`:5173`) concurrently |
| `npm run dev --workspace=server` | Start backend only (Nodemon) |
| `npm run dev --workspace=client` | Start frontend only (Vite) |
| `npm run seed` | Seed fictional demo data (`demo@envsync.dev` / `DemoPass@123`) |
| `npm run lint` | Run ESLint on `server` and `client` |
| `npm test` | Run all backend and frontend automated tests |
| `npm run build` | Build production frontend bundle (`client/dist`) |
| `npm start` | Run backend server in production mode |

- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Health Check: `http://localhost:5000/api/v1/health`

---

## REST API Overview

Base path: `/api/v1`. Consistent JSON envelope (`{ success, message, data }` / `{ success: false, message, errors }`). See full contract details in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

| Domain | Endpoints |
| --- | --- |
| **Health** | `GET /health` |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile`, `PATCH /auth/password` |
| **Projects** | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id` |
| **Environments** | `GET /projects/:projectId/environments`, `POST /projects/:projectId/environments`, `GET /environments/:id`, `PATCH /environments/:id`, `DELETE /environments/:id` |
| **Configuration** | `POST /environments/:id/import`, `GET /environments/:id/configurations`, `POST /environments/:id/configurations`, `PATCH /environments/:id/configurations/:key`, `DELETE /environments/:id/configurations/:key`, `POST /environments/:id/validate`, `PATCH /environments/:id/typos/dismiss` |
| **Rules** | `GET /projects/:projectId/rules`, `POST /projects/:projectId/rules`, `PATCH /rules/:id`, `DELETE /rules/:id` |
| **Comparison** | `POST /projects/:projectId/compare` |
| **History** | `GET /environments/:id/history`, `GET /snapshots/:id`, `POST /snapshots/:id/restore`, `POST /snapshots/compare` |
| **Reports & Insights** | `GET /reports`, `GET /reports/:id`, `GET /reports/:id/export?format=json\|csv`, `GET /dashboard`, `GET /activity` |

---

## Core Algorithms & Complexity

| Algorithm | Module | Time Complexity | Space Complexity | Notes |
| --- | --- | --- | --- | --- |
| Pairwise Comparison | `comparisonService.js` | `O(n + m)` expected | `O(n + m)` | Uses JS `Map` & `Set` (excl. typos & sort) |
| Multi-Env Matrix | `comparisonService.js` | `O(E * (K + R))` expected | `O(E * (K + R))` | `E` envs, `K` avg keys, `R` rules |
| Levenshtein Distance | `levenshteinService.js` | `O(|a| * |b|)` | `O(min(|a|, |b|))` | Rolling 2-row DP |
| Batch Typo Detection | `levenshteinService.js` | `O(min(U*M, 2500) * L^2)` | `O(L + U)` | Short-key guard, threshold `0.62`, capped |
| Snapshot Diff | `snapshotService.js` | `O(n + m)` | `O(n + m)` | Canonical sorted metadata diff |
| Readiness Score | `readinessService.js` | `O(R + K)` | `O(R + K)` | Mandatory gate overrides percentage |

---

## Testing and Verification Results

Verified locally on **Windows, Node.js `v24.16.0`, npm `11.13.0`, MongoDB `8.0.20`** (isolated test database). Full test matrix and bug-fix log: [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

| Verification Suite | Files | Passed | Failed | Status |
| --- | --- | --- | --- | --- |
| ESLint (`server` + `client`) | — | 0 errors, 0 warnings | 0 | PASS |
| Backend Unit Tests (`vitest`) | 4 | 20 | 0 | PASS |
| Backend Integration & Privacy (`vitest` + `supertest` + MongoDB 8.0) | 1 | 4 | 0 | PASS |
| Frontend Unit & Component Tests (`vitest` + RTL) | 2 | 10 | 0 | PASS |
| Frontend Production Build (`vite build`) | — | 2,100 modules | 0 | PASS |
| **Total Automated Tests** | **7** | **34** | **0** | **PASS** |

### Key Bugs Caught & Fixed During Testing
1. **Mongoose 8 `sanitizeFilter: true` wrapped internal `$in` / `$ne` operators in `$eq`:** Caused `400 CastError` on `compare` and `dashboard` queries. Fixed by marking validated internal operators with `mongoose.trusted(...)` while keeping `sanitizeFilter` enabled against injection.
2. **Redundant `setSearchParams` in `ComparePage.jsx` fetch effect:** Moved URL sync to the dropdown change handler and added a `cancelled` cleanup guard to prevent mount-time history races.
3. **Simplified test assertion in `snapshotAndCsv.test.js`** for clean readability.

---

## Sample Demonstration Workflow

Use the safe fictional files in `samples/`:
1. Sign in (or run `npm run seed` and log in with `demo@envsync.dev` / `DemoPass@123`).
2. Create a project with auto-provisioned **Development, Testing, Staging, Production**.
3. Define rules: `DATABASE_URL` (Required, URL, Critical), `JWT_SECRET` (Required, String, Critical), `PORT` (Required, Port, High), `SUPPORT_EMAIL` (Required, Email, High), `REDIS_URL` (Optional, URL, Medium).
4. Import `samples/development.env.example` into **Development** -> `READY` (`100%`).
5. Import `samples/staging.env.example` into **Staging** -> `BLOCKED` (detects `DATABSE_URL` typo, invalid `PORT`, duplicate `REDIS_URL`).
6. Import `samples/production.env.example` into **Production** -> `BLOCKED` (detects empty `JWT_SECRET`, missing `SUPPORT_EMAIL`, invalid `REDIS_URL`, and malformed syntax line).
7. Open **Compare** -> toggle **Only Differences** -> inspect Levenshtein typo suggestions.
8. Fix issues locally, re-import into **Production**, revalidate -> `READY`.
9. Open **Version History** to diff or restore metadata as a new version, then export a sanitized **JSON / CSV / Print PDF** report.

---

## Security and Privacy Architecture

- **4-Layer Zero-Secret Defense:** (1) Client parser drops values immediately -> (2) `rejectSecretFields` middleware blocks forbidden keys (`value`, `rawEnv`, etc.) -> (3) Zod `.strict()` rejects unknown fields -> (4) Mongoose `strict: 'throw'` with no `value` field.
- **Session Hardening:** HttpOnly JWT cookie (`envsync_token`), `SameSite=Lax`, `Secure` in production, double-submit CSRF verification (`crypto.timingSafeEqual`).
- **Injection & Abuse Protection:** `mongoose.set('sanitizeFilter', true)`, escaped regex search, `validateObjectId`, `512kb` body limit, Helmet headers, restricted CORS, `express-rate-limit`, and CWE-1236 CSV formula-injection neutralization.
- **Verified Secret Exclusion:** Automated tests assert raw secrets never appear in DOM previews, outgoing POST payloads, MongoDB snapshots, validation reports, or CSV/JSON exports.

---

## AI-Assisted Development (Code0)

Per the assessment requirement, genuine interactive usage of **Code0 (`frigga.code0`)** is tracked in [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md).

- No Code0 sessions or verification outcomes have been fabricated.
- During automated setup on this machine, `code --install-extension frigga.code0` returned `ENOTFOUND marketplace.visualstudio.com` (offline/DNS issue).
- All 5 structured review prompts are ready in [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md) for the developer to run inside VS Code once connected and marked **Pending Developer Verification**.

---

## Screenshots

Live captures from the seeded demo environment (`3` projects, `8` environments, `29` keys, `85.7%` average readiness):

### Dashboard Overview (KPIs, Readiness Bar Chart & Health Donut)
![EnvSync Dashboard Overview](docs/screenshots/01-dashboard-overview.png)

### Configuration Changes Trend, Attention List & Validation Reports
![EnvSync Trends and Validation Reports](docs/screenshots/02-dashboard-trends-reports.png)

### Recent Activity Timeline
![EnvSync Activity Timeline](docs/screenshots/03-dashboard-activity-timeline.png)

*Optional additional views you can add under `docs/screenshots/`: Login screen, Dark mode dashboard, Project Rules, `.env` Import Preview, Comparison Matrix with Typo Suggestion, and Version History.*

---

## Known Limitations & Future Improvements

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for full details:
- Client-reported metadata is advisory (cannot verify live remote servers or physically halt CI/CD deploys).
- Parser does not evaluate multiline quoted values, `${VAR}` interpolation, or `$(cmd)` substitution.
- Single-owner project model (no multi-user RBAC yet); in-memory rate-limit store.
- Vite production chunk warning (`index-*.js` ~935 kB raw / 261 kB gzipped due to Recharts).

**Proposed Future Enhancements:** Team RBAC & organizations, CLI / GitHub Actions CI readiness gate, Redis-backed rate limiting, route-level code splitting, Slack/email drift alerts, and cloud secret-manager key-existence sync (metadata only).

---

## Deployment Notes

- **Frontend (`client/dist`):** Deploy as a static site (e.g., Vercel/Netlify) with `VITE_API_BASE_URL` pointing to your API URL.
- **Backend (`server/`):** Deploy on a Node.js host with `NODE_ENV=production`, `MONGODB_URI` (Atlas), a strong `JWT_SECRET`, and `CLIENT_ORIGIN` set to the deployed frontend origin (ensure HTTPS so `Secure` cookies are sent).
- **CI:** [.github/workflows/ci.yml](.github/workflows/ci.yml) runs ESLint, all tests (with a MongoDB 7 service container), and `vite build` on pushes/PRs to `main` and `develop`.

---

## Documentation Index

- [Development Plan](DEVELOPMENT_PLAN.md)
- [Architecture & Complexity](docs/ARCHITECTURE.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Automated Test Report](docs/TEST_REPORT.md)
- [Code0 Usage Log](docs/CODE0_USAGE.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Interview Preparation Guide (25+ Q&As)](docs/INTERVIEW_PREPARATION.md)

---

## Author

- **Disha C Gowda**
- GitHub: [https://github.com/disha-gowda](https://github.com/disha-gowda)
- Repository: [https://github.com/disha-gowda/EnvSync](https://github.com/disha-gowda/EnvSync)
