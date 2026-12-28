# Known Limitations & Advisory Notices

1. **Client-Reported Metadata Is Advisory:**
   Because EnvSync deliberately never receives or stores actual secret values, value-dependent checks (URL, Port, Email, JSON, Boolean, Number, Empty) execute inside the user's browser. A user could theoretically modify client-reported metadata before submitting it; EnvSync cannot independently prove that a live remote production server actually holds valid secrets.

2. **No CI/CD Deployment Blocking Gate:**
   The `BLOCKED` status reports configuration readiness inside EnvSync. It does **not** physically halt GitHub Actions, Kubernetes, Vercel, or cloud deployments unless integrated with an external CI/CD webhook/CLI check (listed under Future Improvements).

3. **Unsupported `.env` Syntax:**
   The client-side parser (`client/src/utils/envParser.js`) does not evaluate:
   - Multiline quoted values spanning multiple lines.
   - Shell variable interpolation (`${HOST}` or `$PORT`).
   - Shell command substitution (`$(whoami)`).
   - Dynamic shell conditionals.

4. **Lexical Typo Matching Only:**
   `levenshteinService.js` measures character edit distance only. It does not detect semantic synonyms (e.g., `DB_URI` vs `DATABASE_URL`) and guards short keys (`<= 4` chars) conservatively to minimize false positives. Transpositions (e.g., `PORT` vs `PROT`) count as 2 edits in classic Levenshtein distance.

5. **Metadata-Only Snapshot Restoration:**
   Restoring a previous snapshot creates a **new** version containing the historical key metadata (`key`, `detectedType`, `isValid`, etc.). It cannot restore actual secret values because EnvSync never stores them.

6. **Single-User Project Ownership:**
   Projects currently belong to a single owner account (`ownerId`). Team-based RBAC (Viewer/Editor/Admin roles and shared organizations) is proposed as a future enhancement.

7. **Browser Memory Reference Lifetime:**
   While raw `.env` text and file inputs are cleared immediately upon parsing or cancellation, JavaScript garbage collection timing is managed by the browser engine.

8. **Rate-Limit Storage:**
   `express-rate-limit` uses default in-memory storage, suitable for single-instance local and demo deployments. Multi-instance horizontal scaling would require a Redis-backed rate-limit store.

