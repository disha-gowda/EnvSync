import { ENV_KEY_REGEX } from '../utils/constants.js';
import { detectTypoSuggestions } from './levenshteinService.js';

/**
 * Determines whether a configuration rule applies to an environment.
 * Empty `applicableEnvironments` means the rule applies to ALL environments.
 */
export function doesRuleApplyToEnvironment(rule, environment) {
  if (!rule || rule.enabled === false) return false;
  if (!Array.isArray(rule.applicableEnvironments) || rule.applicableEnvironments.length === 0) {
    return true;
  }

  const targetType = String(environment?.type || '').toLowerCase();
  const targetName = String(environment?.name || '').toLowerCase();

  return rule.applicableEnvironments.some((entry) => {
    const normalized = String(entry || '').toLowerCase();
    return normalized === targetType || normalized === targetName;
  });
}

/**
 * Normalizes a Mongoose Map or plain object typeValidations field.
 */
export function readTypeValidation(item, expectedType) {
  if (!item || !expectedType) return null;
  const tv = item.typeValidations;
  if (!tv) return null;
  if (typeof tv.get === 'function') {
    return tv.has(expectedType) ? Boolean(tv.get(expectedType)) : null;
  }
  if (Object.prototype.hasOwnProperty.call(tv, expectedType)) {
    return Boolean(tv[expectedType]);
  }
  return null;
}

/**
 * Checks whether a single metadata entry satisfies an expected data type.
 */
export function evaluateEntryValidity(entry, rule) {
  if (!entry) return false;
  if (entry.isEmpty) return false;
  if (entry.hasInvalidSyntax) return false;

  if (!rule) {
    return Boolean(entry.isValid);
  }

  const localTypeResult = readTypeValidation(entry, rule.expectedType);
  if (localTypeResult !== null) {
    return localTypeResult;
  }

  // Fallback when typeValidations map is not supplied (e.g. manual metadata entries)
  if (rule.expectedType === 'string') {
    return !entry.isEmpty && entry.isValid;
  }
  if (entry.detectedType === rule.expectedType) {
    return Boolean(entry.isValid);
  }
  return false;
}

/**
 * O(n + m) two-environment key-set comparison using JavaScript Map and Set
 * (excluding optional fuzzy typo matching and presentation sorting).
 */
export function compareTwoEnvironments(sourceEnv, targetEnv, rules = [], options = {}) {
  const sourceMetadata = sourceEnv.metadata || [];
  const targetMetadata = targetEnv.metadata || [];

  const sourceMap = new Map();
  for (const item of sourceMetadata) {
    sourceMap.set(item.key, item);
  }

  const targetMap = new Map();
  for (const item of targetMetadata) {
    targetMap.set(item.key, item);
  }

  const ruleMap = new Map();
  const applicableSourceKeys = new Set();
  const applicableTargetKeys = new Set();

  for (const rule of rules) {
    if (!rule.enabled) continue;
    ruleMap.set(rule.key, rule);
    if (doesRuleApplyToEnvironment(rule, sourceEnv)) {
      applicableSourceKeys.add(rule.key);
    }
    if (doesRuleApplyToEnvironment(rule, targetEnv)) {
      applicableTargetKeys.add(rule.key);
    }
  }

  const allKeys = new Set([
    ...sourceMap.keys(),
    ...targetMap.keys(),
    ...applicableSourceKeys,
    ...applicableTargetKeys,
  ]);

  const rows = [];
  const missingInTarget = [];
  const missingInSource = [];
  const unexpectedKeys = [];

  for (const key of allKeys) {
    const rule = ruleMap.get(key) || null;
    const src = sourceMap.get(key) || null;
    const tgt = targetMap.get(key) || null;
    const namingValid = ENV_KEY_REGEX.test(key);

    const srcStatus = classifyCellStatus(src, rule, applicableSourceKeys.has(key));
    const tgtStatus = classifyCellStatus(tgt, rule, applicableTargetKeys.has(key));

    const hasDrift = srcStatus.code !== tgtStatus.code;

    if (!src && tgt) missingInSource.push(key);
    if (src && !tgt) missingInTarget.push(key);
    if (!rule && (src || tgt)) unexpectedKeys.push(key);

    rows.push({
      key,
      required: Boolean(rule?.required),
      severity: rule?.severity || 'Low',
      expectedType: rule?.expectedType || null,
      namingValid,
      hasDrift,
      source: srcStatus,
      target: tgtStatus,
    });
  }

  const missingExpectedForTypos = [];
  for (const key of applicableTargetKeys) {
    if (!targetMap.has(key)) missingExpectedForTypos.push(key);
  }
  const unexpectedInTarget = [];
  for (const key of targetMap.keys()) {
    if (!ruleMap.has(key)) unexpectedInTarget.push(key);
  }

  const typoSuggestions = options.skipTypos
    ? []
    : detectTypoSuggestions(unexpectedInTarget, missingExpectedForTypos);

  rows.sort((a, b) => a.key.localeCompare(b.key));

  return {
    rows,
    summary: {
      totalKeys: rows.length,
      driftCount: rows.filter((r) => r.hasDrift).length,
      missingInSourceCount: missingInSource.length,
      missingInTargetCount: missingInTarget.length,
      unexpectedCount: unexpectedKeys.length,
      typoCount: typoSuggestions.length,
    },
    typoSuggestions,
  };
}

