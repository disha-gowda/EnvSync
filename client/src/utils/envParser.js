/**
 * Secure Client-Side .env Parser & Local Value Validator
 *
 * CRITICAL PRIVACY GUARANTEE:
 * - Raw environment variable values are processed strictly in local browser memory.
 * - Returned metadata objects NEVER contain a `value` field or raw line contents.
 * - Callers should clear raw input strings and file input elements immediately after
 *   previewing, confirming, or cancelling an import.
 *
 * Supported syntax:
 * - Windows (\r\n) and Unix (\n) line endings
 * - Blank lines and full-line comments (# ...)
 * - Leading/trailing whitespace trimming
 * - Optional `export KEY=value` prefix
 * - Single-quoted, double-quoted, and unquoted values
 * - Values containing `=` characters (e.g., connection strings & query params)
 * - Quoted strings containing `#` characters
 * - Inline comments after unquoted values (preceded by whitespace)
 * - Empty values (KEY=, KEY="", KEY='')
 * - Duplicate key tracking (counts duplicates accurately)
 *
 * Unsupported syntax (documented for transparency):
 * - Multiline quoted values spanning multiple lines
 * - Shell variable interpolation (e.g., ${HOST})
 * - Shell command substitution (e.g., $(whoami))
 * - Dynamic shell conditionals
 */

export const MAX_ENV_FILE_SIZE_BYTES = 1024 * 1024; // 1 MB
export const ENV_KEY_REGEX = /^[A-Z_][A-Z0-9_]*$/;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_PROTOCOLS = new Set([
  'http:',
  'https:',
  'postgres:',
  'postgresql:',
  'mongodb:',
  'mongodb+srv:',
  'redis:',
  'rediss:',
  'mysql:',
  'amqp:',
  'amqps:',
  'ws:',
  'wss:',
  'smtp:',
  'smtps:',
]);

export function validateDataType(rawVal, type) {
  const val = String(rawVal ?? '');
  if (val.length === 0) return false;

  switch (type) {
    case 'string':
      return val.length > 0;
    case 'boolean':
      return /^(true|false|1|0|yes|no)$/i.test(val.trim());
    case 'number':
      return /^-?\d+(\.\d+)?$/.test(val.trim()) && Number.isFinite(Number(val.trim()));
    case 'port': {
      if (!/^\d+$/.test(val.trim())) return false;
      const port = Number(val.trim());
      return Number.isInteger(port) && port >= 1 && port <= 65535;
    }
    case 'email':
      return EMAIL_REGEX.test(val.trim());
    case 'url': {
      try {
        const parsed = new URL(val.trim());
        return URL_PROTOCOLS.has(parsed.protocol) && Boolean(parsed.hostname);
      } catch {
        return false;
      }
    }
    case 'json': {
      const trimmed = val.trim();
      if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) {
        return false;
      }
      try {
        JSON.parse(trimmed);
        return true;
      } catch {
        return false;
      }
    }
    default:
      return false;
  }
}

export function detectValueType(rawVal) {
  const val = String(rawVal ?? '').trim();
  if (val.length === 0) return 'empty';
  if (validateDataType(val, 'boolean')) return 'boolean';
  if (validateDataType(val, 'port')) return 'port';
  if (validateDataType(val, 'number')) return 'number';
  if (validateDataType(val, 'url')) return 'url';
  if (validateDataType(val, 'email')) return 'email';
  if (validateDataType(val, 'json')) return 'json';
  return 'string';
}

function parseRawValue(rawSegment) {
  const trimmed = rawSegment.trim();
  if (trimmed.length === 0) {
    return { value: '', hasInvalidSyntax: false, hasInterpolation: false };
  }

  const firstChar = trimmed[0];
  if (firstChar === '"' || firstChar === "'") {
    // Find matching closing quote (respecting backslash escapes for double quotes)
    let endIdx = -1;
    for (let i = 1; i < trimmed.length; i += 1) {
      if (firstChar === '"' && trimmed[i] === '\\') {
        i += 1;
        continue;
      }
      if (trimmed[i] === firstChar) {
        endIdx = i;
        break;
      }
    }

    if (endIdx === -1) {
      return {
        value: trimmed.slice(1),
        hasInvalidSyntax: true,
        hasInterpolation: false,
      };
    }

    const inner = trimmed.slice(1, endIdx);
    const trailing = trimmed.slice(endIdx + 1).trim();
    const trailingInvalid = trailing.length > 0 && !trailing.startsWith('#');
    const unescaped =
      firstChar === '"'
        ? inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')
        : inner;

    return {
      value: unescaped,
      hasInvalidSyntax: trailingInvalid,
      hasInterpolation: firstChar === '"' && /\$\{[^}]+\}|\$\([^)]+\)/.test(unescaped),
    };
  }

  // Unquoted value: strip inline comment only when preceded by whitespace
  const inlineCommentMatch = trimmed.match(/\s+#/);
  const withoutComment = inlineCommentMatch
    ? trimmed.slice(0, inlineCommentMatch.index).trim()
    : trimmed;

  return {
    value: withoutComment,
    hasInvalidSyntax: false,
    hasInterpolation: /\$\{[^}]+\}|\$\([^)]+\)/.test(withoutComment),
  };
}

