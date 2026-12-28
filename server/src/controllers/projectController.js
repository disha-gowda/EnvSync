import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { DEFAULT_ENVIRONMENTS } from '../utils/constants.js';
import { getOwnedProject } from '../utils/ownership.js';
import { logActivity } from '../services/activityService.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function deriveProjectHealth(environments = [], projectRuleVersion = 1) {
  if (environments.length === 0) {
    return { status: 'NOT_EVALUATED', averageReadiness: null };
  }

  const statuses = environments.map((env) => {
    const stale =
      env.lastValidatedRuleVersion !== null &&
      env.lastValidatedRuleVersion !== undefined &&
      env.lastValidatedRuleVersion < projectRuleVersion;
    return stale ? 'NOT_EVALUATED' : env.lastStatus || 'NOT_EVALUATED';
  });

  const scored = environments
    .filter((env) => env.lastReadinessScore !== null && env.lastReadinessScore !== undefined)
    .map((env) => env.lastReadinessScore);

  const averageReadiness =
    scored.length > 0
      ? Number((scored.reduce((sum, score) => sum + score, 0) / scored.length).toFixed(1))
      : null;

  if (statuses.includes('BLOCKED')) return { status: 'BLOCKED', averageReadiness };
  if (statuses.every((s) => s === 'NOT_EVALUATED'))
    return { status: 'NOT_EVALUATED', averageReadiness };
  if (statuses.includes('WARNING')) return { status: 'WARNING', averageReadiness };
  if (statuses.includes('NOT_EVALUATED')) return { status: 'WARNING', averageReadiness };
  return { status: 'READY', averageReadiness };
}

export const listProjects = asyncHandler(async (req, res) => {
  const { search = '', status = '', sort = 'updatedAt' } = req.query;

  const filter = { ownerId: req.user._id };
  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { technologyStack: rx }];
  }

  const projects = await Project.find(filter).sort({ updatedAt: -1 }).lean();
  const projectIds = projects.map((p) => p._id);

  const [environments, latestReports] = await Promise.all([
    Environment.find({ projectId: mongoose.trusted({ $in: projectIds }) }).lean(),
    ValidationReport.aggregate([
      { $match: { projectId: { $in: projectIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$environmentId',
          projectId: { $first: '$projectId' },
          missingRequiredCount: { $first: '$summary.missingRequiredCount' },
          invalidCount: { $first: '$summary.invalidCount' },
          criticalIssueCount: { $first: '$summary.criticalIssueCount' },
        },
      },
    ]),
  ]);

  const envByProject = new Map();
  for (const env of environments) {
    const pid = String(env.projectId);
    if (!envByProject.has(pid)) envByProject.set(pid, []);
    envByProject.get(pid).push(env);
  }

  const missingByProject = new Map();
  const invalidByProject = new Map();
  for (const rep of latestReports) {
    const pid = String(rep.projectId);
    missingByProject.set(pid, (missingByProject.get(pid) || 0) + (rep.missingRequiredCount || 0));
    invalidByProject.set(pid, (invalidByProject.get(pid) || 0) + (rep.invalidCount || 0));
  }

  let enriched = projects.map((project) => {
    const pid = String(project._id);
    const envs = envByProject.get(pid) || [];
    const health = deriveProjectHealth(envs, project.ruleVersion);
    return {
      ...project,
      environmentCount: envs.length,
      readinessScore: health.averageReadiness,
      healthStatus: health.status,
      missingKeysCount: missingByProject.get(pid) || 0,
      invalidKeysCount: invalidByProject.get(pid) || 0,
    };
  });

  if (status && String(status).trim() && status !== 'ALL') {
    enriched = enriched.filter((p) => p.healthStatus === String(status).toUpperCase());
  }

  if (sort === 'name') {
    enriched.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === 'readiness') {
    enriched.sort((a, b) => (b.readinessScore ?? -1) - (a.readinessScore ?? -1));
  } else if (sort === 'missing') {
    enriched.sort((a, b) => b.missingKeysCount - a.missingKeysCount);
  }

  return sendSuccess(res, 200, 'Projects retrieved successfully.', {
    projects: enriched,
    total: enriched.length,
  });
});

