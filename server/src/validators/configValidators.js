import { z } from 'zod';
import { DATA_TYPES, DETECTED_TYPES, ENV_KEY_REGEX, SEVERITY_LEVELS } from '../utils/constants.js';

const typeValidationsSchema = z
  .object({
    string: z.boolean().optional(),
    number: z.boolean().optional(),
    boolean: z.boolean().optional(),
    url: z.boolean().optional(),
    email: z.boolean().optional(),
    port: z.boolean().optional(),
    json: z.boolean().optional(),
  })
  .strict()
  .optional();

export const metadataEntrySchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Configuration key is required.')
      .max(128, 'Configuration key cannot exceed 128 characters.'),
    isPresent: z.boolean().default(true),
    isEmpty: z.boolean().default(false),
    detectedType: z.enum(DETECTED_TYPES).default('string'),
    isValid: z.boolean().default(true),
    duplicateCount: z.number().int().min(0).max(1000).default(0),
    hasInvalidSyntax: z.boolean().optional().default(false),
    namingValid: z.boolean().optional().default(true),
    typeValidations: typeValidationsSchema,
  })
  .strict();

export const importConfigurationSchema = z
  .object({
    metadata: z
      .array(metadataEntrySchema)
      .max(1000, 'A single import cannot exceed 1,000 configuration keys.'),
    invalidLinesCount: z.number().int().min(0).max(10000).optional().default(0),
  })
  .strict();

export const createRuleSchema = z
  .object({
    key: z
      .string()
      .trim()
      .toUpperCase()
      .max(128)
      .regex(
        ENV_KEY_REGEX,
        'Variable key must use UPPER_SNAKE_CASE (letters, numbers, underscores; cannot start with a digit).'
      ),
    description: z.string().trim().max(300).optional().default(''),
    required: z.boolean().default(true),
    expectedType: z.enum(DATA_TYPES).default('string'),
    applicableEnvironments: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
    severity: z.enum(SEVERITY_LEVELS).default('High'),
    enabled: z.boolean().optional().default(true),
  })
  .strict();

export const updateRuleSchema = z
  .object({
    key: z
      .string()
      .trim()
      .toUpperCase()
      .max(128)
      .regex(ENV_KEY_REGEX, 'Variable key must use UPPER_SNAKE_CASE.')
      .optional(),
    description: z.string().trim().max(300).optional(),
    required: z.boolean().optional(),
    expectedType: z.enum(DATA_TYPES).optional(),
    applicableEnvironments: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    severity: z.enum(SEVERITY_LEVELS).optional(),
    enabled: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const compareEnvironmentsSchema = z
  .object({
    environmentIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  })
  .strict();

export const compareSnapshotsSchema = z
  .object({
    sourceSnapshotId: z.string().trim().min(1),
    targetSnapshotId: z.string().trim().min(1),
  })
  .strict();

export const dismissTypoSchema = z
  .object({
    unexpectedKey: z.string().trim().min(1).max(128),
    suggestedKey: z.string().trim().min(1).max(128),
  })
  .strict();

