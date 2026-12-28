export function formatDateTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDateTime(value);
}

export function formatScore(score) {
  if (score === null || score === undefined) return '-';
  return `${score}%`;
}

export function humanizeAction(action) {
  const map = {
    'user.registered': 'Created account',
    'user.logged_in': 'Signed in',
    'user.logged_out': 'Signed out',
    'user.profile_updated': 'Updated profile',
    'user.password_changed': 'Changed password',
    'project.created': 'Created project',
    'project.updated': 'Updated project',
    'project.deleted': 'Deleted project',
    'environment.created': 'Created environment',
    'environment.updated': 'Updated environment',
    'environment.deleted': 'Deleted environment',
    'environment.validated': 'Validated environment',
    'rule.created': 'Created config rule',
    'rule.updated': 'Updated config rule',
    'rule.deleted': 'Deleted config rule',
    'configuration.imported': 'Imported configuration metadata',
    'configuration.revalidated_identical': 'Revalidated identical configuration',
    'configuration.key_added': 'Added configuration key',
    'configuration.key_updated': 'Updated configuration key',
    'configuration.key_removed': 'Removed configuration key',
    'typo.dismissed': 'Dismissed typo suggestion',
    'snapshot.restored': 'Restored metadata snapshot',
  };
  return map[action] || action;
}

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (err?.message) {
    return err.message;
  }
  return fallback;
}

