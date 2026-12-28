import mongoose from 'mongoose';
import { DETECTED_TYPES, READINESS_STATUSES } from '../utils/constants.js';

const metadataItemSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    isPresent: {
      type: Boolean,
      required: true,
      default: true,
    },
    isEmpty: {
      type: Boolean,
      required: true,
      default: false,
    },
    detectedType: {
      type: String,
      enum: DETECTED_TYPES,
      required: true,
      default: 'string',
    },
    isValid: {
      type: Boolean,
      required: true,
      default: true,
    },
    duplicateCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    hasInvalidSyntax: {
      type: Boolean,
      default: false,
    },
    namingValid: {
      type: Boolean,
      default: true,
    },
    // Map of type -> boolean computed locally in browser so rule changes
    // can clearly detect whether local value-type revalidation is required.
    typeValidations: {
      type: Map,
      of: Boolean,
      default: undefined,
    },
  },
  { _id: false, strict: 'throw' }
);

const changesSchema = new mongoose.Schema(
  {
    added: { type: [String], default: [] },
    removed: { type: [String], default: [] },
    modified: { type: [String], default: [] },
  },
  { _id: false, strict: 'throw' }
);

const validationSummarySchema = new mongoose.Schema(
  {
    readinessScore: { type: Number, default: null },
    status: { type: String, enum: READINESS_STATUSES, default: 'NOT_EVALUATED' },
    requiredCount: { type: Number, default: 0 },
    validRequiredCount: { type: Number, default: 0 },
    missingCount: { type: Number, default: 0 },
    invalidCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
    criticalIssueCount: { type: Number, default: 0 },
  },
  { _id: false, strict: 'throw' }
);

const configurationSnapshotSchema = new mongoose.Schema(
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
    version: {
      type: Number,
      required: true,
      min: 1,
    },
    configurationMetadata: {
      type: [metadataItemSchema],
      default: [],
    },
    invalidLinesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    source: {
      type: String,
      enum: ['import', 'manual', 'restore', 'edit'],
      default: 'import',
    },
    contentHash: {
      type: String,
      required: true,
    },
    changes: {
      type: changesSchema,
      default: () => ({ added: [], removed: [], modified: [] }),
    },
    validationSummary: {
      type: validationSummarySchema,
      default: () => ({}),
    },
    restoredFromVersion: {
      type: Number,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    strict: 'throw',
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

configurationSnapshotSchema.index({ environmentId: 1, version: 1 }, { unique: true });
configurationSnapshotSchema.index({ projectId: 1, createdAt: -1 });

export const ConfigurationSnapshot = mongoose.model(
  'ConfigurationSnapshot',
  configurationSnapshotSchema
);