export function classifyCellStatus(entry, rule, ruleApplies) {
  if (!entry) {
    if (ruleApplies && rule?.required) {
      return {
        code: 'MISSING_REQUIRED',
        label: 'Missing',
        isValid: false,
        duplicateCount: 0,
        detectedType: null,
        isCritical: true,
      };
    }
    if (ruleApplies && !rule?.required) {
      return {
        code: 'MISSING_OPTIONAL',
        label: 'Missing (Optional)',
        isValid: true,
        duplicateCount: 0,
        detectedType: null,
        isCritical: false,
      };
    }
    return {
      code: 'ABSENT',
      label: 'Not Set',
      isValid: true,
      duplicateCount: 0,
      detectedType: null,
      isCritical: false,
    };
  }

  if (!ENV_KEY_REGEX.test(entry.key) || entry.namingValid === false) {
    return {
      code: 'NAMING_INVALID',
      label: 'Bad Naming',
      isValid: false,
      duplicateCount: entry.duplicateCount || 0,
      detectedType: entry.detectedType,
      isCritical: Boolean(ruleApplies && rule?.required),
    };
  }

  if ((entry.duplicateCount || 0) > 0) {
    return {
      code: 'DUPLICATE',
      label: `Duplicate (×${entry.duplicateCount + 1})`,
      isValid: false,
      duplicateCount: entry.duplicateCount,
      detectedType: entry.detectedType,
      isCritical: Boolean(ruleApplies && rule?.required),
    };
  }

  if (entry.isEmpty) {
    return {
      code: ruleApplies && rule?.required ? 'EMPTY_REQUIRED' : 'EMPTY_OPTIONAL',
      label: 'Empty',
      isValid: !(ruleApplies && rule?.required),
      duplicateCount: 0,
      detectedType: entry.detectedType,
      isCritical: Boolean(ruleApplies && rule?.required),
    };
  }

  if (ruleApplies && rule) {
    const validForRule = evaluateEntryValidity(entry, rule);
    if (!validForRule) {
      return {
        code: 'INVALID',
        label: 'Invalid',
        isValid: false,
        duplicateCount: 0,
        detectedType: entry.detectedType,
        isCritical: Boolean(rule.required),
      };
    }
  } else if (!entry.isValid || entry.hasInvalidSyntax) {
    return {
      code: 'INVALID',
      label: 'Invalid',
      isValid: false,
      duplicateCount: 0,
      detectedType: entry.detectedType,
      isCritical: false,
    };
  }

  return {
    code: ruleApplies ? 'VALID' : 'PRESENT',
    label: ruleApplies ? 'Valid' : 'Present',
    isValid: true,
    duplicateCount: 0,
    detectedType: entry.detectedType,
    isCritical: false,
  };
}

/**
 * Multi-environment comparison matrix.
 * Complexity: O(E * (K + R)) where E = environments, K = avg keys, R = rules
 * (excluding Levenshtein typo detection and final alphabetical sorting).
 */
