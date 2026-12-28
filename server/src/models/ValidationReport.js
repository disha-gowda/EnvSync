import mongoose from 'mongoose';
import { READINESS_STATUSES, SEVERITY_LEVELS } from '../utils/constants.js';

const issueSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'missing_required',
        'missing_optional',
        'empty_required',
        'empty_optional',
        'invalid_type',
        'duplicate_key',
        'unexpected_key',
        'naming_violation',
        'invalid_line',
        'possible_typo',
      ],
      required: true,
    },
    key: { type: String, required: true },
    severity: { type: String, enum: SEVERITY_LEVELS, default: 'Medium' },
    required: { type: Boolean, default: false },
    expectedType: { type: String, default: null },
    detectedType: { type: String, default: null },
    message: { type: String, required: true },
    suggestion: { type: String, default: null },
  },
  { _id: false }
);

const typoSuggestionSchema = new mongoose.Schema(
  {
    unexpectedKey: { type: String, required: true },
    suggestedKey: { type: String, required: true },
    distance: { type: Number, required: true },
    similarity: { type: Number, required: true },
    reason: { type: String, required: true },
    dismissed: { type: Boolean, default: false },
  },
  { _id: false }
);

const validationReportSchema = new mongoose.Schema(
  {
    environmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    snapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigurationSnapshot',
      default: null,
    },
    projectName: { type: String, required: true },
    environmentName: { type: String, required: true },
    environmentType: { type: String, required: true },
    ruleVersion: { type: Number, required: true, default: 1 },
    isStale: { type: Boolean, default: false },
    readinessScore: { type: Number, default: null, min: 0, max: 100 },
    status: {
      type: String,
      enum: READINESS_STATUSES,
      required: true,
      default: 'NOT_EVALUATED',
    },
    summary: {
      totalRequiredKeys: { type: Number, default: 0 },
      totalValidRequiredKeys: { type: Number, default: 0 },
      totalOptionalKeys: { type: Number, default: 0 },
      totalPresentKeys: { type: Number, default: 0 },
      missingRequiredCount: { type: Number, default: 0 },
      missingOptionalCount: { type: Number, default: 0 },
      emptyRequiredCount: { type: Number, default: 0 },
      invalidCount: { type: Number, default: 0 },
      duplicateCount: { type: Number, default: 0 },
      unexpectedCount: { type: Number, default: 0 },
      typoCount: { type: Number, default: 0 },
      namingViolationCount: { type: Number, default: 0 },
      criticalIssueCount: { type: Number, default: 0 },
      invalidLinesCount: { type: Number, default: 0 },
    },
    issues: { type: [issueSchema], default: [] },
    typoSuggestions: { type: [typoSuggestionSchema], default: [] },
    recommendations: { type: [String], default: [] },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

validationReportSchema.index({ projectId: 1, createdAt: -1 });
validationReportSchema.index({ environmentId: 1, createdAt: -1 });
validationReportSchema.index({ createdBy: 1, createdAt: -1 });

export const ValidationReport = mongoose.model('ValidationReport', validationReportSchema);

