import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

const STATUS_MAP = {
  READY: {
    label: 'Ready',
    icon: CheckCircle2,
    classes:
      'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#0B2619] dark:text-[#4ADE80] dark:border-[#14532D]',
  },
  WARNING: {
    label: 'Warning',
    icon: AlertTriangle,
    classes:
      'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-[#271E0A] dark:text-[#FBBF24] dark:border-[#78350F]',
  },
  BLOCKED: {
    label: 'Blocked',
    icon: XCircle,
    classes:
      'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1215] dark:text-[#F87171] dark:border-[#7F1D1D]',
  },
  NOT_EVALUATED: {
    label: 'Not Evaluated',
    icon: Clock,
    classes:
      'bg-[#ECEFF3] text-[#4B5563] border-[#D8DCE3] dark:bg-[#22262C] dark:text-[#9CA3AF] dark:border-[#343A43]',
  },
};

export function StatusBadge({ status = 'NOT_EVALUATED', stale = false, size = 'sm' }) {
  const effective = stale ? 'NOT_EVALUATED' : status || 'NOT_EVALUATED';
  const cfg = STATUS_MAP[effective] || STATUS_MAP.NOT_EVALUATED;
  const Icon = cfg.icon;
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-medium ${sizeClass} ${cfg.classes}`}
    >
      <Icon className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      <span>{stale ? 'Stale: Revalidate' : cfg.label}</span>
    </span>
  );
}

const SEVERITY_MAP = {
  Critical:
    'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1215] dark:text-[#F87171] dark:border-[#7F1D1D]',
  High:
    'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] dark:bg-[#2A180D] dark:text-[#FB923C] dark:border-[#7C2D12]',
  Medium:
    'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-[#271E0A] dark:text-[#FBBF24] dark:border-[#78350F]',
  Low:
    'bg-[#ECEFF3] text-[#4B5563] border-[#D8DCE3] dark:bg-[#22262C] dark:text-[#9CA3AF] dark:border-[#343A43]',
};

export function SeverityBadge({ severity = 'Medium' }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${SEVERITY_MAP[severity] || SEVERITY_MAP.Medium}`}
    >
      {severity}
    </span>
  );
}
