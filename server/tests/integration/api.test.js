import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../src/app.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { ConfigurationSnapshot } from '../../src/models/ConfigurationSnapshot.js';
import { ValidationReport } from '../../src/models/ValidationReport.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-must-be-at-least-32-characters-long-12345';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';

let app;
let mongoServer;

async function registerUser(email, name = 'Test Engineer', password = 'Password@123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send({
    name,
    email,
    password,
    confirmPassword: password,
  });
  return { agent, res, csrfToken: res.body?.data?.csrfToken };
}

beforeAll(async () => {
  if (process.env.MONGODB_TEST_URI) {
    await connectDatabase(process.env.MONGODB_TEST_URI);
    await mongoose.connection.dropDatabase();
  } else {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
  }
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('EnvSync REST API Integration & Privacy Tests', () => {
  it('returns healthy status from /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).get('/api/v1/projects');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('handles full auth flow, duplicate email, invalid login, profile & password update', async () => {
    const { agent, res, csrfToken } = await registerUser('alice@envsync.test', 'Alice Dev');
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('alice@envsync.test');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(csrfToken).toBeTruthy();

    // Duplicate registration rejected
    const dup = await registerUser('alice@envsync.test', 'Alice Duplicate');
    expect(dup.res.status).toBe(409);

    // Invalid login rejected
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@envsync.test',
      password: 'WrongPassword@1',
    });
    expect(badLogin.status).toBe(401);

    // CSRF protection enforced on authenticated mutation
    const missingCsrf = await agent.patch('/api/v1/auth/profile').send({ name: 'Hacked' });
    expect(missingCsrf.status).toBe(403);

    // Profile update succeeds with CSRF token
    const profRes = await agent
      .patch('/api/v1/auth/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Alice Updated' });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.user.name).toBe('Alice Updated');

    // Password change rotates CSRF token
    const pwRes = await agent
      .patch('/api/v1/auth/password')
      .set('X-CSRF-Token', csrfToken)
      .send({
        currentPassword: 'Password@123',
        newPassword: 'NewPassword@456',
        confirmPassword: 'NewPassword@456',
      });
    expect(pwRes.status).toBe(200);
    const nextCsrf = pwRes.body.data.csrfToken;

    // Logout works with rotated CSRF token
    const outRes = await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', nextCsrf);
    expect(outRes.status).toBe(200);

    // Me fails after logout
    const meAfter = await agent.get('/api/v1/auth/me');
    expect(meAfter.status).toBe(401);
  });

  it('executes full project -> env -> rules -> import -> typo -> compare -> history -> restore -> report flow', async () => {
    const owner = await registerUser('owner@envsync.test', 'Owner User');
    const intruder = await registerUser('intruder@envsync.test', 'Other User');
    const { agent, csrfToken } = owner;

    // Create project with auto-created Dev/Test/Stage/Prod
    const projRes = await agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Payments API',
        description: 'Checkout microservice',
        technologyStack: 'Node.js, Express, MongoDB',
        createDefaultEnvironments: true,
      });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.project._id;
    const envs = projRes.body.data.environments;
    expect(envs).toHaveLength(4);

    const devEnv = envs.find((e) => e.name === 'Development');
    const prodEnv = envs.find((e) => e.name === 'Production');

    // Cross-user isolation: intruder cannot view, update, or delete owner's project or env
    expect((await intruder.agent.get(`/api/v1/projects/${projectId}`)).status).toBe(403);
    expect(
      (
        await intruder.agent
          .delete(`/api/v1/projects/${projectId}`)
          .set('X-CSRF-Token', intruder.csrfToken)
      ).status
    ).toBe(403);
    expect((await intruder.agent.get(`/api/v1/environments/${prodEnv._id}`)).status).toBe(403);

    // Create configuration rules
    const r1 = await agent
      .post(`/api/v1/projects/${projectId}/rules`)
      .set('X-CSRF-Token', csrfToken)
      .send({ key: 'DATABASE_URL', required: true, expectedType: 'url', severity: 'Critical' });
    expect(r1.status).toBe(201);

    const r2 = await agent
      .post(`/api/v1/projects/${projectId}/rules`)
      .set('X-CSRF-Token', csrfToken)
      .send({ key: 'PORT', required: true, expectedType: 'port', severity: 'High' });
    expect(r2.status).toBe(201);

    // Duplicate rule prevented
    const rDup = await agent
      .post(`/api/v1/projects/${projectId}/rules`)
      .set('X-CSRF-Token', csrfToken)
      .send({ key: 'PORT', required: true, expectedType: 'port', severity: 'High' });
    expect(rDup.status).toBe(409);

    // PRIVACY TEST: backend must reject raw secret values in import payload
    const secretAttempt = await agent
      .post(`/api/v1/environments/${prodEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        metadata: [
          {
            key: 'DATABASE_URL',
            isPresent: true,
            isEmpty: false,
            detectedType: 'url',
            isValid: true,
            duplicateCount: 0,
            value: 'mongodb+srv://super-secret-password@cluster.example.com',
          },
        ],
      });
    expect(secretAttempt.status).toBe(400);
    expect(secretAttempt.body.message).toMatch(/forbidden|security policy/i);

    // PRIVACY TEST: reject rawEnv / fileContent fields
    const rawFileAttempt = await agent
      .post(`/api/v1/environments/${prodEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({ rawEnv: 'SECRET=topsecret', metadata: [] });
    expect(rawFileAttempt.status).toBe(400);

    // Import valid metadata into Development
    const devImport = await agent
      .post(`/api/v1/environments/${devEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        metadata: [
          {
            key: 'DATABASE_URL',
            isPresent: true,
            isEmpty: false,
            detectedType: 'url',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { url: true, string: true },
          },
          {
            key: 'PORT',
            isPresent: true,
            isEmpty: false,
            detectedType: 'port',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { port: true, number: true, string: true },
          },
        ],
      });
    expect(devImport.status).toBe(201);
    expect(devImport.body.data.report.status).toBe('READY');
    expect(devImport.body.data.report.readinessScore).toBe(100);

    // Identical re-import skips creating redundant snapshot
    const devReimport = await agent
      .post(`/api/v1/environments/${devEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        metadata: [
          {
            key: 'PORT',
            isPresent: true,
            isEmpty: false,
            detectedType: 'port',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { port: true, number: true, string: true },
          },
          {
            key: 'DATABASE_URL',
            isPresent: true,
            isEmpty: false,
            detectedType: 'url',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { url: true, string: true },
          },
        ],
      });
    expect(devReimport.status).toBe(200);
    expect(devReimport.body.data.duplicateSkipped).toBe(true);

    // Import broken metadata into Production (typo DATABSE_URL + invalid PORT)
    const prodImport = await agent
      .post(`/api/v1/environments/${prodEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        metadata: [
          {
            key: 'DATABSE_URL',
            isPresent: true,
            isEmpty: false,
            detectedType: 'url',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { url: true },
          },
          {
            key: 'PORT',
            isPresent: true,
            isEmpty: false,
            detectedType: 'string',
            isValid: false,
            duplicateCount: 0,
            typeValidations: { port: false },
          },
        ],
      });
    expect(prodImport.status).toBe(201);
    expect(prodImport.body.data.report.status).toBe('BLOCKED');
    expect(prodImport.body.data.report.readinessScore).toBe(0);
    expect(prodImport.body.data.report.typoSuggestions[0].suggestedKey).toBe('DATABASE_URL');

    const prodSnapV1 = prodImport.body.data.snapshot._id;
    const prodReportId = prodImport.body.data.report._id;

    // Fix Production (creates v2)
    const prodFix = await agent
      .post(`/api/v1/environments/${prodEnv._id}/import`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        metadata: [
          {
            key: 'DATABASE_URL',
            isPresent: true,
            isEmpty: false,
            detectedType: 'url',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { url: true },
          },
          {
            key: 'PORT',
            isPresent: true,
            isEmpty: false,
            detectedType: 'port',
            isValid: true,
            duplicateCount: 0,
            typeValidations: { port: true },
          },
        ],
      });
    expect(prodFix.status).toBe(201);
    expect(prodFix.body.data.snapshot.version).toBe(2);
    expect(prodFix.body.data.report.status).toBe('READY');

    // Restore v1 metadata -> creates v3 without deleting history
    const restoreRes = await agent
      .post(`/api/v1/snapshots/${prodSnapV1}/restore`)
      .set('X-CSRF-Token', csrfToken);
    expect(restoreRes.status).toBe(201);
    expect(restoreRes.body.data.snapshot.version).toBe(3);
    expect(restoreRes.body.data.snapshot.restoredFromVersion).toBe(1);

    // History contains all 3 versions
    const histRes = await agent.get(`/api/v1/environments/${prodEnv._id}/history`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.snapshots).toHaveLength(3);

    // Compare Dev vs Prod
    const cmpRes = await agent
      .post(`/api/v1/projects/${projectId}/compare`)
      .set('X-CSRF-Token', csrfToken)
      .send({ environmentIds: [devEnv._id, prodEnv._id] });
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.data.summary.driftCount).toBeGreaterThan(0);

    // Verify zero secret value fields in MongoDB collections
    const dbSnaps = await ConfigurationSnapshot.find({ projectId }).lean();
    for (const s of dbSnaps) {
      for (const m of s.configurationMetadata) {
        expect(m.value).toBeUndefined();
      }
    }
    const dbReports = await ValidationReport.find({ projectId }).lean();
    expect(JSON.stringify(dbReports)).not.toContain('super-secret-password');

    // Export CSV & JSON reports
    const csvRes = await agent.get(`/api/v1/reports/${prodReportId}/export?format=csv`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');

    const jsonRes = await agent.get(`/api/v1/reports/${prodReportId}/export?format=json`);
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.text).not.toContain('super-secret-password');

    // Dashboard reflects real MongoDB counts
    const dashRes = await agent.get('/api/v1/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.cards.totalProjects).toBe(1);
    expect(dashRes.body.data.cards.totalEnvironments).toBe(4);
    expect(dashRes.body.data.cards.deploymentReadyEnvironments).toBe(1);
    expect(dashRes.body.data.cards.blockedEnvironments).toBe(1);

    // Malformed ObjectId handled cleanly with 400
    expect((await agent.get('/api/v1/projects/not-a-valid-id')).status).toBe(400);
  });
});

