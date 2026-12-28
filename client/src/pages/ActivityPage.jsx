import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError, formatDateTime, humanizeAction } from '../utils/format.js';

export function ActivityPage() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const fetchActivity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/activity', { params: { search, limit: 50 } });
      setActivities(res.data?.data?.activities || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchActivity, 150);
    return () => clearTimeout(t);
  }, [fetchActivity]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Activity Audit Log</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Sanitized record of configuration, rule, project, and authentication events.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search action, project, environment, or key..."
          className="input-field pl-9"
        />
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchActivity} />}

      {loading ? (
        <SkeletonRows rows={6} />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity logs found"
          description="Actions such as project creation, rule edits, and .env imports appear here."
        />
      ) : (
        <div className="card divide-y divide-slate-100 dark:divide-slate-800">
          {activities.map((item) => (
            <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {humanizeAction(item.action)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {Object.entries(item.sanitizedDetails || {})
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(' · ') || 'No additional details'}
                </p>
              </div>
              <span className="text-xs text-slate-400">{formatDateTime(item.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

