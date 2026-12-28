import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  Layers,
  ShieldAlert,
  GitCompareArrows,
  Edit3,
  Trash2,
  ExternalLink,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError, formatRelativeTime, formatScore } from '../utils/format.js';

const envSchema = z.object({
  name: z.string().trim().min(1, 'Environment name is required.').max(60),
  type: z.enum(['Development', 'Testing', 'Staging', 'Production', 'Custom']),
});

const editProjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().default(''),
  technologyStack: z.string().trim().max(160).optional().default(''),
  repositoryUrl: z
    .string()
    .trim()
    .refine((v) => !v || /^https?:\/\//i.test(v), 'Must start with http:// or https://')
    .optional()
    .default(''),
});

export function ProjectDetailsPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [deleteEnvTarget, setDeleteEnvTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const envForm = useForm({
    resolver: zodResolver(envSchema),
    defaultValues: { name: '', type: 'Custom' },
  });

  const editForm = useForm({
    resolver: zodResolver(editProjectSchema),
    defaultValues: { name: '', description: '', technologyStack: '', repositoryUrl: '' },
  });

  const fetchProject = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/projects/${projectId}`);
      setData(res.data?.data || null);
      const p = res.data?.data?.project;
      if (p) {
        editForm.reset({
          name: p.name,
          description: p.description || '',
          technologyStack: p.technologyStack || '',
          repositoryUrl: p.repositoryUrl || '',
        });
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load project details.'));
    } finally {
      setLoading(false);
    }
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchProject();
  }, [fetchProject]);

  const handleCreateEnv = async (values) => {
    try {
      await api.post(`/projects/${projectId}/environments`, values);
      toast.success(`Environment "${values.name}" created.`);
      envForm.reset({ name: '', type: 'Custom' });
      setEnvModalOpen(false);
      fetchProject();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create environment.'));
    }
  };

  const handleUpdateProject = async (values) => {
    try {
      await api.patch(`/projects/${projectId}`, values);
      toast.success('Project details updated.');
      setEditModalOpen(false);
      fetchProject();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update project.'));
    }
  };

  const handleDeleteProject = async () => {
    setBusy(true);
    try {
      await api.delete(`/projects/${projectId}`);
      toast.success('Project deleted.');
      navigate('/projects', { replace: true });
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete project.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEnv = async () => {
    if (!deleteEnvTarget) return;
    setBusy(true);
    try {
      await api.delete(`/environments/${deleteEnvTarget._id}`);
      toast.success(`Deleted environment "${deleteEnvTarget.name}".`);
      setDeleteEnvTarget(null);
      fetchProject();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete environment.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <SkeletonRows rows={6} />;
  if (error || !data?.project) {
    return <ErrorBanner message={error || 'Project not found.'} onRetry={fetchProject} />;
  }

  const { project, environments = [], rules = [], recentReports = [] } = data;

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Projects', to: '/projects' }, { label: project.name }]} />

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{project.name}</h1>
              <StatusBadge status={project.healthStatus} />
            </div>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {project.description || 'No description provided.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              {project.technologyStack && (
                <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {project.technologyStack}
                </span>
              )}
              <span>Rule schema v{project.ruleVersion}</span>
              <span>Readiness: {formatScore(project.readinessScore)}</span>
              {project.repositoryUrl && (
                <a
                  href={project.repositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline dark:text-indigo-400"
                >
                  Repository <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/projects/${project._id}/rules`} className="btn-secondary">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Rules ({rules.length})
            </Link>
            <Link to={`/compare?projectId=${project._id}`} className="btn-secondary">
              <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
              Compare
            </Link>
            <button type="button" onClick={() => setEditModalOpen(true)} className="btn-secondary">
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteProjectOpen(true)}
              aria-label="Delete project"
              className="btn-secondary text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Environments Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Environments ({environments.length})
          </h2>
          <button type="button" onClick={() => setEnvModalOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Environment
          </button>
        </div>

        {environments.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No environments configured"
            description="Create environments such as Development, Staging, or Production to begin importing configuration metadata."
            action={
              <button type="button" onClick={() => setEnvModalOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Environment
              </button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {environments.map((env) => (
              <div key={env._id} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      to={`/environments/${env._id}`}
                      className="text-base font-semibold text-slate-900 hover:text-[#4F46E5] dark:text-white dark:hover:text-indigo-400"
                    >
                      {env.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Type: {env.type} · Version: {env.currentVersion ? `v${env.currentVersion}` : 'None'}
                    </p>
                  </div>
                  <StatusBadge status={env.effectiveStatus} stale={env.isStale} size="xs" />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/50">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Keys</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{env.keyCount}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Readiness</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatScore(env.isStale ? null : env.lastReadinessScore)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Validated</p>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {formatRelativeTime(env.lastValidatedAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link to={`/environments/${env._id}`} className="btn-secondary py-1.5 text-xs">
                      Manage
                    </Link>
                    <Link to={`/environments/${env._id}/import`} className="btn-primary py-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Import .env
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteEnvTarget(env)}
                    aria-label={`Delete environment ${env.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent reports */}
      {recentReports.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Recent Validation Reports
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Environment</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 pr-4">Missing / Invalid</th>
                  <th className="py-2 pr-4">Generated</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentReports.map((rep) => (
                  <tr key={rep._id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">
                      {rep.environmentName}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={rep.status} stale={rep.isStale} size="xs" />
                    </td>
                    <td className="py-2.5 pr-4">{formatScore(rep.readinessScore)}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 dark:text-slate-400">
                      {rep.summary?.missingRequiredCount || 0} missing · {rep.summary?.invalidCount || 0} invalid
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">
                      {formatRelativeTime(rep.createdAt)}
                    </td>
                    <td className="py-2.5 text-right">
                      <Link
                        to={`/reports/${rep._id}`}
                        className="text-xs font-semibold text-[#4F46E5] hover:underline dark:text-indigo-400"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Environment Modal */}
      <Modal
        open={envModalOpen}
        onClose={() => setEnvModalOpen(false)}
        title="Add environment"
        subtitle="Environment names must be unique within this project."
      >
        <form onSubmit={envForm.handleSubmit(handleCreateEnv)} className="space-y-4">
          <div>
            <label htmlFor="env-name" className="label-text">
              Environment name *
            </label>
            <input
              id="env-name"
              placeholder="e.g., QA, Preview, Production-EU"
              className="input-field"
              {...envForm.register('name')}
            />
            {envForm.formState.errors.name && (
              <p className="mt-1 text-xs text-[#DC2626]">{envForm.formState.errors.name.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="env-type" className="label-text">
              Type
            </label>
            <select id="env-type" className="input-field" {...envForm.register('type')}>
              <option value="Development">Development</option>
              <option value="Testing">Testing</option>
              <option value="Staging">Staging</option>
              <option value="Production">Production</option>
              <option value="Custom">Custom</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEnvModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={envForm.formState.isSubmitting} className="btn-primary">
              Create Environment
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Project Modal */}
      <Modal open={editModalOpen} onClose={() => setEditModalOpen(false)} title="Edit project">
        <form onSubmit={editForm.handleSubmit(handleUpdateProject)} className="space-y-4">
          <div>
            <label htmlFor="edit-name" className="label-text">Project name *</label>
            <input id="edit-name" className="input-field" {...editForm.register('name')} />
          </div>
          <div>
            <label htmlFor="edit-desc" className="label-text">Description</label>
            <textarea id="edit-desc" rows={2} className="input-field" {...editForm.register('description')} />
          </div>
          <div>
            <label htmlFor="edit-stack" className="label-text">Technology stack</label>
            <input id="edit-stack" className="input-field" {...editForm.register('technologyStack')} />
          </div>
          <div>
            <label htmlFor="edit-repo" className="label-text">Repository URL</label>
            <input id="edit-repo" className="input-field" {...editForm.register('repositoryUrl')} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEditModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={editForm.formState.isSubmitting} className="btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteProjectOpen}
        onClose={() => setDeleteProjectOpen(false)}
        onConfirm={handleDeleteProject}
        loading={busy}
        title="Delete project"
        message={`Permanently delete "${project.name}" along with all environments, rules, snapshots, and reports?`}
        confirmLabel="Delete Project"
      />

      <ConfirmDialog
        open={Boolean(deleteEnvTarget)}
        onClose={() => setDeleteEnvTarget(null)}
        onConfirm={handleDeleteEnv}
        loading={busy}
        title="Delete environment"
        message={`Permanently delete "${deleteEnvTarget?.name}" and its snapshot history?`}
        confirmLabel="Delete Environment"
      />
    </div>
  );
}

