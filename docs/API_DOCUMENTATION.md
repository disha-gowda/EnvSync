# EnvSync REST API Documentation

**Base Path:** `/api/v1`  
**Authentication:** HttpOnly JWT cookie (`envsync_token`).  
**CSRF Header:** Mutating authenticated requests (`POST`, `PATCH`, `DELETE`) require `X-CSRF-Token` matching cookie `envsync_csrf`.

## Standard Response Envelope

**Success**
```json
{
  "success": true,
  "message": "Project created successfully.",
  "data": {}
}
```

**Error**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Please provide a valid email address." }]
}
```

## Endpoints

### Health
- `GET /health` — Server and MongoDB connection health check.

### Authentication (`/auth`)
- `POST /auth/register` — Register (`name`, `email`, `password`, `confirmPassword`). Sets JWT + CSRF cookies. Returns `201`.
- `POST /auth/login` — Login (`email`, `password`). Sets JWT + CSRF cookies. Returns `200`.
- `POST /auth/logout` — Clear session cookies (auth + CSRF). Returns `200`.
- `GET /auth/me` — Get current authenticated user profile and CSRF token. Returns `200`.
- `PATCH /auth/profile` — Update full name (`name`). Returns `200`.
- `PATCH /auth/password` — Change password (`currentPassword`, `newPassword`, `confirmPassword`). Rotates session cookies. Returns `200`.

### Projects (`/projects`)
- `GET /projects?search=&status=&sort=` — List owned projects enriched with health status, readiness score, environment count, and missing key counts.
- `POST /projects` — Create project (`name`, `description`, `technologyStack`, `repositoryUrl`, `createDefaultEnvironments`). Returns `201`.
- `GET /projects/:id` — Get project details, environments, rules, and recent reports.
- `PATCH /projects/:id` — Update project metadata.
- `DELETE /projects/:id` — Delete project and cascade delete all dependent environments, rules, snapshots, reports, and project activity logs.

### Environments
- `GET /projects/:projectId/environments` — List environments in a project.
- `POST /projects/:projectId/environments` — Create environment (`name`, `type`). Rejects duplicate names (`409`).
- `GET /environments/:id` — Get environment details, current snapshot, and latest validation report.
- `PATCH /environments/:id` — Rename or change environment type.
- `DELETE /environments/:id` — Delete environment and cascade delete its snapshots and reports.

### Configuration Metadata & Validation
- `POST /environments/:id/import` — Import sanitized metadata array (`metadata[]`, `invalidLinesCount`). Rejects secret value fields (`400`). Deduplicates identical imports via SHA-256 `contentHash`.
- `GET /environments/:id/configurations` — Get current snapshot configuration metadata.
- `POST /environments/:id/configurations` — Add single configuration key metadata manually.
- `PATCH /environments/:id/configurations/:key` — Update single configuration key metadata.
- `DELETE /environments/:id/configurations/:key` — Remove single configuration key metadata.
- `POST /environments/:id/validate` — Re-evaluate current snapshot against active project rules and create a `ValidationReport`.
- `PATCH /environments/:id/typos/dismiss` — Dismiss a typo suggestion (`unexpectedKey`, `suggestedKey`) without modifying configuration.

### Rules
- `GET /projects/:projectId/rules` — List rules and current `ruleVersion`.
- `POST /projects/:projectId/rules` — Create rule (`key`, `description`, `required`, `expectedType`, `applicableEnvironments`, `severity`, `enabled`). Increments `ruleVersion` and marks environments stale.
- `PATCH /rules/:id` — Update or enable/disable a rule. Increments `ruleVersion` and marks environments stale.
- `DELETE /rules/:id` — Delete rule. Increments `ruleVersion`.

### Comparison
- `POST /projects/:projectId/compare` — Compare 2+ environments (`environmentIds[]`). Returns matrix rows, drift summary, typo suggestions, and algorithm complexity notes.

### Version History & Snapshots
- `GET /environments/:id/history?page=&limit=` — Paginated list of configuration snapshots.
- `GET /snapshots/:id` — Retrieve single snapshot details.
- `POST /snapshots/:id/restore` — Restore snapshot metadata as a **new** version without deleting history. Never restores secret values.
- `POST /snapshots/compare` — Diff two snapshots (`sourceSnapshotId`, `targetSnapshotId`).

### Reports, Dashboard & Activity
- `GET /reports?projectId=&environmentId=&status=&search=&page=&limit=` — List validation reports.
- `GET /reports/:id` — Get full validation report details.
- `GET /reports/:id/export?format=json|csv` — Export sanitized report. CSV neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR).
- `GET /dashboard` — Real MongoDB aggregations for KPI cards, readiness chart, health donut, 14-day trend, attention list, recent reports, and activity timeline.
- `GET /activity?projectId=&action=&search=&page=&limit=` — Paginated sanitized activity log.

## HTTP Status Codes Used
`200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `413 Payload Too Large`, `422 Unprocessable Entity`, `429 Too Many Requests`, `500 Internal Server Error`.

