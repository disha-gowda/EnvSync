import { describe, it, expect } from 'vitest';
import {
  compareTwoEnvironments,
  buildComparisonMatrix,
} from '../../src/services/comparisonService.js';

describe('Configuration Comparison Engine', () => {
  const rules = [
    { key: 'DATABASE_URL', required: true, expectedType: 'url', severity: 'Critical', applicableEnvironments: [], enabled: true },
    { key: 'JWT_SECRET', required: true, expectedType: 'string', severity: 'Critical', applicableEnvironments: [], enabled: true },
    { key: 'PORT', required: true, expectedType: 'port', severity: 'High', applicableEnvironments: [], enabled: true },
    { key: 'DEBUG', required: false, expectedType: 'boolean', severity: 'Medium', applicableEnvironments: [], enabled: true },
  ];

  it('detects missing, empty, invalid, and drift between two environments', () => {
    const dev = {
      name: 'Development',
      type: 'Development',
      metadata: [
        { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
        { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
        { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { port: true } },
      ],
    };

    const prod = {
      name: 'Production',
      type: 'Production',
      metadata: [
        { key: 'DATABSE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
        { key: 'JWT_SECRET', isPresent: true, isEmpty: true, detectedType: 'empty', isValid: false, duplicateCount: 0 },
        { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'string', isValid: false, duplicateCount: 0, typeValidations: { port: false } },
      ],
    };

    const result = compareTwoEnvironments(dev, prod, rules);
    const byKey = new Map(result.rows.map((r) => [r.key, r]));

    expect(byKey.get('DATABASE_URL').source.code).toBe('VALID');
    expect(byKey.get('DATABASE_URL').target.code).toBe('MISSING_REQUIRED');
    expect(byKey.get('JWT_SECRET').target.code).toBe('EMPTY_REQUIRED');
    expect(byKey.get('PORT').target.code).toBe('INVALID');
    expect(byKey.get('DEBUG').source.code).toBe('MISSING_OPTIONAL');
    expect(result.typoSuggestions).toHaveLength(1);
    expect(result.typoSuggestions[0].unexpectedKey).toBe('DATABSE_URL');
    expect(result.typoSuggestions[0].suggestedKey).toBe('DATABASE_URL');
  });

  it('builds a multi-environment matrix with stale & duplicate flags', () => {
    const envs = [
      {
        _id: 'e1',
        name: 'Development',
        type: 'Development',
        lastStatus: 'READY',
        lastReadinessScore: 100,
        lastValidatedRuleVersion: 2,
        metadata: [
          { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
          { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
          { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { port: true } },
        ],
      },
      {
        _id: 'e2',
        name: 'Staging',
        type: 'Staging',
        lastStatus: 'BLOCKED',
        lastReadinessScore: 33.3,
        lastValidatedRuleVersion: 1, // stale compared to projectRuleVersion=2
        metadata: [
          { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 1, typeValidations: { url: true } },
          { key: 'bad_name', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, namingValid: false },
        ],
      },
    ];

    const matrix = buildComparisonMatrix(envs, rules, 2);
    expect(matrix.environments[1].isStale).toBe(true);
    expect(matrix.environments[1].lastStatus).toBe('NOT_EVALUATED');

    const dbRow = matrix.rows.find((r) => r.key === 'DATABASE_URL');
    expect(dbRow.cells.e2.code).toBe('DUPLICATE');
    expect(dbRow.hasDrift).toBe(true);

    const badRow = matrix.rows.find((r) => r.key === 'bad_name');
    expect(badRow.cells.e2.code).toBe('NAMING_INVALID');
    expect(matrix.summary.driftCount).toBeGreaterThan(0);
  });
});

