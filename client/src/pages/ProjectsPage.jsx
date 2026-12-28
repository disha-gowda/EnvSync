import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, FolderKanban, Trash2, ArrowUpRight, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Modal } from '../components/common/Modal.jsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonCard } from '../components/common/Skeleton.jsx';
import { extractApiError, formatRelativeTime, formatScore } from '../utils/format.js';

const projectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters.').max(100),
  description: z.string().trim().max(500).optional().default(''),
  technologyStack: z.string().trim().max(160).optional().default(''),
  repositoryUrl: z
    .string()
    .trim()
    .refine((v) => !v || /^https?:\/\//i.test(v), 'Repository URL must start with http:// or https://')
    .optional()
    .default(''),
  createDefaultEnvironments: z.boolean().default(true),
});

export function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('updatedAt');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: '',
      description: '',
      technologyStack: '',
      repositoryUrl: '',
      createDefaultEnvironments: true,
    },
  });

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/projects', {
        params: { search, status: statusFilter, sort: sortBy },
      });
      setProjects(res.data?.data?.projects || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load projects.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy]);

  useEffect(() => {
    const timer = setTimeout(fetchProjects, 150);
    return () => clearTimeout(timer);
  }, [fetchProjects]);

  const onCreate = async (values) => {
    try {
      await api.post('/projects', values);
      toast.success('Project created successfully.');
      reset();
      setCreateOpen(false);
      fetchProjects();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create project.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/projects/${deleteTarget._id}`);
      toast.success(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      fetchProjects();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete project.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Projects
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage services and monitor environment readiness across teams.
          </p>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Project
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, stack, or description..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter projects by readiness"
          className="input-field w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="READY">Ready</option>
          <option value="WARNING">Warning</option>
          <option value="BLOCKED">Blocked</option>
          <option value="NOT_EVALUATED">Not Evaluated</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort projects"
          className="input-field w-auto"
        >
          <option value="updatedAt">Recently Updated</option>
          <option value="name">Name (A–Z)</option>
          <option value="readiness">Readiness Score</option>
          <option value="missing">Missing Keys</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchProjects} />}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description={
            search || statusFilter !== 'ALL'
              ? 'Try adjusting your search query or readiness filter.'
              : 'Create your first project to organize environments and define configuration rules.'
          }
          action={
            <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Project
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <div
              key={project._id}
              className="card flex flex-col justify-between p-5 transition hover:border-indigo-300 dark:hover:border-indigo-700"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/projects/${project._id}`}
                    className="text-base font-semibold text-slate-900 hover:text-[#4F46E5] dark:text-white dark:hover:text-indigo-400"
                  >
                    {project.name}
                  </Link>
                  <StatusBadge status={project.healthStatus} size="xs" />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {project.description || 'No description provided.'}
                </p>
                {project.technologyStack && (
                  <p className="mt-3 inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {project.technologyStack}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/50">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Envs</p>
                    <p className="mt-0.5 flex items-center justify-center gap-1 text-sm font-bold text-slate-900 dark:text-white">
                      <Layers className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {project.environmentCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Readiness</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {formatScore(project.readinessScore)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Missing</p>
                    <p
                      className={`mt-0.5 text-sm font-bold ${
                        project.missingKeysCount > 0 ? 'text-[#DC2626]' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {project.missingKeysCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="text-[11px] text-slate-400">
                  Updated {formatRelativeTime(project.updatedAt)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(project)}
                    aria-label={`Delete ${project.name}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <Link
                    to={`/projects/${project._id}`}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                  >
                    Open
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create new project"
        subtitle="Define a service to audit its environment configuration metadata."
      >
        <form onSubmit={handleSubmit(onCreate)} noValidate className="space-y-4">
          <div>
            <label htmlFor="project-name" className="label-text">
              Project name *
            </label>
            <input
              id="project-name"
              placeholder="e.g., Payment Gateway Service"
              className="input-field"
              {...register('name')}
            />
            {errors.name && <p className="mt-1 text-xs text-[#DC2626]">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="project-desc" className="label-text">
              Description
            </label>
            <textarea
              id="project-desc"
              rows={2}
              placeholder="Short summary of this service or application..."
              className="input-field"
              {...register('description')}
            />
          </div>

          <div>
            <label htmlFor="project-stack" className="label-text">
              Technology stack
            </label>
            <input
              id="project-stack"
              placeholder="e.g., Node.js, Express, MongoDB, React"
              className="input-field"
              {...register('technologyStack')}
            />
          </div>

          <div>
            <label htmlFor="project-repo" className="label-text">
              Repository URL (optional)
            </label>
            <input
              id="project-repo"
              type="url"
              placeholder="https://github.com/org/service"
              className="input-field"
              {...register('repositoryUrl')}
            />
            {errors.repositoryUrl && (
              <p className="mt-1 text-xs text-[#DC2626]">{errors.repositoryUrl.message}</p>
            )}
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-800/50">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#4F46E5]"
              {...register('createDefaultEnvironments')}
            />
            <span>
              <span className="block font-medium text-slate-800 dark:text-slate-100">
                Auto-create standard environments
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Automatically provision Development, Testing, Staging, and Production.
              </span>
            </span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete project"
        message={`Deleting "${deleteTarget?.name}" will permanently remove all its environments, configuration rules, snapshots, and validation reports.`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}

