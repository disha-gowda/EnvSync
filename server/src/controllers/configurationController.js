import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { Environment } from '../models/Environment.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { getOwnedEnvironment, getOwnedSnapshot } from '../utils/ownership.js';
import { ENV_KEY_REGEX } from '../utils/constants.js';
import {
  computeContentHash,
  computeSnapshotDiff,
  nextSnapshotVersion,
  runAndPersistValidation,
} from '../services/snapshotService.js';
import { logActivity } from '../services/activityService.js';

export const importConfiguration = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const { metadata, invalidLinesCount = 0 } = req.body;

  // Deduplicate incoming array by key while preserving max duplicateCount
  const mergedMap = new Map();
  for (const item of metadata) {
    const key = item.key.trim();
    const namingValid = ENV_KEY_REGEX.test(key);
    const existing = mergedMap.get(key);
    if (existing) {
      mergedMap.set(key, {
        ...item,
        key,
        namingValid,
        duplicateCount: existing.duplicateCount + 1 + (item.duplicateCount || 0),
      });
    } else {
      mergedMap.set(key, {
        ...item,
        key,
        namingValid,
        duplicateCount: Number(item.duplicateCount || 0),
      });
    }
  }
  const normalizedMetadata = Array.from(mergedMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key)
  );

  const prevSnapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;

  const contentHash = computeContentHash(normalizedMetadata, invalidLinesCount);

  // Avoid creating redundant snapshots for identical imports
  if (prevSnapshot && prevSnapshot.contentHash === contentHash) {
    const { report, environment: updatedEnv } = await runAndPersistValidation({
      project,
      environment: environment.toObject(),
      snapshot: prevSnapshot,
      userId: req.user._id,
    });

    await logActivity({
      userId: req.user._id,
      projectId: project._id,
      environmentId: environment._id,
      action: 'configuration.revalidated_identical',
      details: {
        environmentName: environment.name,
        version: prevSnapshot.version,
        status: report.status,
      },
    });

    return sendSuccess(res, 200, 'No configuration changes detected; existing snapshot revalidated.', {
      snapshot: prevSnapshot,
      report,
      environment: updatedEnv,
      duplicateSkipped: true,
    });
  }

  const version = await nextSnapshotVersion(environment._id);
  const changes = computeSnapshotDiff(
    prevSnapshot?.configurationMetadata || [],
    normalizedMetadata
  );

  const snapshot = await ConfigurationSnapshot.create({
    environmentId: environment._id,
    projectId: project._id,
    version,
    configurationMetadata: normalizedMetadata,
    invalidLinesCount,
    source: 'import',
    contentHash,
    changes,
    createdBy: req.user._id,
  });

  const { report, environment: updatedEnv } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot: snapshot.toObject(),
    userId: req.user._id,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'configuration.imported',
    details: {
      environmentName: environment.name,
      version,
      keyCount: normalizedMetadata.length,
      addedCount: changes.added.length,
      removedCount: changes.removed.length,
      modifiedCount: changes.modified.length,
      status: report.status,
      readinessScore: report.readinessScore,
    },
  });

  return sendSuccess(res, 201, `Imported ${normalizedMetadata.length} configuration key metadata entries (v${version}).`, {
    snapshot,
    report,
    environment: updatedEnv,
    duplicateSkipped: false,
  });
});

export const getConfigurations = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const snapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;

  return sendSuccess(res, 200, 'Environment configurations retrieved.', {
    environmentId: environment._id,
    environmentName: environment.name,
    version: snapshot?.version || 0,
    invalidLinesCount: snapshot?.invalidLinesCount || 0,
    ruleVersion: project.ruleVersion,
    configurations: snapshot?.configurationMetadata || [],
  });
});

export const addConfigurationKey = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const entry = {
    ...req.body,
    key: req.body.key.trim(),
    namingValid: ENV_KEY_REGEX.test(req.body.key.trim()),
  };

  const prevSnapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;
  const currentList = [...(prevSnapshot?.configurationMetadata || [])];

  if (currentList.some((item) => item.key === entry.key)) {
    throw new AppError(`Configuration key "${entry.key}" already exists in this environment.`, 409);
  }

  const nextList = [...currentList, entry].sort((a, b) => a.key.localeCompare(b.key));
  const version = await nextSnapshotVersion(environment._id);
  const changes = computeSnapshotDiff(currentList, nextList);
  const contentHash = computeContentHash(nextList, prevSnapshot?.invalidLinesCount || 0);

  const snapshot = await ConfigurationSnapshot.create({
    environmentId: environment._id,
    projectId: project._id,
    version,
    configurationMetadata: nextList,
    invalidLinesCount: prevSnapshot?.invalidLinesCount || 0,
    source: 'manual',
    contentHash,
    changes,
    createdBy: req.user._id,
  });

  const { report, environment: updatedEnv } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot: snapshot.toObject(),
    userId: req.user._id,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'configuration.key_added',
    details: { environmentName: environment.name, key: entry.key, version },
  });

  return sendSuccess(res, 201, `Added configuration key "${entry.key}" (v${version}).`, {
    snapshot,
    report,
    environment: updatedEnv,
  });
});

