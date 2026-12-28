import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { getOwnedProject, getOwnedReport } from '../utils/ownership.js';
import { buildComparisonMatrix } from '../services/comparisonService.js';
import { buildReportCsv } from '../services/csvService.js';

export const compareProjectEnvironments = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.projectId, req.user._id);
  const { environmentIds = [] } = req.body;

  for (const id of environmentIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(`Invalid environment ID: "${id}".`, 400);
    }
  }

  const envFilter = { projectId: project._id };
  if (environmentIds.length > 0) {
    envFilter._id = mongoose.trusted({ $in: environmentIds });
  }

  const [environments, rules] = await Promise.all([
    Environment.find(envFilter).sort({ createdAt: 1 }).lean(),
    ConfigurationRule.find({ projectId: project._id, enabled: true }).lean(),
  ]);

  if (environments.length < 2) {
    throw new AppError('Select at least two environments to compare.', 400);
  }

  const snapshotIds = environments.map((e) => e.currentSnapshotId).filter(Boolean);
  const snapshots = await ConfigurationSnapshot.find({
    _id: mongoose.trusted({ $in: snapshotIds }),
  }).lean();
  const snapshotMap = new Map(snapshots.map((s) => [String(s._id), s]));

  const hydrated = environments.map((env) => ({
    ...env,
    metadata: env.currentSnapshotId
      ? snapshotMap.get(String(env.currentSnapshotId))?.configurationMetadata || []
      : [],
  }));

  const matrix = buildComparisonMatrix(hydrated, rules, project.ruleVersion);

  return sendSuccess(res, 200, 'Environment comparison completed.', {
    project: { _id: project._id, name: project.name, ruleVersion: project.ruleVersion },
    ...matrix,
  });
});

