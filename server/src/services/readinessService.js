import { ENV_KEY_REGEX } from '../utils/constants.js';
import { doesRuleApplyToEnvironment, evaluateEntryValidity, readTypeValidation } from './comparisonService.js';
import { detectTypoSuggestions } from './levenshteinService.js';

/**
 * Calculates Deployment Readiness Score and status for an environment snapshot
 * against the project's active configuration rules.
 *
 * Formula:
 *   Readiness Score = (Valid Required Keys / Total Applicable Required Keys) * 100
 *
 * Iron Rule:
 *   A high readiness percentage NEVER overrides a failed mandatory check.
 *   Any missing, empty, invalid, duplicate, or bad-naming required key forces BLOCKED.
 */
export function evaluateEnvironmentReadiness({
  environment,
  rules = [],
  snapshot = null,
  projectRuleVersion = 1,
  dismissedTypoPairs = [],
}) {
  const applicableRules = rules.filter((rule) => doesRuleApplyToEnvironment(rule, environment));
  const requiredRules = applicableRules.filter((rule) => rule.required);
  const optionalRules = applicableRules.filter((rule) => !rule.required);

  const hasSnapshot = Boolean(snapshot);
  const metadata = snapshot?.configurationMetadata || [];
  const invalidLinesCount = snapshot?.invalidLinesCount || 0;

  const metadataMap = new Map();
  for (const item of metadata) {
    metadataMap.set(item.key, item);
  }

  const ruleMap = new Map();
  for (const rule of applicableRules) {
    ruleMap.set(rule.key, rule);
  }

  const issues = [];
  const recommendations = new Set();

  let totalValidRequiredKeys = 0;
  let missingRequiredCount = 0;
  let missingOptionalCount = 0;
  let emptyRequiredCount = 0;
  let invalidCount = 0;
  let duplicateCount = 0;
  let namingViolationCount = 0;
  let criticalIssueCount = 0;
  let hasMandatoryFailure = false;
  let hasOptionalIssue = false;
  let needsLocalRevalidation = false;

  const missingExpectedKeys = [];

  // Check if rule change requires fresh local validation for value-dependent types
  if (hasSnapshot) {
    for (const rule of applicableRules) {
      const entry = metadataMap.get(rule.key);
      if (entry && !entry.isEmpty && rule.expectedType !== 'string') {
        const hasTypeCheck = readTypeValidation(entry, rule.expectedType);
        if (hasTypeCheck === null && entry.detectedType !== rule.expectedType) {
          // Rule expectedType may have changed since the last local browser parse
          needsLocalRevalidation = true;
        }
      }
    }
  }

  // Evaluate required and optional rules
  for (const rule of applicableRules) {
    const entry = metadataMap.get(rule.key);

    if (!entry) {
      missingExpectedKeys.push(rule.key);
      if (rule.required) {
        missingRequiredCount += 1;
        hasMandatoryFailure = true;
        if (rule.severity === 'Critical') criticalIssueCount += 1;
        issues.push({
          type: 'missing_required',
          key: rule.key,
          severity: rule.severity,
          required: true,
          expectedType: rule.expectedType,
          detectedType: null,
          message: `Required variable "${rule.key}" (${rule.expectedType}) is missing in ${environment.name}.`,
          suggestion: `Add "${rule.key}" locally to your ${environment.name} .env file and re-import metadata.`,
        });
        recommendations.add(`Define missing required variable "${rule.key}" (${rule.expectedType}).`);
      } else {
        missingOptionalCount += 1;
        hasOptionalIssue = true;
        issues.push({
          type: 'missing_optional',
          key: rule.key,
          severity: rule.severity,
          required: false,
          expectedType: rule.expectedType,
          detectedType: null,
          message: `Optional variable "${rule.key}" (${rule.expectedType}) is not set in ${environment.name}.`,
          suggestion: `Verify whether "${rule.key}" is needed for ${environment.name}.`,
        });
      }
      continue;
    }

    let entryPassedMandatory = true;

    if ((entry.duplicateCount || 0) > 0) {
      duplicateCount += 1;
      if (rule.required) {
        hasMandatoryFailure = true;
        entryPassedMandatory = false;
        if (rule.severity === 'Critical') criticalIssueCount += 1;
      } else {
        hasOptionalIssue = true;
      }
      issues.push({
        type: 'duplicate_key',
        key: rule.key,
        severity: rule.required ? rule.severity : 'Medium',
        required: rule.required,
        expectedType: rule.expectedType,
        detectedType: entry.detectedType,
        message: `Variable "${rule.key}" is defined ${entry.duplicateCount + 1} times (${entry.duplicateCount} duplicate${entry.duplicateCount > 1 ? 's' : ''}).`,
        suggestion: `Keep only a single canonical definition of "${rule.key}".`,
      });
      recommendations.add(`Remove duplicate entries for "${rule.key}".`);
    }

    if (entry.isEmpty) {
      if (rule.required) {
        emptyRequiredCount += 1;
        hasMandatoryFailure = true;
        entryPassedMandatory = false;
        if (rule.severity === 'Critical') criticalIssueCount += 1;
        issues.push({
          type: 'empty_required',
          key: rule.key,
          severity: rule.severity,
          required: true,
          expectedType: rule.expectedType,
          detectedType: 'empty',
          message: `Required variable "${rule.key}" is present but empty.`,
          suggestion: `Provide a valid ${rule.expectedType} value for "${rule.key}" locally.`,
        });
        recommendations.add(`Populate empty required variable "${rule.key}".`);
      } else {
        hasOptionalIssue = true;
        issues.push({
          type: 'empty_optional',
          key: rule.key,
          severity: 'Low',
          required: false,
          expectedType: rule.expectedType,
          detectedType: 'empty',
          message: `Optional variable "${rule.key}" is present with an empty value.`,
          suggestion: `Either assign a value or remove "${rule.key}".`,
        });
      }
    } else if (!evaluateEntryValidity(entry, rule)) {
      invalidCount += 1;
      if (rule.required) {
        hasMandatoryFailure = true;
        entryPassedMandatory = false;
        if (rule.severity === 'Critical') criticalIssueCount += 1;
      } else {
        hasOptionalIssue = true;
      }
      issues.push({
        type: 'invalid_type',
        key: rule.key,
        severity: rule.required ? rule.severity : 'Medium',
        required: rule.required,
        expectedType: rule.expectedType,
        detectedType: entry.detectedType,
        message: `Variable "${rule.key}" failed local validation for expected type "${rule.expectedType}" (detected "${entry.detectedType}").`,
        suggestion: `Update "${rule.key}" locally to a valid ${rule.expectedType} and re-import.`,
      });
      recommendations.add(`Fix invalid ${rule.expectedType} value for "${rule.key}".`);
    }

    if (rule.required && entryPassedMandatory) {
      totalValidRequiredKeys += 1;
    }
  }

  // Evaluate unexpected keys, duplicates on unexpected keys, and naming violations
  const unexpectedKeys = [];
  for (const entry of metadata) {
    if (!ENV_KEY_REGEX.test(entry.key) || entry.namingValid === false) {
      namingViolationCount += 1;
      hasOptionalIssue = true;
      issues.push({
        type: 'naming_violation',
        key: entry.key,
        severity: 'Medium',
        required: false,
        expectedType: null,
        detectedType: entry.detectedType,
        message: `Key "${entry.key}" violates UPPER_SNAKE_CASE naming convention (^[A-Z_][A-Z0-9_]*$).`,
        suggestion: `Rename "${entry.key}" to uppercase letters, digits, and underscores.`,
      });
      recommendations.add(`Fix naming convention for "${entry.key}".`);
    }

    if (!ruleMap.has(entry.key)) {
      unexpectedKeys.push(entry.key);
      if ((entry.duplicateCount || 0) > 0) {
        duplicateCount += 1;
        hasOptionalIssue = true;
        issues.push({
          type: 'duplicate_key',
          key: entry.key,
          severity: 'Medium',
          required: false,
          expectedType: null,
          detectedType: entry.detectedType,
          message: `Unexpected key "${entry.key}" is duplicated ${entry.duplicateCount + 1} times.`,
          suggestion: `Remove duplicate occurrences of "${entry.key}".`,
        });
      }
      issues.push({
        type: 'unexpected_key',
        key: entry.key,
        severity: 'Low',
        required: false,
        expectedType: null,
        detectedType: entry.detectedType,
        message: `Key "${entry.key}" is present but has no active rule for ${environment.name}.`,
        suggestion: `Confirm whether "${entry.key}" is intentional, misspelled, or should have a rule.`,
      });
    }
  }

  if (invalidLinesCount > 0) {
    hasOptionalIssue = true;
    issues.push({
      type: 'invalid_line',
      key: '_FILE_SYNTAX_',
      severity: 'Medium',
      required: false,
      expectedType: null,
      detectedType: null,
      message: `${invalidLinesCount} malformed line${invalidLinesCount > 1 ? 's were' : ' was'} detected during local .env parsing.`,
      suggestion: 'Inspect your local .env file for lines missing "=" or malformed syntax.',
    });
    recommendations.add(`Clean up ${invalidLinesCount} malformed line(s) in your local .env file.`);
  }

  const typoSuggestions = detectTypoSuggestions(unexpectedKeys, missingExpectedKeys, {
    dismissedKeys: dismissedTypoPairs,
  });

  for (const typo of typoSuggestions) {
    if (!typo.dismissed) {
      hasOptionalIssue = true;
      issues.push({
        type: 'possible_typo',
        key: typo.unexpectedKey,
        severity: 'Medium',
        required: false,
        expectedType: null,
        detectedType: null,
        message: `Possible typo detected: "${typo.unexpectedKey}". Did you mean "${typo.suggestedKey}"?`,
        suggestion: typo.reason,
      });
      recommendations.add(
        `Check if "${typo.unexpectedKey}" is a typo for "${typo.suggestedKey}".`
      );
    }
  }

  // Determine readiness score & status handling all edge cases
  let readinessScore = null;
  let status = 'NOT_EVALUATED';
  let isStale = false;

  if (requiredRules.length === 0) {
    status = 'NOT_EVALUATED';
    readinessScore = null;
    recommendations.add('Define at least one required configuration rule to evaluate readiness.');
  } else if (!hasSnapshot) {
    status = 'NOT_EVALUATED';
    readinessScore = null;
    recommendations.add('Import sanitized .env metadata for this environment to evaluate readiness.');
  } else {
    readinessScore = Number(((totalValidRequiredKeys / requiredRules.length) * 100).toFixed(1));

    if (
      environment.lastValidatedRuleVersion !== null &&
      environment.lastValidatedRuleVersion !== undefined &&
      environment.lastValidatedRuleVersion < projectRuleVersion &&
      needsLocalRevalidation
    ) {
      isStale = true;
      status = 'NOT_EVALUATED';
      recommendations.add(
        'Project rules changed expected data types. Re-import your .env locally to refresh value-dependent validation.'
      );
    } else if (hasMandatoryFailure) {
      // High percentage NEVER overrides a failed mandatory check
      status = 'BLOCKED';
    } else if (hasOptionalIssue) {
      status = 'WARNING';
    } else {
      status = 'READY';
    }
  }

  return {
    readinessScore,
    status,
    isStale,
    summary: {
      totalRequiredKeys: requiredRules.length,
      totalValidRequiredKeys,
      totalOptionalKeys: optionalRules.length,
      totalPresentKeys: metadata.length,
      missingRequiredCount,
      missingOptionalCount,
      emptyRequiredCount,
      invalidCount,
      duplicateCount,
      unexpectedCount: unexpectedKeys.length,
      typoCount: typoSuggestions.filter((t) => !t.dismissed).length,
      namingViolationCount,
      criticalIssueCount,
      invalidLinesCount,
    },
    issues,
    typoSuggestions,
    recommendations: Array.from(recommendations),
    advisoryNote:
      'Client-reported validation metadata is advisory and reflects configuration readiness only—it cannot guarantee deployment success or verify remote server secrets.',
  };
}

