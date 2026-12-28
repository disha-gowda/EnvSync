import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { validateRequiredEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Environment } from '../models/Environment.js';
import { ConfigurationRule } from '../models/ConfigurationRule.js';
import { ConfigurationSnapshot } from '../models/ConfigurationSnapshot.js';
import { ValidationReport } from '../models/ValidationReport.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { computeContentHash, runAndPersistValidation } from '../services/snapshotService.js';

/**
 * Optional development-only seed script.
 * Creates an isolated demo account ("demo@envsync.dev") with fictional projects
 * containing metadata ONLY — never real secret values.
 */
async function seedDemoData() {
  const env = validateRequiredEnv();
  if (env.isProduction) {
    throw new Error('Refusing to run demo seed script in production mode.');
  }

  await connectDatabase(env.mongoUri);
  console.log('[Seed] Connected to MongoDB.');

  const demoEmail = 'demo@envsync.dev';
  let user = await User.findOne({ email: demoEmail });
  if (!user) {
    const passwordHash = await bcrypt.hash('DemoPass@123', 10);
    user = await User.create({
      name: 'Demo Engineer',
      email: demoEmail,
      passwordHash,
    });
    console.log('[Seed] Created demo user: demo@envsync.dev / DemoPass@123');
  } else {
    console.log('[Seed] Demo user already exists. Refreshing demo projects...');
    const oldProjects = await Project.find({ ownerId: user._id }).select('_id');
    const oldIds = oldProjects.map((p) => p._id);
    await Promise.all([
      ConfigurationSnapshot.deleteMany({ projectId: mongoose.trusted({ $in: oldIds }) }),
      ValidationReport.deleteMany({ projectId: mongoose.trusted({ $in: oldIds }) }),
      ConfigurationRule.deleteMany({ projectId: mongoose.trusted({ $in: oldIds }) }),
      Environment.deleteMany({ projectId: mongoose.trusted({ $in: oldIds }) }),
      ActivityLog.deleteMany({ userId: user._id }),
      Project.deleteMany({ _id: mongoose.trusted({ $in: oldIds }) }),
    ]);
  }

  const demoProjects = [
    {
      name: 'Payment Gateway Service',
      description: 'Core checkout, webhook verification, and ledger reconciliation microservice.',
      technologyStack: 'Node.js, Express, MongoDB, Redis',
      repositoryUrl: 'https://github.com/example/payment-gateway-service',
      rules: [
        { key: 'DATABASE_URL', description: 'Primary MongoDB connection URI', required: true, expectedType: 'url', severity: 'Critical', applicableEnvironments: [] },
        { key: 'JWT_SECRET', description: 'Token signing secret', required: true, expectedType: 'string', severity: 'Critical', applicableEnvironments: [] },
        { key: 'PORT', description: 'HTTP listen port', required: true, expectedType: 'port', severity: 'High', applicableEnvironments: [] },
        { key: 'STRIPE_WEBHOOK_URL', description: 'Webhook callback endpoint', required: true, expectedType: 'url', severity: 'Critical', applicableEnvironments: ['Staging', 'Production'] },
        { key: 'DEBUG', description: 'Verbose debug logging flag', required: false, expectedType: 'boolean', severity: 'Medium', applicableEnvironments: [] },
        { key: 'REDIS_URL', description: 'Distributed lock cache URL', required: false, expectedType: 'url', severity: 'Medium', applicableEnvironments: [] },
      ],
      envs: [
        {
          name: 'Development',
          type: 'Development',
          metadata: [
            { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'DEBUG', isPresent: true, isEmpty: false, detectedType: 'boolean', isValid: true, duplicateCount: 0, typeValidations: { string: true, boolean: true } },
            { key: 'REDIS_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
          ],
        },
        {
          name: 'Testing',
          type: 'Testing',
          metadata: [
            { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'DEBUG', isPresent: true, isEmpty: false, detectedType: 'boolean', isValid: true, duplicateCount: 0, typeValidations: { string: true, boolean: true } },
          ],
        },
        {
          name: 'Staging',
          type: 'Staging',
          metadata: [
            { key: 'DATABSE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'JWT_SECRET', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'string', isValid: false, duplicateCount: 0, typeValidations: { string: true, number: false, port: false } },
            { key: 'STRIPE_WEBHOOK_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'REDIS_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 1, typeValidations: { string: true, url: true } },
          ],
        },
        {
          name: 'Production',
          type: 'Production',
          metadata: [
            { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'JWT_SECRET', isPresent: true, isEmpty: true, detectedType: 'empty', isValid: false, duplicateCount: 0, typeValidations: {} },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'DEBUG', isPresent: true, isEmpty: false, detectedType: 'boolean', isValid: true, duplicateCount: 0, typeValidations: { string: true, boolean: true } },
          ],
        },
      ],
    },
    {
      name: 'E-commerce Backend',
      description: 'Product catalog, shopping cart, and order fulfillment REST API.',
      technologyStack: 'Node.js, Express, MongoDB, Vite',
      repositoryUrl: 'https://github.com/example/ecommerce-backend',
      rules: [
        { key: 'DATABASE_URL', description: 'Database connection string', required: true, expectedType: 'url', severity: 'Critical', applicableEnvironments: [] },
        { key: 'PORT', description: 'API listen port', required: true, expectedType: 'port', severity: 'High', applicableEnvironments: [] },
        { key: 'SUPPORT_EMAIL', description: 'Customer support email', required: true, expectedType: 'email', severity: 'Medium', applicableEnvironments: [] },
        { key: 'FEATURE_FLAGS', description: 'JSON feature toggle config', required: false, expectedType: 'json', severity: 'Low', applicableEnvironments: [] },
      ],
      envs: [
        {
          name: 'Development',
          type: 'Development',
          metadata: [
            { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'SUPPORT_EMAIL', isPresent: true, isEmpty: false, detectedType: 'email', isValid: true, duplicateCount: 0, typeValidations: { string: true, email: true } },
            { key: 'FEATURE_FLAGS', isPresent: true, isEmpty: false, detectedType: 'json', isValid: true, duplicateCount: 0, typeValidations: { string: true, json: true } },
          ],
        },
        {
          name: 'Production',
          type: 'Production',
          metadata: [
            { key: 'DATABASE_URL', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0, typeValidations: { string: true, url: true } },
            { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'SUPPORT_EMAIL', isPresent: true, isEmpty: false, detectedType: 'email', isValid: true, duplicateCount: 0, typeValidations: { string: true, email: true } },
            { key: 'FEATURE_FLAGS', isPresent: true, isEmpty: false, detectedType: 'json', isValid: true, duplicateCount: 0, typeValidations: { string: true, json: true } },
          ],
        },
      ],
    },
    {
      name: 'Notification Service',
      description: 'Email, SMS, and webhook dispatch worker service.',
      technologyStack: 'Node.js, Express, MongoDB',
      repositoryUrl: '',
      rules: [
        { key: 'SMTP_HOST', description: 'Mail relay endpoint', required: true, expectedType: 'string', severity: 'Critical', applicableEnvironments: [] },
        { key: 'SMTP_PORT', description: 'Mail relay port', required: true, expectedType: 'port', severity: 'High', applicableEnvironments: [] },
        { key: 'SENDER_EMAIL', description: 'Default From email address', required: true, expectedType: 'email', severity: 'High', applicableEnvironments: [] },
      ],
      envs: [
        {
          name: 'Development',
          type: 'Development',
          metadata: [
            { key: 'SMTP_HOST', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0, typeValidations: { string: true } },
            { key: 'SMTP_PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0, typeValidations: { string: true, number: true, port: true } },
            { key: 'SENDER_EMAIL', isPresent: true, isEmpty: false, detectedType: 'email', isValid: true, duplicateCount: 0, typeValidations: { string: true, email: true } },
          ],
        },
        {
          name: 'Staging',
          type: 'Staging',
          metadata: [],
        },
      ],
    },
  ];

  for (const spec of demoProjects) {
    const project = await Project.create({
      ownerId: user._id,
      name: spec.name,
      description: spec.description,
      technologyStack: spec.technologyStack,
      repositoryUrl: spec.repositoryUrl,
      ruleVersion: 1,
    });

    await ConfigurationRule.insertMany(
      spec.rules.map((r) => ({ ...r, projectId: project._id, enabled: true }))
    );

    await ActivityLog.create({
      userId: user._id,
      projectId: project._id,
      action: 'project.created',
      sanitizedDetails: { projectName: project.name, seeded: true },
    });

    for (const envSpec of spec.envs) {
      const environment = await Environment.create({
        projectId: project._id,
        name: envSpec.name,
        type: envSpec.type,
        snapshotCounter: envSpec.metadata.length > 0 ? 1 : 0,
      });

      let snapshot = null;
      if (envSpec.metadata.length > 0) {
        snapshot = await ConfigurationSnapshot.create({
          environmentId: environment._id,
          projectId: project._id,
          version: 1,
          configurationMetadata: envSpec.metadata,
          invalidLinesCount: 0,
          source: 'import',
          contentHash: computeContentHash(envSpec.metadata, 0),
          changes: {
            added: envSpec.metadata.map((m) => m.key).sort(),
            removed: [],
            modified: [],
          },
          createdBy: user._id,
        });

        await runAndPersistValidation({
          project,
          environment: environment.toObject(),
          snapshot: snapshot.toObject(),
          userId: user._id,
        });

        await ActivityLog.create({
          userId: user._id,
          projectId: project._id,
          environmentId: environment._id,
          action: 'configuration.imported',
          sanitizedDetails: {
            environmentName: environment.name,
            version: 1,
            keyCount: envSpec.metadata.length,
          },
        });
      }
    }
  }

  console.log('[Seed] Seeded 3 demo projects with realistic metadata-only environments.');
  await disconnectDatabase();
}

seedDemoData().catch(async (err) => {
  console.error('[Seed] Failed:', err.message);
  await disconnectDatabase();
  process.exit(1);
});