export function buildComparisonMatrix(environments = [], rules = [], projectRuleVersion = 1) {
  const ruleMap = new Map();
  const enabledRules = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;
    ruleMap.set(rule.key, rule);
    enabledRules.push(rule);
  }

  const envMaps = environments.map((env) => {
    const map = new Map();
    for (const item of env.metadata || []) {
      map.set(item.key, item);
    }
    const applicableRules = new Set();
    for (const rule of enabledRules) {
      if (doesRuleApplyToEnvironment(rule, env)) {
        applicableRules.add(rule.key);
      }
    }
    const isStale =
      env.lastValidatedRuleVersion !== null &&
      env.lastValidatedRuleVersion !== undefined &&
      env.lastValidatedRuleVersion < projectRuleVersion;

    return { env, map, applicableRules, isStale };
  });

  const allKeys = new Set();
  for (const { map, applicableRules } of envMaps) {
    for (const k of map.keys()) allKeys.add(k);
    for (const k of applicableRules) allKeys.add(k);
  }

  const rows = [];
  let driftCount = 0;
  let criticalCount = 0;
  let missingCount = 0;
  const allTypoSuggestions = [];

  for (const key of allKeys) {
    const rule = ruleMap.get(key) || null;
    const namingValid = ENV_KEY_REGEX.test(key);
    const cells = {};
    const statusCodes = new Set();
    let rowHasMissing = false;
    let rowHasCritical = false;

    for (const { env, map, applicableRules } of envMaps) {
      const entry = map.get(key) || null;
      const ruleApplies = applicableRules.has(key);
      const cell = classifyCellStatus(entry, rule, ruleApplies);
      cells[String(env._id)] = cell;
      statusCodes.add(cell.code);

      if (cell.code === 'MISSING_REQUIRED' || cell.code === 'MISSING_OPTIONAL') {
        rowHasMissing = true;
      }
      if (cell.isCritical) {
        rowHasCritical = true;
      }
    }

    const hasDrift = statusCodes.size > 1;
    if (hasDrift) driftCount += 1;
    if (rowHasMissing) missingCount += 1;
    if (rowHasCritical) criticalCount += 1;

    rows.push({
      key,
      isRuleDefined: Boolean(rule),
      isUnexpected: !rule,
      required: Boolean(rule?.required),
      expectedType: rule?.expectedType || null,
      severity: rule?.severity || 'Low',
      namingValid,
      hasDrift,
      hasMissing: rowHasMissing,
      hasCritical: rowHasCritical,
      cells,
    });
  }

  // Detect typos per environment comparing unexpected keys to missing applicable rules
  for (const { env, map, applicableRules } of envMaps) {
    const unexpectedKeys = [];
    for (const key of map.keys()) {
      if (!ruleMap.has(key)) unexpectedKeys.push(key);
    }
    const missingExpectedKeys = [];
    for (const key of applicableRules) {
      if (!map.has(key)) missingExpectedKeys.push(key);
    }
    const typos = detectTypoSuggestions(unexpectedKeys, missingExpectedKeys);
    for (const t of typos) {
      allTypoSuggestions.push({
        environmentId: String(env._id),
        environmentName: env.name,
        ...t,
      });
    }
  }

  rows.sort((a, b) => {
    if (a.hasCritical !== b.hasCritical) return a.hasCritical ? -1 : 1;
    if (a.required !== b.required) return a.required ? -1 : 1;
    return a.key.localeCompare(b.key);
  });

  return {
    environments: envMaps.map(({ env, isStale }) => ({
      _id: String(env._id),
      name: env.name,
      type: env.type,
      lastStatus: isStale ? 'NOT_EVALUATED' : env.lastStatus,
      lastReadinessScore: isStale ? null : env.lastReadinessScore,
      isStale,
      keyCount: (env.metadata || []).length,
    })),
    rows,
    typoSuggestions: allTypoSuggestions,
    summary: {
      totalKeys: rows.length,
      driftCount,
      missingCount,
      criticalCount,
      unexpectedCount: rows.filter((r) => r.isUnexpected).length,
      typoCount: allTypoSuggestions.length,
    },
    algorithmNotes: {
      comparisonComplexity: 'O(E * (K + R)) expected time using Map/Set lookups (O(n + m) for 2 environments)',
      typoComplexity: 'O(min(U * M, 2500) * L^2) using rolling two-row Levenshtein DP',
      privacyNote:
        'Drift compares metadata presence, validity, naming, and duplication only — never actual secret values.',
    },
  };
}

