# EnvSync — Interview Preparation Guide

This guide explains EnvSync in straightforward language for a final-year Computer Science & Engineering student preparing for a Frigga Cloud Labs technical interview.

---

## 1. Elevator Pitches

### 30-Second Introduction
> "EnvSync is a MERN stack environment configuration auditing and deployment readiness platform that helps developers catch missing, duplicated, empty, misspelled, and invalid environment variables across Development, Testing, Staging, and Production before deploying. Its standout security feature is **zero-secret processing**: `.env` files are parsed 100% locally in the browser, so real secret values never leave the user's machine or touch MongoDB."

### 2-Minute Explanation
> "A super common reason apps work locally and crash in production is configuration drift — someone forgets `STRIPE_WEBHOOK_URL` in production, types `DATABSE_URL` instead of `DATABASE_URL`, duplicates `REDIS_URL`, or leaves `JWT_SECRET` empty. Existing tools often ask developers to paste raw `.env` files into a web app, which creates a huge security risk.
>
> I built **EnvSync** with React + Vite, Node/Express, and MongoDB to solve this safely. Users create a project, define expected configuration rules (like required, expected type, severity, and environment scope), and import `.env` files right inside the browser. The browser runs all value-dependent checks locally, discards the raw secret text immediately, and sends only sanitized metadata (`key`, `isEmpty`, `detectedType`, `isValid`, `duplicateCount`) to the Express backend.
>
> The backend runs three core engines: a `Map`/`Set` comparison engine (`O(n + m)` per pair) to find drift across environments, a Levenshtein edit-distance typo detector with rolling 2-row DP (`O(min(|a|, |b|))` space), and a deployment readiness scorer where a high percentage can never override a failed mandatory check. Every change creates an atomic versioned snapshot with SHA-256 deduplication so teams can inspect history, compare versions, restore metadata as a new version, and export formula-injection-safe CSV/JSON audit reports."

### 5-Minute Technical Walkthrough
1. **Show Auth & Security (30s):** Register/login issues an `HttpOnly` JWT cookie + double-submit `X-CSRF-Token` cookie/header verified via `crypto.timingSafeEqual`.
2. **Show Dashboard (45s):** Real MongoDB aggregations power 8 KPI cards, Recharts readiness bar chart, health donut, 14-day snapshot activity area chart, attention list, and recent reports.
3. **Show Project & Rules (45s):** Create a project with auto-provisioned Dev/Test/Stage/Prod. Add rules (`DATABASE_URL` URL Critical, `PORT` Port High). Explain `ruleVersion` bumping and stale-validation marking.
4. **Show Secure `.env` Import (60s):** Upload `samples/staging.env.example` or `samples/production.env.example`. Point out that the preview table shows **zero secret values** and the Network tab payload has **no `value` field**.
5. **Show Comparison & Typo Engine (60s):** Open Compare matrix, filter "Only Differences" / "Critical Issues", and show `DATABSE_URL` → `DATABASE_URL` Levenshtein suggestion (advisory, never auto-modified).
6. **Show Readiness Gate, Version History & Reports (60s):** Show `BLOCKED` status even if 80% of keys pass, fix config to reach `READY`, view atomic version snapshots, restore metadata as a new version, and download CSV/JSON report.

---

## 2. Why Each Technology Was Chosen
- **React 18 + Vite:** Fast HMR, lightweight memory footprint (runs comfortably on a 6 GB RAM Windows laptop), modern ES modules, rich component ecosystem.
- **Tailwind CSS:** Consistent design tokens, clean responsive layouts, fast dark-mode toggle with `class` strategy.
- **Recharts:** Declarative React charts built on SVG for readiness bars, health donuts, and trend areas.
- **React Hook Form + Zod:** Performant form handling with shared schema-based validation style matching the backend.
- **Node.js + Express.js:** Non-blocking I/O, unified JavaScript language across stack, clean middleware pipeline for security and validation.
- **MongoDB + Mongoose:** Document model fits variable-length metadata arrays, nested issue lists, and snapshot histories naturally.
- **Vitest + Supertest + RTL + mongodb-memory-server:** Unified fast test runner for unit, integration, privacy, and UI tests.

