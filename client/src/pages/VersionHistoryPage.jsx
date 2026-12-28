import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { History, RotateCcw, GitCompareArrows, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError, formatDateTime, formatScore } from '../utils/format.js';

export function VersionHistoryPage() {
  const { environmentId } = useParams();
  const [envInfo, setEnvInfo] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [detailSnapshot, setDetailSnapshot] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [diffResult, setDiffResult] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [envRes, histRes] = await Promise.all([
        api.get(`/environments/${environmentId}`),
        api.get(`/environments/${environmentId}/history`),
      ]);
      setEnvInfo(envRes.data?.data?.environment || null);
      setSnapshots(histRes.data?.data?.snapshots || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load version history.'));
    } finally {
      setLoading(false);
    }
  }, [environmentId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await api.post(`/snapshots/${restoreTarget._id}/restore`);
      toast.success(res.data?.message || 'Metadata snapshot restored as a new version.');
      setRestoreTarget(null);
      loadHistory();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to restore snapshot.'));
    } finally {
      setRestoring(false);
    }
  };

  const toggleCompareSelection = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const runSnapshotDiff = async () => {
    if (compareIds.length !== 2) return;
    try {
      const res = await api.post('/snapshots/compare', {
        sourceSnapshotId: compareIds[0],
        targetSnapshotId: compareIds[1],
      });
      setDiffResult(res.data?.data || null);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to compare snapshots.'));
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Projects', to: '/projects' },
          { label: envInfo?.projectName || 'Project', to: envInfo ? `/projects/${envInfo.projectId}` : '/projects' },
          { label: envInfo?.name || 'Environment', to: `/environments/${environmentId}` },
          { label: 'Version History' },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Configuration Version History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Metadata-only snapshots. Restoring creates a new version and never restores secret values.
          </p>
        </div>
        {compareIds.length === 2 && (
          <button type="button" onClick={runSnapshotDiff} className="btn-primary">
            <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
            Compare Selected Versions
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadHistory} />}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : snapshots.length === 0 ? (
        <EmptyState
          icon={History}
          title="No configuration history yet"
          description="Import configuration metadata or add keys to create versioned snapshots."
        />
      ) : (
        <div className="space-y-3">
          {snapshots.map((snap, idx) => {
            const isSelected = compareIds.includes(snap._id);
            return (
              <div
                key={snap._id}
                className={`card flex flex-wrap items-center justify-between gap-4 p-5 ${
                  isSelected ? 'border-[#4F46E5] ring-1 ring-indigo-500/30' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleCompareSelection(snap._id)}
                    aria-label={`Select version ${snap.version} for comparison`}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-[#4F46E5]"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        v{snap.version}
                      </span>
                      {idx === 0 && (
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
                          Current
                        </span>
                      )}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {snap.source}
                      </span>
                      {snap.restoredFromVersion && (
                        <span className="text-xs text-slate-500">
                          from v{snap.restoredFromVersion}
                        </span>
                      )}
                      <StatusBadge status={snap.validationSummary?.status || 'NOT_EVALUATED'} size="xs" />
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {snap.keyCount} keys · Readiness: {formatScore(snap.validationSummary?.readinessScore)} ·{' '}
                      By {snap.createdBy?.name || 'User'} · {formatDateTime(snap.createdAt)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      +{snap.changes?.added?.length || 0} added · −{snap.changes?.removed?.length || 0} removed ·{' '}
                      ~{snap.changes?.modified?.length || 0} modified
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailSnapshot(snap)}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Details
                  </button>
                  {idx !== 0 && (
                    <button
                      type="button"
                      onClick={() => setRestoreTarget(snap)}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Restore Metadata
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Snapshot Details Modal */}
      <Modal
        open={Boolean(detailSnapshot)}
        onClose={() => setDetailSnapshot(null)}
        title={detailSnapshot ? `Snapshot v${detailSnapshot.version} Metadata` : 'Snapshot'}
        subtitle="Sanitized metadata snapshot — secret values are never stored."
        size="lg"
      >
        {detailSnapshot && (
          <div className="space-y-4">
            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/40">
                <p className="font-semibold text-[#16A34A]">Added ({detailSnapshot.changes?.added?.length || 0})</p>
                <p className="mt-1 font-mono">{detailSnapshot.changes?.added?.join(', ') || 'None'}</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3 dark:bg-red-950/40">
                <p className="font-semibold text-[#DC2626]">Removed ({detailSnapshot.changes?.removed?.length || 0})</p>
                <p className="mt-1 font-mono">{detailSnapshot.changes?.removed?.join(', ') || 'None'}</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/40">
                <p className="font-semibold text-[#D97706]">Modified ({detailSnapshot.changes?.modified?.length || 0})</p>
                <p className="mt-1 font-mono">{detailSnapshot.changes?.modified?.join(', ') || 'None'}</p>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">Key</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Valid</th>
                    <th className="px-3 py-2">Duplicates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(detailSnapshot.configurationMetadata || []).map((m) => (
                    <tr key={m.key}>
                      <td className="px-3 py-2 font-mono font-semibold">{m.key}</td>
                      <td className="px-3 py-2 uppercase">{m.detectedType}</td>
                      <td className="px-3 py-2">{m.isEmpty ? 'Empty' : m.isValid ? 'Yes' : 'No'}</td>
                      <td className="px-3 py-2">{m.duplicateCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Diff Modal */}
      <Modal
        open={Boolean(diffResult)}
        onClose={() => setDiffResult(null)}
        title={diffResult ? `Diff: v${diffResult.sourceVersion} → v${diffResult.targetVersion}` : 'Snapshot Diff'}
      >
        {diffResult && (
          <div className="space-y-3 text-sm">
            <div>
              <p className="font-semibold text-[#16A34A]">Added ({diffResult.diff.added.length})</p>
              <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                {diffResult.diff.added.join(', ') || 'None'}
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#DC2626]">Removed ({diffResult.diff.removed.length})</p>
              <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                {diffResult.diff.removed.join(', ') || 'None'}
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#D97706]">Modified ({diffResult.diff.modified.length})</p>
              <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                {diffResult.diff.modified.join(', ') || 'None'}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
        loading={restoring}
        variant="primary"
        title={`Restore metadata from v${restoreTarget?.version}?`}
        message="This will create a new snapshot version using the saved metadata structure without deleting history. Actual secret values are never stored or restored."
        confirmLabel="Restore as New Version"
      />
    </div>
  );
}

