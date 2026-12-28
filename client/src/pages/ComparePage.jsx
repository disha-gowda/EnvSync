import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  GitCompareArrows,
  Search,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Minus,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, downloadBlob } from '../api/client.js';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { extractApiError } from '../utils/format.js';

function CellBadge({ cell }) {
  if (!cell) return <span className="text-xs text-slate-400">—</span>;
  const styles = {
    VALID: { cls: 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-400', icon: CheckCircle2 },
    PRESENT: { cls: 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-400', icon: CheckCircle2 },
    MISSING_REQUIRED: { cls: 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-red-400', icon: XCircle },
    EMPTY_REQUIRED: { cls: 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-red-400', icon: AlertTriangle },
    INVALID: { cls: 'bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-red-400', icon: XCircle },
    DUPLICATE: { cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-950/50 dark:text-amber-400', icon: AlertTriangle },
    NAMING_INVALID: { cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-950/50 dark:text-amber-400', icon: AlertTriangle },
    EMPTY_OPTIONAL: { cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-950/50 dark:text-amber-400', icon: AlertTriangle },
    MISSING_OPTIONAL: { cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', icon: Minus },
    ABSENT: { cls: 'bg-slate-50 text-slate-400 dark:bg-slate-800/50 dark:text-slate-500', icon: Minus },
  };
  const cfg = styles[cell.code] || styles.ABSENT;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${cfg.cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cell.label}</span>
    </span>
  );
}

export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get('projectId') || '');
  const [environments, setEnvironments] = useState([]);
  const [selectedEnvIds, setSelectedEnvIds] = useState([]);
  const [matrix, setMatrix] = useState(null);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | DIFF | CRITICAL | MISSING

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/projects');
        const list = res.data?.data?.projects || [];
        setProjects(list);
        if (!selectedProjectId && list.length > 0) {
          setSelectedProjectId(list[0]._id);
        }
      } catch (err) {
        setError(extractApiError(err, 'Unable to load projects.'));
      } finally {
        setLoadingProjects(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const runComparison = useCallback(async (projectId, envIds = []) => {
    if (!projectId) return;
    setComparing(true);
    setError('');
    try {
      const res = await api.post(`/projects/${projectId}/compare`, {
        environmentIds: envIds,
      });
      setMatrix(res.data?.data || null);
    } catch (err) {
      setMatrix(null);
      setError(extractApiError(err, 'Comparison failed.'));
    } finally {
      setComparing(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/projects/${selectedProjectId}/environments`);
        if (cancelled) return;
        const envList = res.data?.data?.environments || [];
        setEnvironments(envList);
        const ids = envList.map((e) => e._id);
        setSelectedEnvIds(ids);
        if (ids.length >= 2) {
          runComparison(selectedProjectId, ids);
        } else {
          setMatrix(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Failed to load environments.'));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, runComparison]);

  const handleProjectChange = (nextProjectId) => {
    setSelectedProjectId(nextProjectId);
    if (nextProjectId) {
      setSearchParams({ projectId: nextProjectId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const toggleEnv = (envId) => {
    setSelectedEnvIds((prev) =>
      prev.includes(envId) ? prev.filter((id) => id !== envId) : [...prev, envId]
    );
  };

  const filteredRows = useMemo(() => {
    const rows = matrix?.rows || [];
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !row.key.toLowerCase().includes(q)) return false;
      if (filterMode === 'DIFF' && !row.hasDrift) return false;
      if (filterMode === 'CRITICAL' && !row.hasCritical) return false;
      if (filterMode === 'MISSING' && !row.hasMissing) return false;
      return true;
    });
  }, [matrix, search, filterMode]);

  const handleExportJson = () => {
    if (!matrix) return;
    const blob = new Blob([JSON.stringify(matrix, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${matrix.project?.name || 'envsync'}-comparison.json`.toLowerCase().replace(/[^a-z0-9-.]/g, '-'));
    toast.success('Comparison exported as JSON.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Environment Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Detect missing keys, configuration drift, invalid types, and typos across environments.
          </p>
        </div>
        {matrix && (
          <button type="button" onClick={handleExportJson} className="btn-secondary">
            <Download className="h-4 w-4" aria-hidden="true" />
            Export JSON
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="compare-project" className="label-text">Project</label>
            <select
              id="compare-project"
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="input-field"
              disabled={loadingProjects}
            >
              {projects.length === 0 && <option value="">No projects available</option>}
              {projects.map((p) => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => runComparison(selectedProjectId, selectedEnvIds)}
            disabled={selectedEnvIds.length < 2 || comparing}
            className="btn-primary"
          >
            <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
            {comparing ? 'Comparing...' : 'Compare Selected'}
          </button>
        </div>

        {environments.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Select 2 or more environments:
            </p>
            <div className="flex flex-wrap gap-2">
              {environments.map((env) => {
                const active = selectedEnvIds.includes(env._id);
                return (
                  <button
                    key={env._id}
                    type="button"
                    onClick={() => toggleEnv(env._id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {env.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      {comparing ? (
        <SkeletonRows rows={6} />
      ) : !matrix ? (
        <EmptyState
          icon={GitCompareArrows}
          title="Select at least two environments"
          description="Pick a project with two or more environments to inspect side-by-side configuration drift."
        />
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Total Keys', val: matrix.summary.totalKeys },
              { label: 'Drift Rows', val: matrix.summary.driftCount },
              { label: 'Missing Keys', val: matrix.summary.missingCount },
              { label: 'Critical Issues', val: matrix.summary.criticalCount },
              { label: 'Potential Typos', val: matrix.summary.typoCount },
            ].map((s) => (
              <div key={s.label} className="card p-4 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{s.val}</p>
              </div>
            ))}
          </div>

          {matrix.typoSuggestions?.length > 0 && (
            <div className="card border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#D97706]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Potential Misspelled Keys Detected
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {matrix.typoSuggestions.map((t, i) => (
                  <li key={i}>
                    <strong>{t.environmentName}:</strong>{' '}
                    <code className="font-mono text-[#DC2626]">{t.unexpectedKey}</code> → did you mean{' '}
                    <code className="font-mono text-[#16A34A]">{t.suggestedKey}</code>? ({Math.round(t.similarity * 100)}% similar)
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search variable keys..."
                className="input-field pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'ALL', label: 'All Keys' },
                { id: 'DIFF', label: 'Only Differences' },
                { id: 'CRITICAL', label: 'Critical Issues' },
                { id: 'MISSING', label: 'Missing Keys' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilterMode(btn.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                    filterMode === btn.id
                      ? 'bg-[#4F46E5] text-white'
                      : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Matrix Table */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Variable</th>
                    {matrix.environments.map((env) => (
                      <th key={env._id} className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{env.name}</span>
                          <StatusBadge status={env.lastStatus} stale={env.isStale} size="xs" />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={matrix.environments.length + 1} className="px-4 py-8 text-center text-sm text-slate-500">
                        No configuration keys match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.key} className={row.hasDrift ? 'bg-amber-50/20 dark:bg-amber-950/10' : ''}>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <code className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                              {row.key}
                            </code>
                            {row.required && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
                                REQ
                              </span>
                            )}
                            {row.isUnexpected && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                No rule
                              </span>
                            )}
                          </div>
                          {row.expectedType && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Expected: {row.expectedType}
                            </p>
                          )}
                        </td>
                        {matrix.environments.map((env) => (
                          <td key={env._id} className="px-4 py-3">
                            <CellBadge cell={row.cells[env._id]} />
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {matrix.algorithmNotes?.comparisonComplexity}. {matrix.algorithmNotes?.privacyNote}
          </p>
        </>
      )}
    </div>
  );
}

