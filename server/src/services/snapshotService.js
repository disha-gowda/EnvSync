import crypto from 'crypto';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { evaluateEnvironmentReadiness } from './readinessService.js';

function canonicalizeEntry(entry) {
  const typeValidationsObj = {};
  if (entry.typeValidations) {
    const pairs =
      typeof entry.typeValidations.entries === 'function'
        ? Array.from(entry.typeValidations.entries())
        : Object.entries(entry.typeValidations);
    pairs.sort(([a], [b]) => a.localeCompare(b));
    for (const [k, v] of pairs) {
      typeValidationsObj[k] = Boolean(v);
    }
  }

  return {
    key: entry.key,
    isPresent: Boolean(entry.isPresent),
    isEmpty: Boolean(entry.isEmpty),
    detectedType: entry.detectedType,
    isValid: Boolean(entry.isValid),
    duplicateCount: Number(entry.duplicateCount || 0),
    hasInvalidSyntax: Boolean(entry.hasInvalidSyntax),
    namingValid: entry.namingValid !== false,
    ...(Object.keys(typeValidationsObj).length > 0
      ? { typeValidations: typeValidationsObj }
      : {}),
  };
}

export function computeContentHash(metadataArray = [], invalidLinesCount = 0) {
  const canonical = metadataArray.map(canonicalizeEntry).sort((a, b) => a.key.localeCompare(b.key));
  const payload = JSON.stringify({ metadata: canonical, invalidLinesCount: Number(invalidLinesCount || 0) });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function computeSnapshotDiff(previousMetadata = [], nextMetadata = []) {
  const prevMap = new Map();
  for (const item of previousMetadata) {
    prevMap.set(item.key, canonicalizeEntry(item));
  }

  const nextMap = new Map();
  for (const item of nextMetadata) {
    nextMap.set(item.key, canonicalizeEntry(item));
  }

  const added = [];
  const removed = [];
  const modified = [];

  for (const [key, nextItem] of nextMap.entries()) {
    if (!prevMap.has(key)) {
      added.push(key);
    } else if (JSON.stringify(prevMap.get(key)) !== JSON.stringify(nextItem)) {
      modified.push(key);
    }
  }

  for (const key of prevMap.keys()) {
    if (!nextMap.has(key)) {
      removed.push(key);
    }
  }

  added.sort();
  removed.sort();
  modified.sort();

  return { added, removed, modified };
}

/**
 * Atomically allocates the next version number for an environment snapshot
 * so concurrent requests never collide on duplicate version numbers.
 */
export async function nextSnapshotVersion(environmentId) {
  const updated = await Environment.findByIdAndUpdate(
    environmentId,
    { $inc: { snapshotCounter: 1 } },
    { new: true }
  );
  return updated.snapshotCounter;
}

/**
 * Creates a validation report for the given environment + snapshot against
 * active project rules and updates the environment's cached readiness summary.
 */
export async function runAndPersistValidation({
  project,
  environment,
  snapshot,
  userId,
  dismissedTypoPairs = [],
}) {
  const rules = await ConfigurationRule.find({ projectId: project._id }).lean();

  const evaluation = evaluateEnvironmentReadiness({
    environment: {
      ...environment,
      // When validating fresh right now, treat rule version as current
      lastValidatedRuleVersion: project.ruleVersion,
    },
    rules,
    snapshot,
    projectRuleVersion: project.ruleVersion,
    dismissedTypoPairs,
  });

  const report = await ValidationReport.create({
    environmentId: environment._id,
    projectId: project._id,
    snapshotId: snapshot ? snapshot._id : null,
    projectName: project.name,
    environmentName: environment.name,
    environmentType: environment.type,
    ruleVersion: project.ruleVersion,
    isStale: evaluation.isStale,
    readinessScore: evaluation.readinessScore,
    status: evaluation.status,
    summary: evaluation.summary,
    issues: evaluation.issues,
    typoSuggestions: evaluation.typoSuggestions,
    recommendations: evaluation.recommendations,
    createdBy: userId,
  });

  const updatedEnv = await Environment.findByIdAndUpdate(
    environment._id,
    {
      $set: {
        currentSnapshotId: snapshot ? snapshot._id : environment.currentSnapshotId,
        latestReportId: report._id,
        lastValidatedAt: new Date(),
        lastValidatedRuleVersion: project.ruleVersion,
        lastReadinessScore: evaluation.readinessScore,
        lastStatus: evaluation.status,
      },
    },
    { new: true }
  );

  if (snapshot) {
    await ConfigurationSnapshot.findByIdAndUpdate(snapshot._id, {
      $set: {
        validationSummary: {
          readinessScore: evaluation.readinessScore,
          status: evaluation.status,
          requiredCount: evaluation.summary.totalRequiredKeys,
          validRequiredCount: evaluation.summary.totalValidRequiredKeys,
          missingCount: evaluation.summary.missingRequiredCount,
          invalidCount: evaluation.summary.invalidCount,
          duplicateCount: evaluation.summary.duplicateCount,
          criticalIssueCount: evaluation.summary.criticalIssueCount,
        },
      },
    });
  }

  return { report, environment: updatedEnv, evaluation };
}

/**
 * Marks environments in a project as needing re-evaluation when rules change.
 */
export async function markProjectEnvironmentsRuleChanged(projectId) {
  await Environment.updateMany(
    { projectId },
    {
      $set: {
        lastStatus: 'NOT_EVALUATED',
      },
    }
  );
  await ValidationReport.updateMany(
    { projectId, isStale: false },
    {
      $set: { isStale: true },
    }
  );
}

