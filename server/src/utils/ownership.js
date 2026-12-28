import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { AppError } from '../utils/AppError.js';

export async function getOwnedProject(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new AppError('Project not found.', 404);
  }
  if (String(project.ownerId) !== String(userId)) {
    throw new AppError('You do not have permission to access this project.', 403);
  }
  return project;
}

export async function getOwnedEnvironment(environmentId, userId) {
  const environment = await Environment.findById(environmentId);
  if (!environment) {
    throw new AppError('Environment not found.', 404);
  }
  const project = await getOwnedProject(environment.projectId, userId);
  return { environment, project };
}

export async function getOwnedRule(ruleId, userId) {
  const rule = await ConfigurationRule.findById(ruleId);
  if (!rule) {
    throw new AppError('Configuration rule not found.', 404);
  }
  const project = await getOwnedProject(rule.projectId, userId);
  return { rule, project };
}

export async function getOwnedSnapshot(snapshotId, userId) {
  const snapshot = await ConfigurationSnapshot.findById(snapshotId);
  if (!snapshot) {
    throw new AppError('Configuration snapshot not found.', 404);
  }
  const environment = await Environment.findById(snapshot.environmentId);
  if (!environment) {
    throw new AppError('Associated environment not found.', 404);
  }
  const project = await getOwnedProject(snapshot.projectId, userId);
  return { snapshot, environment, project };
}

export async function getOwnedReport(reportId, userId) {
  const report = await ValidationReport.findById(reportId);
  if (!report) {
    throw new AppError('Validation report not found.', 404);
  }
  const project = await getOwnedProject(report.projectId, userId);
  return { report, project };
}

