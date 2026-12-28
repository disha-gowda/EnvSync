import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Printer, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, downloadBlob } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { StatusBadge, SeverityBadge } from '../components/common/StatusBadge.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError, formatDateTime, formatScore } from '../utils/format.js';

export function ReportDetailsPage() {
  const { reportId } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/reports/${reportId}`);
      setReport(res.data?.data?.report || null);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load validation report.'));
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format) => {
    if (!report) return;
    try {
      const res = await api.get(`/reports/${report._id}/export`, {
        params: { format },
        responseType: 'blob',
      });
      const base = `${report.projectName}-${report.environmentName}-audit`
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-');
      downloadBlob(res.data, `${base}.${format}`);
      toast.success(`Downloaded ${format.toUpperCase()} report.`);
    } catch (err) {
      toast.error(extractApiError(err, 'Export failed.'));
    }
  };

  if (loading) return <SkeletonRows rows={6} />;
  if (error || !report) return <ErrorBanner message={error || 'Report not found.'} onRetry={loadReport} />;

  const s = report.summary || {};

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Reports', to: '/reports' },
          { label: `${report.projectName} · ${report.environmentName}` },
        ]}
      />

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Configuration Audit Report
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Generated {formatDateTime(report.createdAt)} · Rule Schema v{report.ruleVersion}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => handleExport('json')} className="btn-secondary">
            <Download className="h-4 w-4" aria-hidden="true" />
            JSON
          </button>
          <button type="button" onClick={() => handleExport('csv')} className="btn-secondary">
            <Download className="h-4 w-4" aria-hidden="true" />
            CSV
          </button>
          <button type="button" onClick={() => window.print()} className="btn-primary">
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print / PDF
          </button>
        </div>
      </div>

      <article className="print-container card space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
              EnvSync Deployment Readiness Audit
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              {report.projectName} — {report.environmentName} ({report.environmentType})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Audit Timestamp: {formatDateTime(report.createdAt)}
            </p>
          </div>
          <div className="text-right">
            <StatusBadge status={report.status} stale={report.isStale} />
            <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
              {formatScore(report.readinessScore)}
            </p>
            <p className="text-xs text-slate-500">Readiness Score</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: 'Required', value: s.totalRequiredKeys ?? 0 },
            { label: 'Valid Req.', value: s.totalValidRequiredKeys ?? 0 },
            { label: 'Missing Req.', value: s.missingRequiredCount ?? 0 },
            { label: 'Invalid', value: s.invalidCount ?? 0 },
            { label: 'Empty Req.', value: s.emptyRequiredCount ?? 0 },
            { label: 'Duplicates', value: s.duplicateCount ?? 0 },
            { label: 'Typos', value: s.typoCount ?? 0 },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{stat.value}</p>
            </div>
          ))}
        </div>

        {report.recommendations?.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
              Actionable Recommendations
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
              {report.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
            Detailed Findings ({report.issues?.length || 0})
          </h3>
          {report.issues?.length === 0 ? (
            <p className="rounded-lg bg-emerald-50 p-4 text-sm text-[#16A34A] dark:bg-emerald-950/30">
              All configuration metadata checks passed with no issues detected.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">Key</th>
                    <th className="px-3 py-2">Issue Type</th>
                    <th className="px-3 py-2">Severity</th>
                    <th className="px-3 py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.issues.map((issue, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-mono font-semibold">{issue.key}</td>
                      <td className="px-3 py-2">{issue.type.replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2"><SeverityBadge severity={issue.severity} /></td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{issue.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800">
          <ShieldCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
          <span>
            Sanitized metadata only. No actual environment variable values are stored or included
            in this report. CSV exports neutralize formula-injection prefixes.
          </span>
        </div>
      </article>
    </div>
  );
}

