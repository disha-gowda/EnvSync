import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../components/common/Logo.jsx';

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-10 dark:bg-[#111315]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/login" className="btn-secondary text-xs">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </Link>
        </div>

        <article className="card space-y-5 p-6 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
          <header className="border-b border-[#D8DCE3] pb-4 dark:border-[#2A2F36]">
            <h1 className="text-xl font-bold text-[#181B1F] dark:text-[#F3F4F6]">Privacy Policy</h1>
            <p className="mt-1 font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              EnvSync Zero-Secret Data Handling Notice
            </p>
          </header>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">1. Zero-Secret Processing</h2>
            <p className="mt-1">
              EnvSync parses `.env` files strictly inside your browser memory. Actual environment
              variable values are never sent to the server, stored in MongoDB, written to
              `localStorage` or `sessionStorage`, logged, or included in reports.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">2. Data We Store</h2>
            <p className="mt-1">
              Only account credentials (name, normalized email, bcrypt password hash), project and
              rule definitions, sanitized key metadata (`key`, `isPresent`, `isEmpty`,
              `detectedType`, `isValid`, `duplicateCount`), validation reports, snapshot diffs, and
              sanitized activity logs are stored.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">3. Cookies &amp; Security</h2>
            <p className="mt-1">
              EnvSync uses an HttpOnly JWT cookie (`envsync_token`) strictly for session
              authentication and a CSRF verification cookie (`envsync_csrf`) for state-changing
              requests. No tracking, analytics, or advertising cookies are used.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] px-4 py-10 dark:bg-[#111315]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/login" className="btn-secondary text-xs">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </Link>
        </div>

        <article className="card space-y-5 p-6 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
          <header className="border-b border-[#D8DCE3] pb-4 dark:border-[#2A2F36]">
            <h1 className="text-xl font-bold text-[#181B1F] dark:text-[#F3F4F6]">Terms of Service</h1>
            <p className="mt-1 font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Advisory Tooling &amp; Acceptable Use
            </p>
          </header>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">1. Advisory Scope</h2>
            <p className="mt-1">
              Readiness scores and `READY` / `BLOCKED` statuses are calculated from client-reported
              configuration metadata. EnvSync does not verify live remote server environments or
              guarantee successful production deployments.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">2. User Responsibility</h2>
            <p className="mt-1">
              Never submit raw secret values into manual key name fields, project descriptions, or
              rule notes. Only use sanitized key metadata and non-sensitive sample files when testing.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-[#181B1F] dark:text-[#F3F4F6]">3. No Value Restoration</h2>
            <p className="mt-1">
              Snapshot restoration restores historical metadata records only. It never stores or
              restores actual environment variable values.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}

