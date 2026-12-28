import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Layers,
  KeyRound,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Gauge,
  Plus,
  GitCompareArrows,
  Search,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { api } from '../api/client.js';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { SkeletonCard, SkeletonRows } from '../components/common/Skeleton.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import {
  extractApiError,
  formatRelativeTime,
  formatScore,
  humanizeAction,
} from '../utils/format.js';

const BAR_COLORS = {
  READY: '#16A34A',
  WARNING: '#D97706',
  BLOCKED: '#DC2626',
  NOT_EVALUATED: '#64748B',
};

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('severity');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard');
      setData(res.data?.data || null);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load dashboard analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const filteredAttention = useMemo(() => {
    const items = data?.projectsRequiringAttention || [];
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesSearch = !q || item.projectName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
    if (sortBy === 'name') {
      list.sort((a, b) => a.projectName.localeCompare(b.projectName));
    } else if (sortBy === 'missing') {
      list.sort((a, b) => b.missingCount - a.missingCount);
    }
    return list;
  }, [data, search, statusFilter, sortBy]);

  const filteredReports = useMemo(() => {
    const items = data?.recentReports || [];
    const q = search.trim().toLowerCase();
    return items.filter((rep) => {
      const matchesSearch =
        !q ||
        rep.projectName.toLowerCase().includes(q) ||
        rep.environmentName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || rep.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [data, search, statusFilter]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
        <SkeletonRows rows={6} />
      </div>
    );
  }

  const cards = data?.cards || {};
  const kpiItems = [
    { label: 'Total Projects', value: cards.totalProjects ?? 0, icon: FolderKanban, tone: 'text-[#4F46E5]' },
    { label: 'Total Environments', value: cards.totalEnvironments ?? 0, icon: Layers, tone: 'text-sky-600' },
    { label: 'Configuration Keys', value: cards.totalConfigurationKeys ?? 0, icon: KeyRound, tone: 'text-slate-700 dark:text-slate-200' },
    { label: 'Missing Required', value: cards.missingRequiredConfigurations ?? 0, icon: AlertOctagon, tone: 'text-[#DC2626]' },
    { label: 'Invalid / Empty', value: cards.invalidConfigurations ?? 0, icon: AlertTriangle, tone: 'text-[#D97706]' },
    { label: 'Ready Environments', value: cards.deploymentReadyEnvironments ?? 0, icon: CheckCircle2, tone: 'text-[#16A34A]' },
    { label: 'Blocked Environments', value: cards.blockedEnvironments ?? 0, icon: XCircle, tone: 'text-[#DC2626]' },
    { label: 'Avg Readiness', value: formatScore(cards.averageReadiness), icon: Gauge, tone: 'text-[#4F46E5]' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live environment configuration health and deployment readiness metrics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={fetchDashboard} className="btn-secondary">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
          <Link to="/compare" className="btn-secondary">
            <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
            Compare
          </Link>
          <Link to="/projects" className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Project
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchDashboard} />}

      {/* KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary metrics">
        {kpiItems.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card p-5 transition hover:border-slate-300 dark:hover:border-slate-700">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {label}
              </p>
              <Icon className={`h-4 w-4 ${tone}`} aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {value}
            </p>
          </div>
        ))}
      </section>

      {cards.totalProjects === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects audited yet"
          description="Create your first project to define configuration rules, import sanitized .env metadata, and track deployment readiness."
          action={
            <Link to="/projects" className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first project
            </Link>
          }
        />
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Environment Readiness (%)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Percentage of applicable required variables passing validation checks
              </p>
              <div className="mt-4 h-64">
                {data?.environmentReadinessChart?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.environmentReadinessChart} margin={{ top: 8, right: 8, left: -16, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="environmentName"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        angle={-15}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(val) => [`${val}%`, 'Readiness']}
                        contentStyle={{ borderRadius: '8px', borderColor: '#cbd5e1', fontSize: '12px' }}
                      />
                      <Bar dataKey="readiness" radius={[6, 6, 0, 0]} maxBarSize={44}>
                        {data.environmentReadinessChart.map((entry, idx) => (
                          <Cell key={idx} fill={BAR_COLORS[entry.status] || '#4F46E5'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    Import metadata to visualize environment readiness.
                  </div>
                )}
              </div>
            </div>

            <div className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Configuration Health
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Environments grouped by readiness gate status
              </p>
              <div className="mt-4 h-52">
                {data?.healthBreakdown?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.healthBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {data.healthBreakdown.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    No environment data available.
                  </div>
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(data?.healthBreakdown || []).map((item) => (
                  <div key={item.key} className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/60">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Trend chart */}
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Configuration Changes (Last 14 Days)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Number of metadata snapshot versions recorded per day
            </p>
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.changesOverTime || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="envsyncChanges" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="changes"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#envsyncChanges)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Search / filter bar for tables */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter projects & reports..."
                className="input-field pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="input-field w-auto"
            >
              <option value="ALL">All Statuses</option>
              <option value="BLOCKED">Blocked</option>
              <option value="WARNING">Warning</option>
              <option value="READY">Ready</option>
              <option value="NOT_EVALUATED">Not Evaluated</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort attention list"
              className="input-field w-auto"
            >
              <option value="severity">Sort: Severity</option>
              <option value="missing">Sort: Missing Keys</option>
              <option value="name">Sort: Project Name</option>
            </select>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Projects Requiring Attention */}
            <div className="card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Projects Requiring Attention
                </h2>
                <Link to="/projects" className="text-xs font-medium text-[#4F46E5] hover:underline dark:text-indigo-400">
                  View all
                </Link>
              </div>
              {filteredAttention.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No projects match your current filter.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAttention.map((item) => (
                    <li key={item.projectId} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <Link
                          to={`/projects/${item.projectId}`}
                          className="truncate text-sm font-semibold text-slate-900 hover:text-[#4F46E5] dark:text-white dark:hover:text-indigo-400"
                        >
                          {item.projectName}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {item.blockedCount > 0 && `${item.blockedCount} blocked · `}
                          {item.warningCount > 0 && `${item.warningCount} warning · `}
                          {item.staleCount > 0 && `${item.staleCount} stale · `}
                          {item.missingCount} missing required
                        </p>
                      </div>
                      <StatusBadge status={item.status} size="xs" />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Recent Validation Reports */}
            <div className="card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Validation Reports
                </h2>
                <Link to="/reports" className="text-xs font-medium text-[#4F46E5] hover:underline dark:text-indigo-400">
                  View all
                </Link>
              </div>
              {filteredReports.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No validation reports match your filter.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReports.map((rep) => (
                    <li key={rep._id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <Link
                          to={`/reports/${rep._id}`}
                          className="truncate text-sm font-semibold text-slate-900 hover:text-[#4F46E5] dark:text-white dark:hover:text-indigo-400"
                        >
                          {rep.projectName} · {rep.environmentName}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Score: {formatScore(rep.readinessScore)} · {formatRelativeTime(rep.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={rep.status} stale={rep.isStale} size="xs" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Activity Timeline
              </h2>
              <Link to="/activity" className="text-xs font-medium text-[#4F46E5] hover:underline dark:text-indigo-400">
                Full log
              </Link>
            </div>
            {(data?.recentActivity || []).length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No activity recorded yet.</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
                {data.recentActivity.slice(0, 6).map((act) => (
                  <li key={act._id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#4F46E5]" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {humanizeAction(act.action)}
                        {act.sanitizedDetails?.projectName && (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            — {act.sanitizedDetails.projectName}
                          </span>
                        )}
                        {act.sanitizedDetails?.environmentName && (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            ({act.sanitizedDetails.environmentName})
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  );
}