export const createProject = asyncHandler(async (req, res) => {
  const { name, description, technologyStack, repositoryUrl, createDefaultEnvironments } = req.body;

  const existing = await Project.findOne({ ownerId: req.user._id, name }).collation({
    locale: 'en',
    strength: 2,
  });
  if (existing) {
    throw new AppError('A project with this name already exists in your account.', 409);
  }

  const project = await Project.create({
    ownerId: req.user._id,
    name,
    description,
    technologyStack,
    repositoryUrl,
  });

  let createdEnvironments = [];
  if (createDefaultEnvironments) {
    createdEnvironments = await Environment.insertMany(
      DEFAULT_ENVIRONMENTS.map((env) => ({
        projectId: project._id,
        name: env.name,
        type: env.type,
      }))
    );
  }

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'project.created',
    details: {
      projectName: project.name,
      defaultEnvironmentsCreated: createdEnvironments.length,
    },
  });

  return sendSuccess(res, 201, 'Project created successfully.', {
    project: {
      ...project.toJSON(),
      environmentCount: createdEnvironments.length,
      readinessScore: null,
      healthStatus: 'NOT_EVALUATED',
      missingKeysCount: 0,
    },
    environments: createdEnvironments,
  });
});

export const getProject = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);

  const [environments, rules, recentReports] = await Promise.all([
    Environment.find({ projectId: project._id })
      .populate('currentSnapshotId', 'version configurationMetadata invalidLinesCount createdAt source')
      .sort({ createdAt: 1 })
      .lean(),
    ConfigurationRule.find({ projectId: project._id }).sort({ required: -1, key: 1 }).lean(),
    ValidationReport.find({ projectId: project._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('environmentId environmentName status readinessScore isStale summary createdAt')
      .lean(),
  ]);

  const health = deriveProjectHealth(environments, project.ruleVersion);

  const formattedEnvironments = environments.map((env) => {
    const isStale =
      env.lastValidatedRuleVersion !== null &&
      env.lastValidatedRuleVersion !== undefined &&
      env.lastValidatedRuleVersion < project.ruleVersion;
    const keyCount = env.currentSnapshotId?.configurationMetadata?.length || 0;
    return {
      ...env,
      currentVersion: env.currentSnapshotId?.version || 0,
      keyCount,
      isStale,
      effectiveStatus: isStale ? 'NOT_EVALUATED' : env.lastStatus,
      currentSnapshotId: env.currentSnapshotId?._id || null,
    };
  });

  return sendSuccess(res, 200, 'Project details retrieved.', {
    project: {
      ...project.toJSON(),
      healthStatus: health.status,
      readinessScore: health.averageReadiness,
      environmentCount: environments.length,
      ruleCount: rules.length,
    },
    environments: formattedEnvironments,
    rules,
    recentReports,
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);

  if (req.body.name && req.body.name.toLowerCase() !== project.name.toLowerCase()) {
    const conflict = await Project.findOne({
      ownerId: req.user._id,
      name: req.body.name,
      _id: mongoose.trusted({ $ne: project._id }),
    }).collation({ locale: 'en', strength: 2 });
    if (conflict) {
      throw new AppError('Another project with this name already exists.', 409);
    }
  }

  Object.assign(project, req.body);
  await project.save();

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'project.updated',
    details: { projectName: project.name, fields: Object.keys(req.body) },
  });

  return sendSuccess(res, 200, 'Project updated successfully.', { project });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.id, req.user._id);
  const projectName = project.name;

  // Cascade delete all dependent records cleanly
  await Promise.all([
    ConfigurationSnapshot.deleteMany({ projectId: project._id }),
    ValidationReport.deleteMany({ projectId: project._id }),
    ConfigurationRule.deleteMany({ projectId: project._id }),
    Environment.deleteMany({ projectId: project._id }),
    ActivityLog.deleteMany({ projectId: project._id }),
  ]);
  await Project.deleteOne({ _id: project._id });

  await logActivity({
    userId: req.user._id,
    projectId: null,
    action: 'project.deleted',
    details: { projectName },
  });

  return sendSuccess(res, 200, 'Project and associated data deleted successfully.');
});

