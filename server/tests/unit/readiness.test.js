import { describe, it, expect } from 'vitest';
import { evaluateEnvironmentReadiness } from '../../src/services/readinessService.js';

const baseRules = [
  { key: 'DATABASE_URL', required: true, expectedType: 'url', severity: 'Critical', applicableEnvironments: [], enabled: true },
  { key: 'JWT_SECRET', required: true, expectedType: 'string', severity: 'Critical', applicableEnvironments: [], enabled: true },
  { key: 'PORT', required: true, expectedType: 'port', severity: 'High', applicableEnvironments: [], enabled: true },
  { key: 'REDIS_URL', required: false, expectedType: 'url', severity: 'Medium', applicableEnvironments: [], enabled: true },
];

const prodEnv = { name: 'Production', type: 'Production', lastValidatedRuleVersion: 1 };

describe('Deployment Readiness Engine', () => {
  it('returns NOT_EVALUATED when no required rules exist', () => {
    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: [],
      snapshot: { configurationMetadata: [] },
    });
    expect(res.status).toBe('NOT_EVALUATED');
    expect(res.readinessScore).toBeNull();
  });

  it('returns NOT_EVALUATED when no snapshot has been imported yet', () => {
    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: baseRules,
      snapshot: null,
    });
    expect(res.status).toBe('NOT_EVALUATED');
    expect(res.readinessScore).toBeNull();
  });

  it('returns BLOCKED with 0% for empty environment when required rules exist', () => {
    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: baseRules,
      snapshot: { configurationMetadata: [] },
    });
    expect(res.status).toBe('BLOCKED');
    expect(res.readinessScore).toBe(0);
    expect(res.summary.missingRequiredCount).toBe(3);
  });

  it('returns READY at 100% when all required and optional checks pass', () => {
    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: baseRules,
      snapshot: {
        configurationMetadata: [
          { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
          { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
          { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { port: true } },
          { key: 'REDIS_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
        ],
      },
    });
    expect(res.status).toBe('READY');
    expect(res.readinessScore).toBe(100);
    expect(res.summary.criticalIssueCount).toBe(0);
  });

  it('returns WARNING when mandatory checks pass but optional key is missing', () => {
    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: baseRules,
      snapshot: {
        configurationMetadata: [
          { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { url: true } },
          { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
          { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { port: true } },
        ],
      },
    });
    expect(res.status).toBe('WARNING');
    expect(res.readinessScore).toBe(100);
  });

  it('never allows a high score to override a failed mandatory check (duplicate required)', () => {
    const manyRules = Array.from({ length: 10 }, (_, i) => ({
      key: `REQ_KEY_${i}`,
      required: true,
      expectedType: 'string',
      severity: 'Critical',
      applicableEnvironments: [],
      enabled: true,
    }));
    const metadata = manyRules.map((r, i) => ({
      key: r.key,
      isPresent: true,
      isEmpty: false,
      detectedType: 'string',
      isValid: true,
      duplicateCount: i === 0 ? 1 : 0, // 9 of 10 valid = 90%, still BLOCKED!
      typeValidations: { string: true },
    }));

    const res = evaluateEnvironmentReadiness({
      environment: prodEnv,
      rules: manyRules,
      snapshot: { configurationMetadata: metadata },
    });
    expect(res.readinessScore).toBe(90);
    expect(res.status).toBe('BLOCKED');
  });

  it('marks validation stale when rule expectedType changed without local typeValidation', () => {
    const rules = [
      { key: 'CUSTOM_VAL', required: true, expectedType: 'json', severity: 'High', applicableEnvironments: [], enabled: true },
    ];
    const res = evaluateEnvironmentReadiness({
      environment: { name: 'Production', type: 'Production', lastValidatedRuleVersion: 1 },
      rules,
      projectRuleVersion: 2,
      snapshot: {
        configurationMetadata: [
          { key: 'CUSTOM_VAL', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
        ],
      },
    });
    expect(res.isStale).toBe(true);
    expect(res.status).toBe('NOT_EVALUATED');
  });
});