---

## 3. Core Flows (Easy to Explain)
- **Authentication Flow:** Browser sends credentials → server checks bcrypt hash → signs JWT → sets `HttpOnly` cookie `envsync_token` + readable CSRF cookie `envsync_csrf` → Axios attaches `X-CSRF-Token` on all mutating requests.
- **API Request Lifecycle:** `Helmet` → `CORS` → `express.json(512kb)` → `cookieParser` → `rateLimit` → `requireAuth` → `verifyCsrf` → `rejectSecretFields` → `Zod validateBody` → Controller → Service → Mongoose → JSON envelope → `errorHandler`.
- **Snapshot Versioning:** Atomic `$inc: { snapshotCounter: 1 }` on `Environment` ensures two concurrent imports never collide on `version: 2`. Identical imports hash identically via SHA-256 and skip duplicate snapshots.

---

## 4. 25+ Technical Interview Questions & Answers

1. **Why doesn't EnvSync store secret values?**
   To eliminate secret-leak blast radius. Storing raw `.env` secrets would turn EnvSync into a high-value attack target like a secrets vault. Auditing metadata catches structural misconfigurations without holding sensitive credentials.
2. **How do you guarantee secret values never reach MongoDB?**
   Four defense-in-depth layers: (1) browser parser drops values immediately, (2) `rejectSecretFields` middleware recursively blocks forbidden keys like `value`/`rawEnv`, (3) Zod `.strict()` rejects unknown fields, (4) Mongoose schemas use `strict: 'throw'` with no `value` field.
3. **Why did you use HttpOnly cookies instead of `localStorage` for JWTs?**
   `localStorage` is readable by any JavaScript running on the page (XSS risk). HttpOnly cookies cannot be accessed via `document.cookie`.
4. **Since cookies are sent automatically by browsers, how do you prevent CSRF?**
   Double-submit cookie pattern: login sets a readable random `envsync_csrf` cookie and every mutating request must echo it in `X-CSRF-Token`, checked using `crypto.timingSafeEqual` to prevent timing attacks.
5. **What is the time complexity of comparing two environments?**
   Expected `O(n + m)` where `n` and `m` are the numbers of keys in the two environments, using JavaScript `Map` and `Set` for `O(1)` average lookups (excluding typo fuzzy matching and display sorting).
6. **How does the Levenshtein distance algorithm work?**
   Dynamic programming computes the minimum number of single-character insertions, deletions, and substitutions to turn string `A` into `B`. I optimized space from `O(|A| * |B|)` to `O(min(|A|, |B|))` using two rolling rows.
7. **How do you avoid false-positive typo suggestions?**
   Three guards: (1) minimum key length check, (2) stricter edit-distance limits for short keys (`<= 4` chars max distance 1; `<= 6` chars max distance 2), and (3) a configurable similarity threshold (`0.62` default) plus length-difference pruning.
8. **Why cap batch typo comparisons at 2,500 pairs?**
   Worst-case `U * M` comparisons on huge imports could stall the Node.js event loop. Capping keeps latency predictable and fast.
9. **What is the Deployment Readiness Score formula?**
   `(Valid Required Keys / Total Applicable Required Keys) * 100`.
10. **Can an environment score 90% and still be `BLOCKED`?**
    Yes! A high percentage never overrides a failed mandatory check. Missing, empty, invalid, or duplicate required keys always force `BLOCKED`.
11. **When is an environment marked `NOT_EVALUATED`?**
    When zero applicable required rules exist, when no configuration snapshot has been imported yet, or when rule changes invalidate prior value-type validation (`isStale`).
