# EnvSync System Architecture

## Overview

EnvSync is a three-tier MERN (MongoDB, Express.js, React.js with Vite, Node.js) application engineered around a **Zero-Secret Metadata Architecture**. All raw `.env` parsing and value-dependent data-type checks run exclusively in the browser. Only sanitized metadata crosses the network boundary to Express and MongoDB.

## Component Diagram

```mermaid
flowchart LR
  User["Developer / DevOps Engineer"] --> Browser["React 18 + Vite Client"]
  subgraph Client["Client (Browser)"]
    Parser["Secure .env Parser (1 MB max, in-memory)"]
    Validator["Local Value-Type Validator"]
    UI["Dashboard / Rules / Compare / History / Reports"]
    Parser --> Validator --> UI
  end
  Browser -->|"HTTPS JSON Metadata Only + HttpOnly JWT + X-CSRF-Token"| API["Express.js REST API (/api/v1)"]
  subgraph Server["Server (Node.js)"]
    Sec["Helmet + CORS + RateLimit + CSRF + rejectSecretFields + Zod"]
    Svc["Services: Readiness / Comparison / Levenshtein / Snapshot / CSV"]
    Sec --> Svc
  end
  API --> DB[("MongoDB (Mongoose ODM)")]
```

## Database Entity Relationships

```mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  PROJECT ||--o{ ENVIRONMENT : contains
  PROJECT ||--o{ CONFIGURATION_RULE : defines
  ENVIRONMENT ||--o{ CONFIGURATION_SNAPSHOT : versions
  ENVIRONMENT ||--o{ VALIDATION_REPORT : generates
  CONFIGURATION_SNAPSHOT ||--o{ VALIDATION_REPORT : evaluated_by
  USER ||--o{ ACTIVITY_LOG : performs
  PROJECT ||--o{ ACTIVITY_LOG : tracks
```

## Key Architectural Decisions

1. **Zero-Secret Defense in Depth:**
   - Layer 1 (Client): `client/src/utils/envParser.js` drops `parsed.value` immediately after validating types and never constructs a `value` property.
   - Layer 2 (Middleware): `server/src/middleware/rejectSecretFields.js` recursively scans JSON payloads and rejects forbidden field names (`value`, `rawValue`, `rawEnv`, `envContent`, etc.) with `400 Bad Request`.
   - Layer 3 (Validation): Zod `.strict()` schemas reject every unexpected field.
   - Layer 4 (Database): Mongoose schemas use `strict: 'throw'` and have no `value` field.

2. **Rule Versioning & Stale Detection:**
   - Each `Project` maintains a `ruleVersion` integer incremented on rule create, update, toggle, or delete.
   - Each `Environment` stores `lastValidatedRuleVersion`.
   - When rules change, environments are flagged `isStale = true` / `NOT_EVALUATED` and existing reports are marked `isStale = true` so outdated scores can never masquerade as current readiness.

3. **Race-Free Atomic Snapshot Versioning:**
   - `Environment.snapshotCounter` is incremented atomically via `findOneAndUpdate(..., { $inc: { snapshotCounter: 1 } }, { new: true })`.
   - Identical re-imports are deduplicated using a canonical SHA-256 `contentHash`, avoiding noisy redundant snapshot records.

4. **Authentication & CSRF Protection:**
   - JWT stored in an `HttpOnly`, `SameSite=Lax` (`Secure` in production) cookie named `envsync_token`.
   - Double-submit CSRF cookie (`envsync_csrf`) verified against the `X-CSRF-Token` header using `crypto.timingSafeEqual` on every authenticated mutating request.

5. **Resource Ownership Isolation:**
   - Every resource lookup resolves the owning `Project` and asserts `String(project.ownerId) === String(req.user._id)`, preventing cross-user read, modification, or deletion.

## Algorithms & Complexity

| Algorithm | Implementation | Time Complexity | Space Complexity |
| --- | --- | --- | --- |
| Pairwise Key Comparison | `compareTwoEnvironments()` (`Map`/`Set`) | `O(n + m)` expected | `O(n + m)` |
| Multi-Env Matrix | `buildComparisonMatrix()` (`Map`/`Set`) | `O(E * (K + R))` expected (excl. typos & sort) | `O(E * (K + R))` |
| Levenshtein Edit Distance | `levenshteinDistance()` (2-row rolling DP) | `O(\|a\| * \|b\|)` | `O(min(\|a\|, \|b\|))` |
| Batch Typo Detection | `detectTypoSuggestions()` (capped at 2,500 pairs) | `O(min(U*M, 2500) * L^2)` | `O(L + U)` |
| Snapshot Diff | `computeSnapshotDiff()` (`Map`) | `O(n + m)` | `O(n + m)` |
| Readiness Score | `(validRequired / totalApplicableRequired) * 100` | `O(R + K)` | `O(R + K)` |