export const listReports = asyncHandler(async (req, res) => {
  const { projectId, environmentId, status, search } = req.query;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const skip = (page - 1) * limit;

  const ownedProjects = await Project.find({ ownerId: req.user._id }).select('_id').lean();
  const ownedProjectIds = ownedProjects.map((p) => p._id);

  const filter = { projectId: mongoose.trusted({ $in: ownedProjectIds }) };
  if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
    const allowed = ownedProjectIds.some((id) => String(id) === String(projectId));
    if (!allowed) {
      throw new AppError('You do not have permission to view reports for this project.', 403);
    }
    filter.projectId = projectId;
  }
  if (environmentId && mongoose.Types.ObjectId.isValid(environmentId)) {
    filter.environmentId = environmentId;
  }
  if (status && status !== 'ALL') {
    filter.status = String(status).toUpperCase();
  }
  if (search && String(search).trim()) {
    const safe = String(search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(safe, 'i');
    filter.$or = [{ projectName: rx }, { environmentName: rx }];
  }

  const [reports, total] = await Promise.all([
    ValidationReport.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select(
        'projectId environmentId snapshotId projectName environmentName environmentType ruleVersion isStale readinessScore status summary createdAt'
      )
      .lean(),
    ValidationReport.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Validation reports retrieved.', {
    reports,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getReport = asyncHandler(async (req, res) => {
  const { report } = await getOwnedReport(req.params.id, req.user._id);
  return sendSuccess(res, 200, 'Validation report retrieved.', { report });
});

export const exportReport = asyncHandler(async (req, res) => {
  const { report } = await getOwnedReport(req.params.id, req.user._id);
  const format = String(req.query.format || 'json').toLowerCase();
  const safeBase = `${report.projectName}-${report.environmentName}-audit`
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  if (format === 'csv') {
    const csv = buildReportCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.csv"`);
    return res.status(200).send(csv);
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    privacyNote: 'Sanitized configuration metadata only. No actual secret values are stored or exported.',
    projectName: report.projectName,
    environmentName: report.environmentName,
    environmentType: report.environmentType,
    auditTimestamp: report.createdAt,
    ruleVersion: report.ruleVersion,
    isStale: report.isStale,
    readinessScore: report.readinessScore,
    status: report.status,
    summary: report.summary,
    issues: report.issues,
    typoSuggestions: report.typoSuggestions,
    recommendations: report.recommendations,
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.json"`);
  return res.status(200).send(JSON.stringify(payload, null, 2));
});

export const getDashboard = asyncHandler(async (req, res) => {
  const projects = await Project.find({ ownerId: req.user._id }).sort({ updatedAt: -1 }).lean();
  const projectIds = projects.map((p) => p._id);
  const projectMap = new Map(projects.map((p) => [String(p._id), p]));

  if (projectIds.length === 0) {
    return sendSuccess(res, 200, 'Dashboard analytics retrieved.', {
      cards: {
        totalProjects: 0,
        totalEnvironments: 0,
        totalConfigurationKeys: 0,
        missingRequiredConfigurations: 0,
        invalidConfigurations: 0,
        deploymentReadyEnvironments: 0,
        blockedEnvironments: 0,
        averageReadiness: null,
      },
      environmentReadinessChart: [],
      healthBreakdown: [],
      changesOverTime: [],
      projectsRequiringAttention: [],
      recentReports: [],
      recentActivity: [],
    });
  }

  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - 13);
  sinceDate.setHours(0, 0, 0, 0);

  const [environments, snapshots, recentReports, recentActivity, snapshotTrends] = await Promise.all([
    Environment.find({ projectId: mongoose.trusted({ $in: projectIds }) }).lean(),
    ConfigurationSnapshot.find({
      projectId: mongoose.trusted({ $in: projectIds }),
    })
      .select('environmentId configurationMetadata')
      .lean(),
    ValidationReport.find({ projectId: mongoose.trusted({ $in: projectIds }) })
      .sort({ createdAt: -1 })
      .limit(8)
      .select('projectId environmentId projectName environmentName status readinessScore isStale summary createdAt')
      .lean(),
    ActivityLog.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(12)
      .lean(),
    ConfigurationSnapshot.aggregate([
      {
        $match: {
          projectId: { $in: projectIds },
          createdAt: { $gte: sinceDate },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          changes: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const currentSnapshotIds = new Set(
    environments.map((e) => (e.currentSnapshotId ? String(e.currentSnapshotId) : null)).filter(Boolean)
  );
  let totalConfigurationKeys = 0;
  for (const snap of snapshots) {
    if (currentSnapshotIds.has(String(snap._id))) {
      totalConfigurationKeys += snap.configurationMetadata?.length || 0;
    }
  }

  const latestReportIds = environments.map((e) => e.latestReportId).filter(Boolean);
  const latestReports = await ValidationReport.find({
    _id: mongoose.trusted({ $in: latestReportIds }),
  })
    .select('environmentId projectId summary status readinessScore isStale')
    .lean();
  const latestReportByEnv = new Map(latestReports.map((r) => [String(r.environmentId), r]));

  let missingRequiredConfigurations = 0;
  let invalidConfigurations = 0;
  let deploymentReadyEnvironments = 0;
  let blockedEnvironments = 0;
  const readinessScores = [];

  const statusCounts = {
    READY: 0,
    WARNING: 0,
    BLOCKED: 0,
    NOT_EVALUATED: 0,
  };

  const attentionMap = new Map();
  const environmentReadinessChart = [];

  for (const env of environments) {
    const project = projectMap.get(String(env.projectId));
    const isStale =
      env.lastValidatedRuleVersion !== null &&
      env.lastValidatedRuleVersion !== undefined &&
      project &&
      env.lastValidatedRuleVersion < project.ruleVersion;

    const effectiveStatus = isStale ? 'NOT_EVALUATED' : env.lastStatus || 'NOT_EVALUATED';
    statusCounts[effectiveStatus] = (statusCounts[effectiveStatus] || 0) + 1;

    if (effectiveStatus === 'READY') deploymentReadyEnvironments += 1;
    if (effectiveStatus === 'BLOCKED') blockedEnvironments += 1;

    const rep = latestReportByEnv.get(String(env._id));
    if (rep) {
      missingRequiredConfigurations += rep.summary?.missingRequiredCount || 0;
      invalidConfigurations +=
        (rep.summary?.invalidCount || 0) + (rep.summary?.emptyRequiredCount || 0);
    }

    if (!isStale && env.lastReadinessScore !== null && env.lastReadinessScore !== undefined) {
      readinessScores.push(env.lastReadinessScore);
    }

    environmentReadinessChart.push({
      name: `${project?.name?.slice(0, 12) || 'Proj'} · ${env.name}`,
      projectName: project?.name || '',
      environmentName: env.name,
      readiness: isStale ? 0 : (env.lastReadinessScore ?? 0),
      status: effectiveStatus,
    });

    if (effectiveStatus === 'BLOCKED' || effectiveStatus === 'WARNING' || isStale) {
      const pid = String(env.projectId);
      if (!attentionMap.has(pid)) {
        attentionMap.set(pid, {
          projectId: pid,
          projectName: project?.name || 'Project',
          blockedCount: 0,
          warningCount: 0,
          staleCount: 0,
          missingCount: 0,
          status: 'WARNING',
        });
      }
      const entry = attentionMap.get(pid);
      if (effectiveStatus === 'BLOCKED') {
        entry.blockedCount += 1;
        entry.status = 'BLOCKED';
      } else if (effectiveStatus === 'WARNING') {
        entry.warningCount += 1;
      } else if (isStale) {
        entry.staleCount += 1;
      }
      entry.missingCount += rep?.summary?.missingRequiredCount || 0;
    }
  }

  const averageReadiness =
    readinessScores.length > 0
      ? Number(
          (readinessScores.reduce((sum, score) => sum + score, 0) / readinessScores.length).toFixed(1)
        )
      : null;

  // Fill 14-day timeline with 0s for smooth charting
  const trendMap = new Map(snapshotTrends.map((t) => [t._id, t.changes]));
  const changesOverTime = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    changesOverTime.push({
      date: key.slice(5),
      fullDate: key,
      changes: trendMap.get(key) || 0,
    });
  }

  const healthBreakdown = [
    { name: 'Ready', value: statusCounts.READY, key: 'READY', color: '#16A34A' },
    { name: 'Warning', value: statusCounts.WARNING, key: 'WARNING', color: '#D97706' },
    { name: 'Blocked', value: statusCounts.BLOCKED, key: 'BLOCKED', color: '#DC2626' },
    { name: 'Not Evaluated', value: statusCounts.NOT_EVALUATED, key: 'NOT_EVALUATED', color: '#64748B' },
  ].filter((item) => item.value > 0);

  const projectsRequiringAttention = Array.from(attentionMap.values())
    .sort((a, b) => b.blockedCount - a.blockedCount || b.missingCount - a.missingCount)
    .slice(0, 6);

  return sendSuccess(res, 200, 'Dashboard analytics retrieved.', {
    cards: {
      totalProjects: projects.length,
      totalEnvironments: environments.length,
      totalConfigurationKeys,
      missingRequiredConfigurations,
      invalidConfigurations,
      deploymentReadyEnvironments,
      blockedEnvironments,
      averageReadiness,
    },
    environmentReadinessChart: environmentReadinessChart.slice(0, 12),
    healthBreakdown,
    changesOverTime,
    projectsRequiringAttention,
    recentReports,
    recentActivity,
  });
});

export const getActivity = asyncHandler(async (req, res) => {
  const { projectId, action, search } = req.query;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
  const skip = (page - 1) * limit;

  const filter = { userId: req.user._id };
  if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
    filter.projectId = projectId;
  }
  if (action && String(action).trim() && action !== 'ALL') {
    filter.action = String(action).trim();
  }
  if (search && String(search).trim()) {
    const safe = String(search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(safe, 'i');
    filter.$or = [{ action: rx }, { 'sanitizedDetails.projectName': rx }, { 'sanitizedDetails.environmentName': rx }, { 'sanitizedDetails.key': rx }];
  }

  const [activities, total] = await Promise.all([
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Activity logs retrieved.', {
    activities,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