/**
 * Parses raw `.env` text strictly in memory and returns sanitized metadata ONLY.
 * Zero raw secret values are retained in the returned payload.
 */
export function parseEnvToMetadata(rawText, rules = []) {
  const input = typeof rawText === 'string' ? rawText : '';
  const byteSize = new Blob([input]).size;
  if (byteSize > MAX_ENV_FILE_SIZE_BYTES) {
    throw new Error('Configuration input exceeds the maximum allowed size of 1 MB.');
  }

  const ruleMap = new Map();
  for (const rule of rules) {
    if (rule && rule.enabled !== false && rule.key) {
      ruleMap.set(rule.key, rule);
    }
  }

  const lines = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const entryMap = new Map();
  const invalidLines = [];
  const unsupportedWarnings = [];
  let commentLinesCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const trimmed = lines[i].trim();

    if (!trimmed) continue;
    if (trimmed.startsWith('#')) {
      commentLinesCount += 1;
      continue;
    }

    // Strip optional `export ` prefix
    const normalizedLine = trimmed.startsWith('export ')
      ? trimmed.slice('export '.length).trim()
      : trimmed;

    const eqIndex = normalizedLine.indexOf('=');
    if (eqIndex <= 0) {
      invalidLines.push({
        lineNumber,
        reason: eqIndex === 0 ? 'Missing variable name before "="' : 'Missing "=" delimiter',
      });
      continue;
    }

    const key = normalizedLine.slice(0, eqIndex).trim();
    const rawValueSegment = normalizedLine.slice(eqIndex + 1);

    if (!key || /\s/.test(key)) {
      invalidLines.push({
        lineNumber,
        reason: 'Variable key cannot be empty or contain spaces',
      });
      continue;
    }

    const parsed = parseRawValue(rawValueSegment);
    if (parsed.hasInvalidSyntax) {
      invalidLines.push({
        lineNumber,
        reason: `Unclosed quote or invalid trailing characters for key "${key}"`,
      });
    }
    if (parsed.hasInterpolation) {
      unsupportedWarnings.push({
        lineNumber,
        key,
        reason: 'Shell interpolation (${VAR} or $(cmd)) is not evaluated by EnvSync.',
      });
    }

    const isEmpty = parsed.value.trim().length === 0;
    const detectedType = detectValueType(parsed.value);
    const namingValid = ENV_KEY_REGEX.test(key);

    const typeValidations = {
      string: !isEmpty && validateDataType(parsed.value, 'string'),
      number: !isEmpty && validateDataType(parsed.value, 'number'),
      boolean: !isEmpty && validateDataType(parsed.value, 'boolean'),
      url: !isEmpty && validateDataType(parsed.value, 'url'),
      email: !isEmpty && validateDataType(parsed.value, 'email'),
      port: !isEmpty && validateDataType(parsed.value, 'port'),
      json: !isEmpty && validateDataType(parsed.value, 'json'),
    };

    const matchingRule = ruleMap.get(key);
    const isValid = isEmpty
      ? false
      : parsed.hasInvalidSyntax
        ? false
        : matchingRule
          ? Boolean(typeValidations[matchingRule.expectedType])
          : true;

    const existing = entryMap.get(key);
    if (existing) {
      // Keep latest metadata status while incrementing duplicateCount
      entryMap.set(key, {
        key,
        isPresent: true,
        isEmpty,
        detectedType,
        isValid,
        duplicateCount: existing.duplicateCount + 1,
        hasInvalidSyntax: existing.hasInvalidSyntax || parsed.hasInvalidSyntax,
        namingValid,
        typeValidations,
      });
    } else {
      entryMap.set(key, {
        key,
        isPresent: true,
        isEmpty,
        detectedType,
        isValid,
        duplicateCount: 0,
        hasInvalidSyntax: parsed.hasInvalidSyntax,
        namingValid,
        typeValidations,
      });
    }

    // Explicitly drop parsed.value reference in scope immediately
    parsed.value = '';
  }

  const metadata = Array.from(entryMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  return {
    metadata,
    invalidLines,
    unsupportedWarnings,
    summary: {
      totalLines: lines.length,
      parsedKeys: metadata.length,
      duplicateKeysCount: metadata.filter((m) => m.duplicateCount > 0).length,
      emptyKeysCount: metadata.filter((m) => m.isEmpty).length,
      invalidKeysCount: metadata.filter((m) => !m.isValid && !m.isEmpty).length,
      namingViolationsCount: metadata.filter((m) => !m.namingValid).length,
      invalidLinesCount: invalidLines.length,
      commentLinesCount,
    },
  };
}

