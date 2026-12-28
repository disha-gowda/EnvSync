import { Router } from 'express';
import {
  getEnvironment,
  updateEnvironment,
  deleteEnvironment,
} from '../controllers/environmentController.js';
import {
  importConfiguration,
  getConfigurations,
  addConfigurationKey,
  updateConfigurationKey,
  deleteConfigurationKey,
  validateEnvironment,
  dismissTypoSuggestion,
  getEnvironmentHistory,
} from '../controllers/configurationController.js';
import { requireAuth, verifyCsrf } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { rejectSecretFields } from '../middleware/rejectSecretFields.js';
import { updateEnvironmentSchema } from '../validators/projectValidators.js';
import {
  importConfigurationSchema,
  metadataEntrySchema,
  dismissTypoSchema,
} from '../validators/configValidators.js';

const router = Router();

router.use(requireAuth, verifyCsrf);

router.get('/:id', validateObjectId('id'), getEnvironment);
router.patch('/:id', validateObjectId('id'), rejectSecretFields, validateBody(updateEnvironmentSchema), updateEnvironment);
router.delete('/:id', validateObjectId('id'), deleteEnvironment);

router.post('/:id/import', validateObjectId('id'), rejectSecretFields, validateBody(importConfigurationSchema), importConfiguration);
router.get('/:id/configurations', validateObjectId('id'), getConfigurations);
router.post('/:id/configurations', validateObjectId('id'), rejectSecretFields, validateBody(metadataEntrySchema), addConfigurationKey);
router.patch('/:id/configurations/:key', validateObjectId('id'), rejectSecretFields, validateBody(metadataEntrySchema.partial()), updateConfigurationKey);
router.delete('/:id/configurations/:key', validateObjectId('id'), deleteConfigurationKey);
router.post('/:id/validate', validateObjectId('id'), rejectSecretFields, validateEnvironment);
router.patch('/:id/typos/dismiss', validateObjectId('id'), rejectSecretFields, validateBody(dismissTypoSchema), dismissTypoSuggestion);
router.get('/:id/history', validateObjectId('id'), getEnvironmentHistory);

export default router;