export const updateConfigurationKey = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const targetKey = req.params.key;

  const prevSnapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;
  const currentList = [...(prevSnapshot?.configurationMetadata || [])];
  const idx = currentList.findIndex((item) => item.key === targetKey);
  if (idx === -1) {
    throw new AppError(`Configuration key "${targetKey}" not found in this environment.`, 404);
  }

  const updatedEntry = {
    ...currentList[idx],
    ...req.body,
    key: req.body.key ? req.body.key.trim() : targetKey,
    namingValid: ENV_KEY_REGEX.test(req.body.key ? req.body.key.trim() : targetKey),
  };

  if (
    updatedEntry.key !== targetKey &&
    currentList.some((item, i) => i !== idx && item.key === updatedEntry.key)
  ) {
    throw new AppError(`Configuration key "${updatedEntry.key}" already exists.`, 409);
  }

  const nextList = currentList.map((item, i) => (i === idx ? updatedEntry : item));
  nextList.sort((a, b) => a.key.localeCompare(b.key));

  const version = await nextSnapshotVersion(environment._id);
  const changes = computeSnapshotDiff(currentList, nextList);
  const contentHash = computeContentHash(nextList, prevSnapshot?.invalidLinesCount || 0);

  const snapshot = await ConfigurationSnapshot.create({
    environmentId: environment._id,
    projectId: project._id,
    version,
    configurationMetadata: nextList,
    invalidLinesCount: prevSnapshot?.invalidLinesCount || 0,
    source: 'edit',
    contentHash,
    changes,
    createdBy: req.user._id,
  });

  const { report, environment: updatedEnv } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot: snapshot.toObject(),
    userId: req.user._id,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'configuration.key_updated',
    details: { environmentName: environment.name, key: updatedEntry.key, version },
  });

  return sendSuccess(res, 200, `Updated configuration key "${updatedEntry.key}" (v${version}).`, {
    snapshot,
    report,
    environment: updatedEnv,
  });
});

export const deleteConfigurationKey = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const targetKey = req.params.key;

  const prevSnapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;
  const currentList = [...(prevSnapshot?.configurationMetadata || [])];
  if (!currentList.some((item) => item.key === targetKey)) {
    throw new AppError(`Configuration key "${targetKey}" not found in this environment.`, 404);
  }

  const nextList = currentList.filter((item) => item.key !== targetKey);
  const version = await nextSnapshotVersion(environment._id);
  const changes = computeSnapshotDiff(currentList, nextList);
  const contentHash = computeContentHash(nextList, prevSnapshot?.invalidLinesCount || 0);

  const snapshot = await ConfigurationSnapshot.create({
    environmentId: environment._id,
    projectId: project._id,
    version,
    configurationMetadata: nextList,
    invalidLinesCount: prevSnapshot?.invalidLinesCount || 0,
    source: 'edit',
    contentHash,
    changes,
    createdBy: req.user._id,
  });

  const { report, environment: updatedEnv } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot: snapshot.toObject(),
    userId: req.user._id,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'configuration.key_removed',
    details: { environmentName: environment.name, key: targetKey, version },
  });

  return sendSuccess(res, 200, `Removed configuration key "${targetKey}" (v${version}).`, {
    snapshot,
    report,
    environment: updatedEnv,
  });
});

export const validateEnvironment = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const snapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;

  const prevReport = environment.latestReportId
    ? await ValidationReport.findById(environment.latestReportId).lean()
    : null;
  const dismissedPairs = (prevReport?.typoSuggestions || [])
    .filter((t) => t.dismissed)
    .map((t) => `${t.unexpectedKey}->${t.suggestedKey}`);

  const { report, environment: updatedEnv, evaluation } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot,
    userId: req.user._id,
    dismissedTypoPairs: dismissedPairs,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'environment.validated',
    details: {
      environmentName: environment.name,
      status: report.status,
      readinessScore: report.readinessScore,
    },
  });

  return sendSuccess(res, 200, 'Environment validated successfully.', {
    report,
    environment: updatedEnv,
    advisoryNote: evaluation.advisoryNote,
  });
});

