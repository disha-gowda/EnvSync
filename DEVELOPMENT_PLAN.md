# EnvSync — Development Plan

**Tagline:** Catch configuration errors before they become production incidents.  
**Author:** Disha C Gowda  
**Target:** Frigga Cloud Labs — Software Developer Intern Technical Assessment

---

## 1. Requirements Analysis

EnvSync is a centralized, metadata-only environment configuration auditing and deployment readiness platform built on the MERN stack (MongoDB, Express.js, React.js with Vite, Node.js).

### Non-Negotiable Privacy & Security Constraint
Actual environment variable **values** must **never** leave the user's browser. All `.env` parsing and value-dependent validation occur client-side in JavaScript. Only sanitized metadata (`key`, `isPresent`, `isEmpty`, `detectedType`, `isValid`, `duplicateCount`, `hasInvalidSyntax`, `namingValid`) is sent to `/api/v1`. The backend actively rejects unexpected fields and known secret-value field names (`value`, `rawValue`, `secretValue`, `rawEnv`, etc.).

### Essential vs Optional Features
- **Essential (Phases 1–5):**
  - Auth (register, login, logout, profile, password change, JWT HTTP-only cookie + CSRF double-submit)
  - Project CRUD (with auto-create Development/Testing/Staging/Production)
  - Environment CRUD (unique names per project, cascade delete)
  - Configuration Rules Engine (CRUD, enable/disable, types, severity, env scoping, rule versioning / stale marking)
  - Secure client-side `.env` parser & import preview (drag-drop, file select, paste, 1 MB cap, cancel/confirm, clears raw refs)
  - Configuration Comparison Engine (`Set`/`Map`, O(n + m) per pair)
  - Levenshtein Typo Detection & Recommendation Engine (configurable threshold, dismissible, no auto-modify)
  - Deployment Readiness Engine (percentage formula + mandatory gate status override + edge cases)
  - Real MongoDB-backed Dashboard (KPI cards, Recharts bar/donut/area charts, attention list, recent reports, activity)
  - Automated unit, integration, frontend, and privacy tests + Vitest/Supertest/RTL
  - Complete documentation, `README.md`, `CODE0_USAGE.md`, `TEST_REPORT.md`, `INTERVIEW_PREPARATION.md`, safe sample `.env.example` files
- **Additional (Phase 6 — included cleanly):**
  - Configuration Version History (atomic version counter, dedup identical imports, snapshot diff, restore creates new version)
  - Reports & Analytics (JSON download, formula-injection-safe CSV export, print/PDF view)
  - Light & Dark mode
  - GitHub Actions CI workflow

---

## 2. Practical Problem Statement

Modern web applications fail in staging and production when environment variables are missing, misspelled (`DATABSE_URL` vs `DATABASE_URL`), duplicated, left empty, formatted incorrectly (e.g., non-numeric `PORT`), or drift between environments. Existing workflows rely on manual checklist reviews or insecurely sharing raw `.env` files. EnvSync turns verification into a repeatable, metadata-only audit pipeline that catches configuration errors before deployment without storing secrets.

---

## 3. Primary User Workflows

1. **Onboard & Authenticate:** Register/login → receive HttpOnly JWT cookie + CSRF token → persist session on refresh.
2. **Setup Project:** Create project (auto-create Dev/Testing/Staging/Prod) → define configuration rules (`DATABASE_URL`, `JWT_SECRET`, `PORT`, etc.).
3. **Import & Validate:** Open environment → upload/paste `.env` → browser parses & validates values locally → user reviews sanitized metadata → confirm import → backend snapshots metadata, detects missing/duplicate/invalid/typo keys, calculates readiness score & status (`BLOCKED` / `WARNING` / `READY` / `NOT_EVALUATED`).
4. **Compare & Remediate:** Compare Dev vs Staging vs Prod in a matrix → inspect typo suggestions → fix `.env` locally → re-import → revalidate → achieve `READY`.
5. **Audit & History:** Inspect version history, compare two snapshots, restore previous metadata as a new version, view/export sanitized JSON/CSV/print reports.

---

## 4. Application Architecture

