export const ENV_KEY_REGEX = /^[A-Z_][A-Z0-9_]*$/;

export const ENVIRONMENT_TYPES = ['Development', 'Testing', 'Staging', 'Production', 'Custom'];

export const DEFAULT_ENVIRONMENTS = [
  { name: 'Development', type: 'Development' },
  { name: 'Testing', type: 'Testing' },
  { name: 'Staging', type: 'Staging' },
  { name: 'Production', type: 'Production' },
];

export const DATA_TYPES = ['string', 'number', 'boolean', 'url', 'email', 'port', 'json'];

export const DETECTED_TYPES = [
  'string',
  'number',
  'boolean',
  'url',
  'email',
  'port',
  'json',
  'empty',
  'unknown',
];

export const SEVERITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'];

export const READINESS_STATUSES = ['READY', 'WARNING', 'BLOCKED', 'NOT_EVALUATED'];

export const FORBIDDEN_SECRET_FIELD_NAMES = new Set([
  'value',
  'rawvalue',
  'rawvalues',
  'secretvalue',
  'secretvalues',
  'rawenv',
  'envcontent',
  'envtext',
  'filecontent',
  'rawtext',
  'rawfile',
  'plaintext',
  'actualvalue',
]);

export const AUTH_COOKIE_NAME = 'envsync_token';
export const CSRF_COOKIE_NAME = 'envsync_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

