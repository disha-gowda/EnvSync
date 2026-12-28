import mongoose from 'mongoose';
import { ENVIRONMENT_TYPES, READINESS_STATUSES } from '../utils/constants.js';

const environmentSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    type: {
      type: String,
      enum: ENVIRONMENT_TYPES,
      required: true,
      default: 'Custom',
    },
    currentSnapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConfigurationSnapshot',
      default: null,
    },
    latestReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ValidationReport',
      default: null,
    },
    lastValidatedAt: {
      type: Date,
      default: null,
    },
    lastValidatedRuleVersion: {
      type: Number,
      default: null,
    },
    lastReadinessScore: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    lastStatus: {
      type: String,
      enum: READINESS_STATUSES,
      default: 'NOT_EVALUATED',
    },
    snapshotCounter: {
      type: Number,
      default: 0,
      min: 0,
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

environmentSchema.index(
  { projectId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

export const Environment = mongoose.model('Environment', environmentSchema);

