import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

const STATUS_MAP = {
  READY: {
    label: 'Ready',
    icon: CheckCircle2,
    classes:
      'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-900',
  },
  WARNING: {
    label: 'Warning',
    icon: AlertTriangle,
    classes:
      'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-900',
  },
  BLOCKED: {
    label: 'Blocked',
    icon: XCircle,
    classes:
      'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-900',
  },
  NOT_EVALUATED: {
    label: 'Not Evaluated',
    icon: Clock,
    classes:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export function StatusBadge({ status = 'NOT_EVALUATED', stale = false, size = 'sm' }) {
  const effective = stale ? 'NOT_EVALUATED' : status || 'NOT_EVALUATED';
  const cfg = STATUS_MAP[effective] || STATUS_MAP.NOT_EVALUATED;
  const Icon = cfg.icon;
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${sizeClass} ${cfg.classes}`}
    >
      <Icon className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      <span>{stale ? 'Stale — Revalidate' : cfg.label}</span>
    </span>
  );
}

const SEVERITY_MAP = {
  Critical: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-900',
  High: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-400 dark:border-orange-900',
  Medium: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-900',
  Low: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function SeverityBadge({ severity = 'Medium' }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${SEVERITY_MAP[severity] || SEVERITY_MAP.Medium}`}
    >
      {severity}
    </span>
  );
}

