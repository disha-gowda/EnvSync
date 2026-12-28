import { Router } from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
} from '../controllers/authController.js';
import { requireAuth, verifyCsrf } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { rejectSecretFields } from '../middleware/rejectSecretFields.js';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', rejectSecretFields, validateBody(registerSchema), register);
router.post('/login', rejectSecretFields, validateBody(loginSchema), login);
router.post('/logout', requireAuth, verifyCsrf, logout);
router.get('/me', requireAuth, getMe);
router.patch('/profile', requireAuth, verifyCsrf, rejectSecretFields, validateBody(updateProfileSchema), updateProfile);
router.patch('/password', requireAuth, verifyCsrf, rejectSecretFields, validateBody(changePasswordSchema), changePassword);

export default router;

