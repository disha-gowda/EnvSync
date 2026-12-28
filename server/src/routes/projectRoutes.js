import { Router } from 'express';
import {
  listProjects,
  createProject,
  getProject,
  updateProject,
  deleteProject,
} from '../controllers/projectController.js';
import { listEnvironments, createEnvironment } from '../controllers/environmentController.js';
import { listRules, createRule } from '../controllers/ruleController.js';
import { compareProjectEnvironments } from '../controllers/reportController.js';
import { requireAuth, verifyCsrf } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { rejectSecretFields } from '../middleware/rejectSecretFields.js';
import {
  createProjectSchema,
  updateProjectSchema,
  createEnvironmentSchema,
} from '../validators/projectValidators.js';
import { createRuleSchema, compareEnvironmentsSchema } from '../validators/configValidators.js';

const router = Router();

router.use(requireAuth, verifyCsrf);

router.get('/', listProjects);
router.post('/', rejectSecretFields, validateBody(createProjectSchema), createProject);
router.get('/:id', validateObjectId('id'), getProject);
router.patch('/:id', validateObjectId('id'), rejectSecretFields, validateBody(updateProjectSchema), updateProject);
router.delete('/:id', validateObjectId('id'), deleteProject);

router.get('/:projectId/environments', validateObjectId('projectId'), listEnvironments);
router.post(
  '/:projectId/environments',
  validateObjectId('projectId'),
  rejectSecretFields,
  validateBody(createEnvironmentSchema),
  createEnvironment
);

router.get('/:projectId/rules', validateObjectId('projectId'), listRules);
router.post(
  '/:projectId/rules',
  validateObjectId('projectId'),
  rejectSecretFields,
  validateBody(createRuleSchema),
  createRule
);

router.post(
  '/:projectId/compare',
  validateObjectId('projectId'),
  rejectSecretFields,
  validateBody(compareEnvironmentsSchema),
  compareProjectEnvironments
);

export default router;

