import mongoose from 'mongoose';
import { DATA_TYPES, ENV_KEY_REGEX, SEVERITY_LEVELS } from '../utils/constants.js';

const configurationRuleSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 128,
      match: ENV_KEY_REGEX,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    required: {
      type: Boolean,
      default: true,
    },
    expectedType: {
      type: String,
      enum: DATA_TYPES,
      default: 'string',
    },
    applicableEnvironments: {
      type: [String],
      default: [],
    },
    severity: {
      type: String,
      enum: SEVERITY_LEVELS,
      default: 'High',
    },
    enabled: {
      type: Boolean,
      default: true,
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

configurationRuleSchema.index({ projectId: 1, key: 1 }, { unique: true });

export const ConfigurationRule = mongoose.model('ConfigurationRule', configurationRuleSchema);

