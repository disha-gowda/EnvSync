import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileBarChart2, Search, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, downloadBlob } from '../api/client.js';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError, formatDateTime, formatScore } from '../utils/format.js';

export function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/reports', { params: { search, status, limit: 50 } });
      setReports(res.data?.data?.reports || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(fetchReports, 150);
    return () => clearTimeout(t);
  }, [fetchReports]);

  const handleExport = async (report, format) => {
    try {
      const res = await api.get(`/reports/${report._id}/export`, {
        params: { format },
        responseType: 'blob',
      });
      const base = `${report.projectName}-${report.environmentName}-audit`
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-');
      downloadBlob(res.data, `${base}.${format}`);
      toast.success(`Exported ${format.toUpperCase()} report.`);
    } catch (err) {
      toast.error(extractApiError(err, 'Export failed.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Validation Reports
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Sanitized deployment readiness audit reports. Export safely as JSON, CSV, or printable PDF.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project or environment..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter reports by status"
          className="input-field w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="READY">Ready</option>
          <option value="WARNING">Warning</option>
          <option value="BLOCKED">Blocked</option>
          <option value="NOT_EVALUATED">Not Evaluated</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchReports} />}

      {loading ? (
        <SkeletonRows rows={6} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileBarChart2}
          title="No validation reports found"
          description="Import configuration metadata and run validation inside any environment to generate an audit report."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Project / Environment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reports.map((rep) => (
                  <tr key={rep._id}>
                    <td className="px-4 py-3">
                      <Link
                        to={`/reports/${rep._id}`}
                        className="font-semibold text-slate-900 hover:text-[#4F46E5] dark:text-white dark:hover:text-indigo-400"
                      >
                        {rep.projectName}
                      </Link>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {rep.environmentName} ({rep.environmentType})
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={rep.status} stale={rep.isStale} size="xs" />
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatScore(rep.readinessScore)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {rep.summary?.missingRequiredCount || 0} missing ·{' '}
                      {rep.summary?.invalidCount || 0} invalid ·{' '}
                      {rep.summary?.duplicateCount || 0} dup
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(rep.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link to={`/reports/${rep._id}`} className="btn-secondary py-1 text-xs">
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleExport(rep, 'csv')}
                          className="btn-secondary py-1 text-xs"
                          title="Export CSV"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          CSV
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