- **Frontend (`client/`):** React 18 + Vite + Tailwind CSS + React Router DOM v6 + Axios (credentials + CSRF header) + React Hook Form + Zod + Recharts + Lucide React + React Hot Toast.
- **Backend (`server/`):** Express.js + Mongoose (MongoDB) + Zod (strict schemas) + Helmet + CORS + Express Rate Limit + Cookie Parser + bcryptjs + jsonwebtoken.
- **Testing:** Vitest + Supertest + `mongodb-memory-server` (backend & unit) + Vitest + React Testing Library + jsdom (frontend).
- **Monorepo Tooling:** npm workspaces (`client`, `server`), Concurrently, Nodemon, ESLint, Prettier.

---

## 5. Database Models

| Collection | Key Fields | Indexes |
| --- | --- | --- |
| `users` | `name`, `email`, `passwordHash` (`select: false`) | Unique `email` |
| `projects` | `ownerId`, `name`, `description`, `technologyStack`, `repositoryUrl`, `ruleVersion` | `{ ownerId: 1, updatedAt: -1 }`, unique CI `{ ownerId: 1, name: 1 }` |
| `environments` | `projectId`, `name`, `type`, `currentSnapshotId`, `latestReportId`, `lastValidatedAt`, `lastValidatedRuleVersion`, `lastReadinessScore`, `lastStatus`, `snapshotCounter` | Unique CI `{ projectId: 1, name: 1 }` |
| `configurationrules` | `projectId`, `key`, `description`, `required`, `expectedType`, `applicableEnvironments`, `severity`, `enabled` | Unique `{ projectId: 1, key: 1 }` |
| `configurationsnapshots` | `environmentId`, `projectId`, `version`, `configurationMetadata[]`, `invalidLinesCount`, `source`, `contentHash`, `changes`, `validationSummary`, `restoredFromVersion`, `createdBy` | Unique `{ environmentId: 1, version: 1 }`, `{ projectId: 1, createdAt: -1 }` |
| `validationreports` | `environmentId`, `projectId`, `snapshotId`, `projectName`, `environmentName`, `environmentType`, `ruleVersion`, `isStale`, `readinessScore`, `status`, `summary`, `issues[]`, `typoSuggestions[]`, `recommendations[]`, `createdBy` | `{ projectId: 1, createdAt: -1 }`, `{ environmentId: 1, createdAt: -1 }` |
| `activitylogs` | `userId`, `projectId`, `environmentId`, `action`, `sanitizedDetails` | `{ userId: 1, createdAt: -1 }`, `{ projectId: 1, createdAt: -1 }` |

---

## 6. REST API Contracts (`/api/v1`)

Consistent envelope:
- Success: `{ success: true, message, data }`
- Failure: `{ success: false, message, errors }`

Endpoints: Auth (`/auth/*`), Projects (`/projects/*`), Environments (`/projects/:projectId/environments`, `/environments/:id`), Configs (`/environments/:id/import`, `/environments/:id/configurations`, `/environments/:id/validate`, `/environments/:id/typos/dismiss`), Rules (`/projects/:projectId/rules`, `/rules/:id`), Compare (`/projects/:projectId/compare`), History (`/environments/:id/history`, `/snapshots/:id`, `/snapshots/:id/restore`, `/snapshots/compare`), Reports (`/reports`, `/reports/:id`, `/reports/:id/export`), Dashboard (`/dashboard`), Activity (`/activity`), Health (`/health`).

---

## 7. Phased Implementation Checklist

- [x] Phase 1: Foundation (root config, server bootstrap, DB connection, auth, CSRF, error handler, client shell, routing, protected routes)
- [x] Phase 2: Core CRUD (projects, environments, rules, rule versioning, client `.env` parser & secure import)
- [x] Phase 3: Problem-Solving Engines (comparison `Set`/`Map`, Levenshtein typo detection, readiness scoring, validation reports)
- [x] Phase 4: UX & Analytics (real MongoDB dashboard, Recharts visualizations, search/filter/sort, skeletons, empty/error states, dark mode, toasts)
- [x] Phase 5: Quality & Assessment (unit/integration/frontend/privacy tests, lint, production build, seed script, samples, README, docs) — *manual screenshots & interactive Code0 review pending developer*
- [x] Phase 6: Version History, Restore, Snapshot Diff, CSV/JSON/Print Report Exports, GitHub Actions CI

