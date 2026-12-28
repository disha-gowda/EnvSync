import mongoose from 'mongoose';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { Project } from '../models/Project.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { getOwnedProject, getOwnedRule } from '../utils/ownership.js';
import { logActivity } from '../services/activityService.js';
import { markProjectEnvironmentsRuleChanged } from '../services/snapshotService.js';

async function bumpRuleVersionAndInvalidate(projectId) {
  await Project.findByIdAndUpdate(projectId, { $inc: { ruleVersion: 1 } });
  await markProjectEnvironmentsRuleChanged(projectId);
}

export const listRules = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.projectId, req.user._id);
  const rules = await ConfigurationRule.find({ projectId: project._id })
    .sort({ required: -1, key: 1 })
    .lean();

  return sendSuccess(res, 200, 'Configuration rules retrieved.', {
    rules,
    ruleVersion: project.ruleVersion,
  });
});

export const createRule = asyncHandler(async (req, res) => {
  const project = await getOwnedProject(req.params.projectId, req.user._id);

  const existing = await ConfigurationRule.findOne({
    projectId: project._id,
    key: req.body.key,
  });
  if (existing) {
    throw new AppError(`A configuration rule for "${req.body.key}" already exists.`, 409);
  }

  const rule = await ConfigurationRule.create({
    projectId: project._id,
    ...req.body,
  });

  await bumpRuleVersionAndInvalidate(project._id);

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'rule.created',
    details: {
      key: rule.key,
      required: rule.required,
      expectedType: rule.expectedType,
      severity: rule.severity,
    },
  });

  return sendSuccess(res, 201, 'Configuration rule created. Revalidate environments to refresh readiness.', {
    rule,
  });
});

export const updateRule = asyncHandler(async (req, res) => {
  const { rule, project } = await getOwnedRule(req.params.id, req.user._id);

  if (req.body.key && req.body.key !== rule.key) {
    const conflict = await ConfigurationRule.findOne({
      projectId: project._id,
      key: req.body.key,
      _id: mongoose.trusted({ $ne: rule._id }),
    });
    if (conflict) {
      throw new AppError(`A configuration rule for "${req.body.key}" already exists.`, 409);
    }
  }

  Object.assign(rule, req.body);
  await rule.save();

  await bumpRuleVersionAndInvalidate(project._id);

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'rule.updated',
    details: { key: rule.key, fields: Object.keys(req.body) },
  });

  return sendSuccess(res, 200, 'Configuration rule updated. Environments marked stale until revalidated.', {
    rule,
  });
});

export const deleteRule = asyncHandler(async (req, res) => {
  const { rule, project } = await getOwnedRule(req.params.id, req.user._id);
  const key = rule.key;

  await ConfigurationRule.deleteOne({ _id: rule._id });
  await bumpRuleVersionAndInvalidate(project._id);

  await logActivity({
    userId: req.user._id,
    projectId: project._id,
    action: 'rule.deleted',
    details: { key },
  });

  return sendSuccess(res, 200, 'Configuration rule deleted.');
});

