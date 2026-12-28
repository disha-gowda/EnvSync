import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Upload,
  RefreshCw,
  History,
  Plus,
  Trash2,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileBarChart2,
  SpellCheck2,
  Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { StatusBadge, SeverityBadge } from '../components/common/StatusBadge.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { extractApiError, formatDateTime, formatScore } from '../utils/format.js';

const keyMetadataSchema = z.object({
  key: z.string().trim().min(1, 'Variable key is required.').max(128),
  isEmpty: z.boolean().default(false),
  detectedType: z.enum(['string', 'number', 'boolean', 'url', 'email', 'port', 'json', 'empty', 'unknown']),
  isValid: z.boolean().default(true),
  duplicateCount: z.coerce.number().int().min(0).max(1000).default(0),
});

export function EnvironmentDetailsPage() {
  const { environmentId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [validating, setValidating] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [deleteKeyTarget, setDeleteKeyTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const keyForm = useForm({
    resolver: zodResolver(keyMetadataSchema),
    defaultValues: { key: '', isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
  });

  const loadEnv = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/environments/${environmentId}`);
      setData(res.data?.data || null);
      setNewName(res.data?.data?.environment?.name || '');
    } catch (err) {
      setError(extractApiError(err, 'Failed to load environment details.'));
    } finally {
      setLoading(false);
    }
  }, [environmentId]);

  useEffect(() => {
    loadEnv();
  }, [loadEnv]);

  const handleValidate = async () => {
    setValidating(true);
    try {
      await api.post(`/environments/${environmentId}/validate`);
      toast.success('Validation completed.');
      loadEnv();
    } catch (err) {
      toast.error(extractApiError(err, 'Validation failed.'));
    } finally {
      setValidating(false);
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await api.patch(`/environments/${environmentId}`, { name: newName.trim() });
      toast.success('Environment renamed.');
      setRenameOpen(false);
      loadEnv();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to rename environment.'));
    }
  };

  const openAddKey = () => {
    setEditingKey(null);
    keyForm.reset({ key: '', isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 });
    setKeyModalOpen(true);
  };

  const openEditKey = (entry) => {
    setEditingKey(entry);
    keyForm.reset({
      key: entry.key,
      isEmpty: entry.isEmpty,
      detectedType: entry.detectedType,
      isValid: entry.isValid,
      duplicateCount: entry.duplicateCount || 0,
    });
    setKeyModalOpen(true);
  };

  const onSaveKey = async (values) => {
    const payload = {
      ...values,
      isPresent: true,
      detectedType: values.isEmpty ? 'empty' : values.detectedType,
      isValid: values.isEmpty ? false : values.isValid,
    };
    try {
      if (editingKey) {
        await api.patch(`/environments/${environmentId}/configurations/${encodeURIComponent(editingKey.key)}`, payload);
        toast.success(`Updated metadata for "${payload.key}".`);
      } else {
        await api.post(`/environments/${environmentId}/configurations`, payload);
        toast.success(`Added metadata for "${payload.key}".`);
      }
      setKeyModalOpen(false);
      loadEnv();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save key metadata.'));
    }
  };

  const confirmDeleteKey = async () => {
    if (!deleteKeyTarget) return;
    setBusy(true);
    try {
      await api.delete(`/environments/${environmentId}/configurations/${encodeURIComponent(deleteKeyTarget.key)}`);
      toast.success(`Removed "${deleteKeyTarget.key}".`);
      setDeleteKeyTarget(null);
      loadEnv();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not remove key.'));
    } finally {
      setBusy(false);
    }
  };

  const dismissTypo = async (unexpectedKey, suggestedKey) => {
    try {
      await api.patch(`/environments/${environmentId}/typos/dismiss`, {
        unexpectedKey,
        suggestedKey,
      });
      toast.success('Typo suggestion dismissed.');
      loadEnv();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not dismiss suggestion.'));
    }
  };

  if (loading) return <SkeletonRows rows={6} />;
  if (error || !data?.environment) {
    return <ErrorBanner message={error || 'Environment not found.'} onRetry={loadEnv} />;
  }

  const { environment, currentSnapshot, latestReport } = data;
  const metadata = currentSnapshot?.configurationMetadata || [];
  const summary = latestReport?.summary || {};
  const activeTypos = (latestReport?.typoSuggestions || []).filter((t) => !t.dismissed);

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Projects', to: '/projects' },
          { label: environment.projectName, to: `/projects/${environment.projectId}` },
          { label: environment.name },
        ]}
      />

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                {environment.name}
              </h1>
              <StatusBadge status={environment.effectiveStatus} stale={environment.isStale} />
              <button
                type="button"
                onClick={() => setRenameOpen(true)}
                aria-label="Rename environment"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {environment.type} environment · Snapshot:{' '}
              {currentSnapshot ? `v${currentSnapshot.version}` : 'None'} · Last validated:{' '}
              {formatDateTime(environment.lastValidatedAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleValidate} disabled={validating} className="btn-secondary">
              <RefreshCw className={`h-4 w-4 ${validating ? 'animate-spin' : ''}`} aria-hidden="true" />
              {validating ? 'Validating...' : 'Run Validation'}
            </button>
            <Link to={`/environments/${environmentId}/history`} className="btn-secondary">
              <History className="h-4 w-4" aria-hidden="true" />
              History ({environment.snapshotCount || 0})
            </Link>
            {latestReport && (
              <Link to={`/reports/${latestReport._id}`} className="btn-secondary">
                <FileBarChart2 className="h-4 w-4" aria-hidden="true" />
                Report
              </Link>
            )}
            <Link to={`/environments/${environmentId}/import`} className="btn-primary">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import .env
            </Link>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Readiness', value: formatScore(environment.isStale ? null : environment.lastReadinessScore) },
            { label: 'Present Keys', value: metadata.length },
            { label: 'Missing Req.', value: summary.missingRequiredCount ?? 0, danger: (summary.missingRequiredCount ?? 0) > 0 },
            { label: 'Invalid Keys', value: (summary.invalidCount ?? 0) + (summary.emptyRequiredCount ?? 0), danger: ((summary.invalidCount ?? 0) + (summary.emptyRequiredCount ?? 0)) > 0 },
            { label: 'Duplicates', value: summary.duplicateCount ?? 0, warn: (summary.duplicateCount ?? 0) > 0 },
            { label: 'Critical Issues', value: summary.criticalIssueCount ?? 0, danger: (summary.criticalIssueCount ?? 0) > 0 },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p
                className={`mt-1 text-xl font-bold ${
                  stat.danger
                    ? 'text-[#DC2626]'
                    : stat.warn
                      ? 'text-[#D97706]'
                      : 'text-slate-900 dark:text-white'
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
          <span>
            Configuration readiness is advisory and based on locally validated metadata only. It
            does not guarantee successful deployment or verify secret values on remote servers.
          </span>
        </div>
      </div>

      {/* Typo Suggestions */}
      {activeTypos.length > 0 && (
        <section className="card border-amber-200 bg-amber-50/40 p-5 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#D97706]">
            <SpellCheck2 className="h-4 w-4" aria-hidden="true" />
            Possible Typo Suggestions (Levenshtein Distance)
          </div>
          <div className="space-y-2.5">
            {activeTypos.map((t) => (
              <div
                key={`${t.unexpectedKey}-${t.suggestedKey}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-4 py-3 dark:border-amber-900/50 dark:bg-slate-900"
              >
                <div>
                  <p className="text-sm text-slate-800 dark:text-slate-100">
                    Imported key{' '}
                    <code className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-xs text-[#DC2626] dark:bg-red-950/60">
                      {t.unexpectedKey}
                    </code>{' '}
                   : did you mean{' '}
                    <code className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-xs text-[#16A34A] dark:bg-emerald-950/60">
                      {t.suggestedKey}
                    </code>
                    ?
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissTypo(t.unexpectedKey, t.suggestedKey)}
                  className="btn-secondary py-1 text-xs"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Validation Issues */}
      {latestReport?.issues?.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Validation Issues ({latestReport.issues.length})
          </h2>
          <div className="space-y-2">
            {latestReport.issues.map((issue, idx) => (
              <div
                key={`${issue.key}-${issue.type}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {issue.required ? (
                      <XCircle className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                    )}
                    <code className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {issue.key}
                    </code>
                    <SeverityBadge severity={issue.severity} />
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {issue.type.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{issue.message}</p>
                  {issue.suggestion && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Recommendation: {issue.suggestion}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Configuration Metadata Table */}
      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Stored Configuration Metadata ({metadata.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No secret values are stored or displayed here.
            </p>
          </div>
          <button type="button" onClick={openAddKey} className="btn-secondary py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Key Metadata
          </button>
        </div>

        {metadata.length === 0 ? (
          <EmptyState
            icon={Upload}
            title="No configuration metadata imported"
            description="Import a local .env file (parsed privately in your browser) or add key metadata manually."
            action={
              <Link to={`/environments/${environmentId}/import`} className="btn-primary">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Import .env File
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Variable Key</th>
                  <th className="py-2.5 pr-4">Detected Type</th>
                  <th className="py-2.5 pr-4">State</th>
                  <th className="py-2.5 pr-4">Duplicates</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {metadata.map((entry) => (
                  <tr key={entry.key}>
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {entry.key}
                      {entry.namingValid === false && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-[#D97706]">
                          Bad naming
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs uppercase text-slate-600 dark:text-slate-300">
                      {entry.detectedType}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      {entry.isEmpty ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#D97706]">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Empty
                        </span>
                      ) : entry.isValid ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-[#DC2626]">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Invalid
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      {entry.duplicateCount > 0 ? (
                        <span className="font-semibold text-[#D97706]">
                          {entry.duplicateCount} duplicate{entry.duplicateCount > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEditKey(entry)}
                          aria-label={`Edit ${entry.key}`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteKeyTarget(entry)}
                          aria-label={`Remove ${entry.key}`}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manual Key Metadata Modal */}
      <Modal
        open={keyModalOpen}
        onClose={() => setKeyModalOpen(false)}
        title={editingKey ? `Edit metadata: ${editingKey.key}` : 'Add configuration key metadata'}
        subtitle="Enter structural metadata only: NEVER enter secret values."
      >
        <form onSubmit={keyForm.handleSubmit(onSaveKey)} className="space-y-4">
          <div>
            <label htmlFor="meta-key" className="label-text">Variable key *</label>
            <input id="meta-key" placeholder="REDIS_URL" className="input-field font-mono" {...keyForm.register('key')} />
            {keyForm.formState.errors.key && (
              <p className="mt-1 text-xs text-[#DC2626]">{keyForm.formState.errors.key.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-type" className="label-text">Detected type</label>
              <select id="meta-type" className="input-field" {...keyForm.register('detectedType')}>
                <option value="string">string</option>
                <option value="number">number</option>
                <option value="boolean">boolean</option>
                <option value="url">url</option>
                <option value="email">email</option>
                <option value="port">port</option>
                <option value="json">json</option>
                <option value="empty">empty</option>
              </select>
            </div>
            <div>
              <label htmlFor="meta-dups" className="label-text">Duplicate count</label>
              <input id="meta-dups" type="number" min="0" className="input-field" {...keyForm.register('duplicateCount')} />
            </div>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]" {...keyForm.register('isEmpty')} />
              <span>Value is empty</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]" {...keyForm.register('isValid')} />
              <span>Locally validated as valid</span>
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setKeyModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={keyForm.formState.isSubmitting} className="btn-primary">Save Metadata</button>
          </div>
        </form>
      </Modal>

      {/* Rename Modal */}
      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title="Rename environment" size="sm">
        <form onSubmit={handleRename} className="space-y-4">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} className="input-field" required />
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRenameOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Rename</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteKeyTarget)}
        onClose={() => setDeleteKeyTarget(null)}
        onConfirm={confirmDeleteKey}
        loading={busy}
        title="Remove configuration key"
        message={`Remove "${deleteKeyTarget?.key}" from ${environment.name}? A new snapshot version will be created.`}
        confirmLabel="Remove Key"
      />
    </div>
  );
}

