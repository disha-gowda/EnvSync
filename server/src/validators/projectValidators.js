import { z } from 'zod';
import { ENVIRONMENT_TYPES } from '../utils/constants.js';

const optionalUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Repository URL must start with http:// or https://')
  .optional()
  .default('');

export const createProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters.')
      .max(100, 'Project name cannot exceed 100 characters.'),
    description: z.string().trim().max(500).optional().default(''),
    technologyStack: z.string().trim().max(160).optional().default(''),
    repositoryUrl: optionalUrlSchema,
    createDefaultEnvironments: z.boolean().optional().default(true),
  })
  .strict();

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    technologyStack: z.string().trim().max(160).optional(),
    repositoryUrl: optionalUrlSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const createEnvironmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Environment name is required.')
      .max(60, 'Environment name cannot exceed 60 characters.'),
    type: z.enum(ENVIRONMENT_TYPES).default('Custom'),
  })
  .strict();

export const updateEnvironmentSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    type: z.enum(ENVIRONMENT_TYPES).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