12. **How do you prevent race conditions when assigning snapshot version numbers?**
    MongoDB `Environment.findOneAndUpdate({ _id }, { $inc: { snapshotCounter: 1 } }, { new: true })` atomically increments a counter on the parent document, guaranteeing strictly unique version numbers even under concurrent requests.
13. **How do you prevent redundant snapshots when users re-import identical files?**
    `computeContentHash()` builds a canonical, key-sorted JSON string and hashes it with SHA-256. If it matches the current snapshot's hash, we skip creating a new snapshot and just revalidate.
14. **Why does restoring a snapshot create a *new* version instead of deleting newer ones?**
    Audit integrity. Non-destructive versioning guarantees you never lose historical records and can even undo a restore.
15. **What is CSV formula injection (CWE-1236) and how did you prevent it?**
    If a CSV cell starts with `=`, `+`, `-`, `@`, `\t`, or `\r`, Excel/Sheets can execute it as a formula. `escapeCsvCell()` prefixes those cells with a single quote (`'`).
16. **Why do you store `ruleVersion` on `Project` and `lastValidatedRuleVersion` on `Environment`?**
    To detect stale validations. If someone changes `PORT` from `string` to `port`, previously valid snapshots must be flagged stale until re-checked against the updated rules.
17. **What MongoDB indexes did you create and why?**
    Unique email on `User`; `{ ownerId: 1, updatedAt: -1 }` and case-insensitive unique `{ ownerId: 1, name: 1 }` on `Project`; case-insensitive unique `{ projectId: 1, name: 1 }` on `Environment`; unique `{ projectId: 1, key: 1 }` on `ConfigurationRule`; unique `{ environmentId: 1, version: 1 }` on `ConfigurationSnapshot`; query indexes on `ValidationReport` and `ActivityLog`.
18. **How do you prevent one user from accessing another user's projects (IDOR)?**
    Every project/env/rule/snapshot/report route calls helpers in `server/src/utils/ownership.js` that verify `String(project.ownerId) === String(req.user._id)`, returning `403 Forbidden` on mismatch.
19. **How does the backend handle malformed MongoDB ObjectIds?**
    `validateObjectId` middleware checks `mongoose.Types.ObjectId.isValid()` up front and returns a clean `400 Bad Request` instead of letting a `CastError` crash the handler.
20. **What happens when a project is deleted?**
    `deleteProject` cascades cleanly to delete dependent `ConfigurationSnapshot`, `ValidationReport`, `ConfigurationRule`, `Environment`, and project `ActivityLog` documents.
21. **How did you protect against NoSQL query operator injection?**
    Enabled `mongoose.set('sanitizeFilter', true)`, validated all inputs with Zod strict schemas, escaped regex characters on search queries, and never passed raw `req.body` or `req.query` objects directly into Mongo filters.
22. **Why did you test with `mongodb-memory-server` / `MONGODB_TEST_URI`?**
    So automated tests run against a completely isolated database and never touch or wipe development/production data.
23. **What are the main limitations of EnvSync?**
    Client-reported metadata is advisory (cannot verify live remote servers), it doesn't halt real CI/CD pipelines yet, multiline `.env` values / shell interpolation aren't parsed, and projects are single-owner (no multi-user RBAC yet).
24. **How would you scale EnvSync for 10,000 teams?**
    Move `express-rate-limit` to Redis, add cursor pagination on large lists, archive old snapshots with TTL or cold storage, index/shard by `ownerId`/`projectId`, and build an official CLI/GitHub Action that validates metadata during CI builds.
25. **What is implemented vs proposed future work?**
    *Implemented:* Full MERN CRUD, zero-secret `.env` parser, rules engine, `Map`/`Set` compare matrix, Levenshtein typo detector, readiness engine, version history + restore, JSON/CSV/print reports, Recharts dashboard, dark mode, automated tests, CI workflow. *Future:* Team RBAC, CLI / GitHub Action CI gate, Slack/email drift alerts, Redis rate limiter, cloud secret-manager key-existence sync (AWS SSM/Secrets Manager metadata only).

