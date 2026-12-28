import { describe, it, expect } from 'vitest';
import {
  parseEnvToMetadata,
  validateDataType,
  MAX_ENV_FILE_SIZE_BYTES,
} from '../utils/envParser.js';

describe('Secure Client-Side .env Parser', () => {
  it('validates all supported data types accurately', () => {
    expect(validateDataType('https://example.com/api', 'url')).toBe(true);
    expect(validateDataType('mongodb+srv://u:p@host/db', 'url')).toBe(true);
    expect(validateDataType('not-a-url', 'url')).toBe(false);
    expect(validateDataType('5000', 'port')).toBe(true);
    expect(validateDataType('70000', 'port')).toBe(false);
    expect(validateDataType('0', 'port')).toBe(false);
    expect(validateDataType('admin@example.com', 'email')).toBe(true);
    expect(validateDataType('not-email', 'email')).toBe(false);
    expect(validateDataType('true', 'boolean')).toBe(true);
    expect(validateDataType('maybe', 'boolean')).toBe(false);
    expect(validateDataType('42.5', 'number')).toBe(true);
    expect(validateDataType('{"a":1}', 'json')).toBe(true);
    expect(validateDataType('{bad}', 'json')).toBe(false);
  });

  it('parses comments, quotes with #, values with =, export prefix, CRLF, empty values, duplicates, and invalid lines', () => {
    const sample = [
      '# Top-level comment',
      '',
      'export DATABASE_URL=postgres://user:SUPER_SECRET_PASS_123@db.local:5432/app?ssl=true&mode=verify',
      'APP_TITLE="EnvSync # Production"',
      "SINGLE_QUOTED='hello=world # tag'",
      'PORT=8080 # inline comment',
      'JWT_SECRET=',
      'REDIS_URL=redis://cache-1:6379',
      'REDIS_URL=redis://cache-2:6379',
      'bad_key_name=value',
      'INVALID LINE WITHOUT EQUALS',
      'INTERPOLATED="http://${HOST}:3000"',
    ].join('\r\n');

    const rules = [
      { key: 'DATABASE_URL', expectedType: 'url', enabled: true },
      { key: 'PORT', expectedType: 'port', enabled: true },
      { key: 'JWT_SECRET', expectedType: 'string', enabled: true },
    ];

    const result = parseEnvToMetadata(sample, rules);

    const byKey = new Map(result.metadata.map((m) => [m.key, m]));
    expect(byKey.get('DATABASE_URL').detectedType).toBe('url');
    expect(byKey.get('DATABASE_URL').isValid).toBe(true);
    expect(byKey.get('APP_TITLE').isEmpty).toBe(false);
    expect(byKey.get('PORT').detectedType).toBe('port');
    expect(byKey.get('JWT_SECRET').isEmpty).toBe(true);
    expect(byKey.get('JWT_SECRET').isValid).toBe(false);
    expect(byKey.get('REDIS_URL').duplicateCount).toBe(1);
    expect(byKey.get('bad_key_name').namingValid).toBe(false);
    expect(result.summary.invalidLinesCount).toBe(1);
    expect(result.unsupportedWarnings).toHaveLength(1);

    // CRITICAL PRIVACY ASSERTION: zero secret values anywhere in output!
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('SUPER_SECRET_PASS_123');
    expect(serialized).not.toContain('EnvSync # Production');
    expect(serialized).not.toContain('hello=world');
    expect(serialized).not.toContain('INVALID LINE WITHOUT EQUALS');
    for (const item of result.metadata) {
      expect(item).not.toHaveProperty('value');
    }
  });

  it('rejects inputs larger than 1 MB', () => {
    const oversized = `BIG=${'x'.repeat(MAX_ENV_FILE_SIZE_BYTES + 100)}`;
    expect(() => parseEnvToMetadata(oversized)).toThrow(/1 MB/i);
  });
});

