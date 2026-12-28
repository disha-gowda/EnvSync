import mongoose from 'mongoose';
import { Environment } from '../models/Environment.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { getOwnedProject, getOwnedEnvironment } from '../utils/ownership.js';
import { logActivity } from '../services/activityService.js';

export const listEnvironments = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.projectId, req.user._id);

  const environments = await Environment.find({ projectId: project._id })
    .populate('currentSnapshotId', 'version configurationMetadata createdAt')
    .sort({ createdAt: 1 })
    .lean();

  const formatted = environments.map((env) => {
    const isStale =
      env.lastValidatedRuleVersion !== null &&
      env.lastValidatedRuleVersion !== undefined &&
      env.lastValidatedRuleVersion < project.ruleVersion;
    return {
      ...env,
      currentVersion: env.currentSnapshotId?.version || 0,
      keyCount: env.currentSnapshotId?.configurationMetadata?.length || 0,
      isStale,
      effectiveStatus: isStale ? 'NOT_EVALUATED' : env.lastStatus,
      currentSnapshotId: env.currentSnapshotId?._id || null,
    };
  });

  return sendSuccess(res, 200, 'Environments retrieved successfully.', {
    environments: formatted,
  });
});

export const createEnvironment = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.projectId, req.user._id);
  const { name, type } = req.body;

  const existing = await Environment.findOne({ projectId: project._id, name }).collation({
    locale: 'en',
    strength: 2,
  });
  if (existing) {
    throw new AppError(`An environment named "${name}" already exists in this project.`, 409);
  }

  const environment = await Environment.create({
    projectId: project._id,
    name,
    type,
  });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'environment.created',
    details: { environmentName: environment.name, type: environment.type },
  });

  return sendSuccess(res, 201, 'Environment created successfully.', { environment });
});

export const getEnvironment = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);

  const [snapshot, latestReport, snapshotCount] = await Promise.all([
    environment.currentSnapshotId
      ? ConfigurationSnapshot.findById(environment.currentSnapshotId).lean()
      : null,
    environment.latestReportId
      ? ValidationReport.findById(environment.latestReportId).lean()
      : null,
    ConfigurationSnapshot.countDocuments({ environmentId: environment._id }),
  ]);

  const isStale =
    environment.lastValidatedRuleVersion !== null &&
    environment.lastValidatedRuleVersion !== undefined &&
    environment.lastValidatedRuleVersion < project.ruleVersion;

  return sendSuccess(res, 200, 'Environment details retrieved.', {
    environment: {
      ...environment.toJSON(),
      projectName: project.name,
      projectRuleVersion: project.ruleVersion,
      isStale,
      effectiveStatus: isStale ? 'NOT_EVALUATED' : environment.lastStatus,
      snapshotCount,
    },
    currentSnapshot: snapshot,
    latestReport,
  });
});

export const updateEnvironment = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);

  if (req.body.name && req.body.name.toLowerCase() !== environment.name.toLowerCase()) {
    const conflict = await Environment.findOne({
      projectId: project._id,
      name: req.body.name,
      _id: mongoose.trusted({ $ne: environment._id }),
    }).collation({ locale: 'en', strength: 2 });
    if (conflict) {
      throw new AppError(
        `An environment named "${req.body.name}" already exists in this project.`,
        409
      );
    }
  }

  Object.assign(environment, req.body);
  await environment.save();

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    environmentId: environment._id,
    action: 'environment.updated',
    details: { environmentName: environment.name, fields: Object.keys(req.body) },
  });

  return sendSuccess(res, 200, 'Environment updated successfully.', { environment });
});

export const deleteEnvironment = asyncHandler(async (req, res) => {
  const { environment, project } = await getOwnedEnvironment(req.params.id, req.user._id);
  const envName = environment.name;

  await Promise.all([
    ConfigurationSnapshot.deleteMany({ environmentId: environment._id }),
    ValidationReport.deleteMany({ environmentId: environment._id }),
  ]);
  await Environment.deleteOne({ _id: environment._id });

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'environment.deleted',
    details: { environmentName: envName },
  });

  return sendSuccess(res, 200, 'Environment and its history deleted successfully.');
});