export const dismissTypoSuggestion = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const { unexpectedKey, suggestedKey } = req.body;

  if (!environment.latestReportId) {
    throw new AppError('No validation report exists for this environment.', 404);
  }

  const report = await ValidationReport.findById(environment.latestReportId);
  if (!report) {
    throw new AppError('Latest validation report not found.', 404);
  }

  let matched = false;
  for (const suggestion of report.typoSuggestions) {
    if (
      suggestion.unexpectedKey === unexpectedKey &&
      suggestion.suggestedKey === suggestedKey
    ) {
      suggestion.dismissed = true;
      matched = true;
    }
  }

  if (!matched) {
    throw new AppError('Typo suggestion not found in the latest report.', 404);
  }

  report.summary.typoCount = report.typoSuggestions.filter((t) => !t.dismissed).length;
  report.issues = report.issues.filter(
    (i) => !(i.type === 'possible_typo' && i.key === unexpectedKey)
  );
  await report.save();

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'typo.dismissed',
    details: { unexpectedKey, suggestedKey },
  });

  return sendSuccess(res, 200, 'Typo suggestion dismissed without modifying configuration.', {
    report,
  });
});

export const getEnvironmentHistory = asyncHandler(async (req, res) => {
  const { environment } = await getOwnedEnvironment(req.params.id, req.user._id);
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;

  const [snapshots, total] = await Promise.all([
    ConfigurationSnapshot.find({ environmentId: environment._id })
      .sort({ version: -1 })
      .skip(skip)
      .limit(limit)
      .populate('createdBy', 'name email')
      .lean(),
    ConfigurationSnapshot.countDocuments({ environmentId: environment._id }),
  ]);

  return sendSuccess(res, 200, 'Version history retrieved.', {
    snapshots: snapshots.map((s) => ({
      ...s,
      keyCount: s.configurationMetadata?.length || 0,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getSnapshot = asyncHandler(async (req, res) => {
  const { snapshot, environment, project } = await getOwnedSnapshot(req.params.id, req.user._id);
  await snapshot.populate('createdBy', 'name email');

  return sendSuccess(res, 200, 'Snapshot details retrieved.', {
    snapshot,
    environmentName: environment.name,
    projectName: project.name,
  });
});

export const restoreSnapshot = asyncHandler(async (req, res) => {
  const { snapshot: sourceSnapshot, environment, project } = await getOwnedSnapshot(
    req.params.id,
    req.user._id
  );

  const prevSnapshot = environment.currentSnapshotId
    ? await ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
    : null;

  const restoredMetadata = sourceSnapshot.configurationMetadata.map((item) => ({
    key: item.key,
    isPresent: item.isPresent,
    isEmpty: item.isEmpty,
    detectedType: item.detectedType,
    isValid: item.isValid,
    duplicateCount: item.duplicateCount,
    hasInvalidSyntax: item.hasInvalidSyntax,
    namingValid: item.namingValid,
    ...(item.typeValidations ? { typeValidations: item.typeValidations } : {}),
  }));

  const version = await nextSnapshotVersion(environment._id);
  const changes = computeSnapshotDiff(
    prevSnapshot?.configurationMetadata || [],
    restoredMetadata
  );
  const contentHash = computeContentHash(restoredMetadata, sourceSnapshot.invalidLinesCount || 0);

  const newSnapshot = await ConfigurationSnapshot.create({
    environmentId: environment._id,
    projectId: project._id,
    version,
    configurationMetadata: restoredMetadata,
    invalidLinesCount: sourceSnapshot.invalidLinesCount || 0,
    source: 'restore',
    contentHash,
    changes,
    restoredFromVersion: sourceSnapshot.version,
    createdBy: req.user._id,
  });

  const { report, environment: updatedEnv } = await runAndPersistValidation({
    project,
    environment: environment.toObject(),
    snapshot: newSnapshot.toObject(),
    userId: req.user._id,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'snapshot.restored',
    details: {
      environmentName: environment.name,
      restoredFromVersion: sourceSnapshot.version,
      newVersion: version,
      note: 'Metadata only; actual secret values are never stored or restored.',
    },
  });

  return sendSuccess(
    res,
    201,
    `Restored metadata from v${sourceSnapshot.version} as new version v${version}. Secret values are not restored.`,
    {
      snapshot: newSnapshot,
      report,
      environment: updatedEnv,
    }
  );
});

export const compareSnapshots = asyncHandler(async (req, res) => {
  const { sourceSnapshotId, targetSnapshotId } = req.body;
  const source = await getOwnedSnapshot(sourceSnapshotId, req.user._id);
  const target = await getOwnedSnapshot(targetSnapshotId, req.user._id);

  if (String(source.project._id) !== String(target.project._id)) {
    throw new AppError('Snapshots must belong to the same project to compare.', 400);
  }

  const diff = computeSnapshotDiff(
    source.snapshot.configurationMetadata || [],
    target.snapshot.configurationMetadata || []
  );

  // Ensure both environments still exist cleanly
  const env = await Environment.findById(source.environment._id).select('name').lean();

  return sendSuccess(res, 200, 'Snapshot comparison completed.', {
    environmentName: env?.name || source.environment.name,
    sourceVersion: source.snapshot.version,
    targetVersion: target.snapshot.version,
    sourceCreatedAt: source.snapshot.createdAt,
    targetCreatedAt: target.snapshot.createdAt,
    diff,
  });
});

