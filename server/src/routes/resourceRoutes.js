import { Router } from 'express';
import { updateRule, deleteRule } from '../controllers/ruleController.js';
import {
  getSnapshot,
  restoreSnapshot,
  compareSnapshots,
} from '../controllers/configurationController.js';
import {
  listReports,
  getReport,
  exportReport,
  getDashboard,
  getActivity,
} from '../controllers/reportController.js';
import { requireAuth, verifyCsrf } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { rejectSecretFields } from '../middleware/rejectSecretFields.js';
import { updateRuleSchema, compareSnapshotsSchema } from '../validators/configValidators.js';

export const ruleRouter = Router();
ruleRouter.use(requireAuth, verifyCsrf);
ruleRouter.patch('/:id', validateObjectId('id'), rejectSecretFields, validateBody(updateRuleSchema), updateRule);
ruleRouter.delete('/:id', validateObjectId('id'), deleteRule);

export const snapshotRouter = Router();
snapshotRouter.use(requireAuth, verifyCsrf);
snapshotRouter.post('/compare', rejectSecretFields, validateBody(compareSnapshotsSchema), compareSnapshots);
snapshotRouter.get('/:id', validateObjectId('id'), getSnapshot);
snapshotRouter.post('/:id/restore', validateObjectId('id'), restoreSnapshot);

export const reportRouter = Router();
reportRouter.use(requireAuth, verifyCsrf);
reportRouter.get('/', listReports);
reportRouter.get('/:id/export', validateObjectId('id'), exportReport);
reportRouter.get('/:id', validateObjectId('id'), getReport);

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get('/', getDashboard);

export const activityRouter = Router();
activityRouter.use(requireAuth);
activityRouter.get('/', getActivity);

