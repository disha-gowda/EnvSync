import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, ShieldAlert, Trash2, Edit3, ToggleLeft, ToggleRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.jsx';
import { SeverityBadge } from '../components/common/StatusBadge.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { SkeletonRows } from '../components/common/Skeleton.jsx';
import { extractApiError } from '../utils/format.js';

const ENV_OPTIONS = ['Development', 'Testing', 'Staging', 'Production'];

const ruleSchema = z.object({
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z_][A-Z0-9_]*$/, 'Must be UPPER_SNAKE_CASE (e.g., DATABASE_URL).'),
  description: z.string().trim().max(300).optional().default(''),
  required: z.boolean().default(true),
  expectedType: z.enum(['string', 'number', 'boolean', 'url', 'email', 'port', 'json']),
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  applicableEnvironments: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
});

export function RulesPage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [rules, setRules] = useState([]);
  const [ruleVersion, setRuleVersion] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const form = useForm({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      key: '',
      description: '',
      required: true,
      expectedType: 'string',
      severity: 'High',
      applicableEnvironments: [],
      enabled: true,
    },
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, ruleRes] = await Promise.all([
        api.get(`/projects/${projectId}`),
        api.get(`/projects/${projectId}/rules`),
      ]);
      setProject(projRes.data?.data?.project || null);
      setRules(ruleRes.data?.data?.rules || []);
      setRuleVersion(ruleRes.data?.data?.ruleVersion || 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load configuration rules.'));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingRule(null);
    form.reset({
      key: '',
      description: '',
      required: true,
      expectedType: 'string',
      severity: 'High',
      applicableEnvironments: [],
      enabled: true,
    });
    setModalOpen(true);
  };

  const openEdit = (rule) => {
    setEditingRule(rule);
    form.reset({
      key: rule.key,
      description: rule.description || '',
      required: rule.required,
      expectedType: rule.expectedType,
      severity: rule.severity,
      applicableEnvironments: rule.applicableEnvironments || [],
      enabled: rule.enabled,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    try {
      if (editingRule) {
        await api.patch(`/rules/${editingRule._id}`, values);
        toast.success('Rule updated. Environments marked stale until revalidated.');
      } else {
        await api.post(`/projects/${projectId}/rules`, values);
        toast.success('Rule created. Revalidate environments to refresh readiness.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save rule.'));
    }
  };

  const toggleRule = async (rule) => {
    try {
      await api.patch(`/rules/${rule._id}`, { enabled: !rule.enabled });
      toast.success(`Rule "${rule.key}" ${rule.enabled ? 'disabled' : 'enabled'}.`);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to toggle rule.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/rules/${deleteTarget._id}`);
      toast.success(`Deleted rule "${deleteTarget.key}".`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete rule.'));
    } finally {
      setDeleting(false);
    }
  };

  const toggleEnvScope = (envName) => {
    const current = form.getValues('applicableEnvironments') || [];
    if (current.includes(envName)) {
      form.setValue('applicableEnvironments', current.filter((e) => e !== envName));
    } else {
      form.setValue('applicableEnvironments', [...current, envName]);
    }
  };

  const selectedEnvs = form.watch('applicableEnvironments') || [];

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Projects', to: '/projects' },
          { label: project?.name || 'Project', to: `/projects/${projectId}` },
          { label: 'Configuration Rules' },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Configuration Rules</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Schema version v{ruleVersion}. Changing rules marks existing validations stale until revalidated.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Rule
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No rules defined yet"
          description="Define required environment variables (e.g., DATABASE_URL, JWT_SECRET, PORT) so EnvSync can score deployment readiness."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create First Rule
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Variable Key</th>
                  <th className="px-4 py-3">Requirement</th>
                  <th className="px-4 py-3">Expected Type</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rules.map((rule) => (
                  <tr key={rule._id} className={!rule.enabled ? 'opacity-55' : ''}>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {rule.key}
                      </p>
                      {rule.description && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {rule.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${rule.required
                            ? 'bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                      >
                        {rule.required ? 'Required' : 'Optional'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase text-slate-700 dark:text-slate-300">
                      {rule.expectedType}
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={rule.severity} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {rule.applicableEnvironments?.length > 0
                        ? rule.applicableEnvironments.join(', ')
                        : 'All environments'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleRule(rule)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#4F46E5] dark:text-slate-300"
                      >
                        {rule.enabled ? (
                          <>
                            <ToggleRight className="h-5 w-5 text-[#16A34A]" /> Enabled
                          </>
                        ) : (
                          <>
                            <ToggleLeft className="h-5 w-5 text-slate-400" /> Disabled
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(rule)}
                          aria-label={`Edit rule ${rule.key}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rule)}
                          aria-label={`Delete rule ${rule.key}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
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
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? `Edit rule: ${editingRule.key}` : 'Create configuration rule'}
        subtitle="Variable keys follow UPPER_SNAKE_CASE naming conventions."
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="rule-key" className="label-text">Variable name *</label>
            <input
              id="rule-key"
              placeholder="DATABASE_URL"
              className="input-field font-mono uppercase"
              {...form.register('key')}
            />
            {form.formState.errors.key && (
              <p className="mt-1 text-xs text-[#DC2626]">{form.formState.errors.key.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="rule-desc" className="label-text">Description</label>
            <input
              id="rule-desc"
              placeholder="Primary database connection string"
              className="input-field"
              {...form.register('description')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rule-type" className="label-text">Expected type</label>
              <select id="rule-type" className="input-field" {...form.register('expectedType')}>
                <option value="string">String</option>
                <option value="number">Number</option>
                <option value="boolean">Boolean</option>
                <option value="url">URL</option>
                <option value="email">Email</option>
                <option value="port">Port (1–65535)</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <div>
              <label htmlFor="rule-severity" className="label-text">Severity level</label>
              <select id="rule-severity" className="input-field" {...form.register('severity')}>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-[#4F46E5]"
              {...form.register('required')}
            />
            <span>Required variable (failure blocks deployment readiness)</span>
          </label>

          <div>
            <p className="label-text">Applicable environments (leave empty for all)</p>
            <div className="flex flex-wrap gap-2">
              {ENV_OPTIONS.map((envName) => {
                const active = selectedEnvs.includes(envName);
                return (
                  <button
                    key={envName}
                    type="button"
                    onClick={() => toggleEnvScope(envName)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${active
                        ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                  >
                    {envName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={form.formState.isSubmitting} className="btn-primary">
              {editingRule ? 'Save Rule' : 'Create Rule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete configuration rule"
        message={`Delete rule "${deleteTarget?.key}"? Environments will be marked stale until revalidated.`}
        confirmLabel="Delete Rule"
      />
    </div>
  );
}

}

