import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess, asyncHandler } from '../utils/response.js';
import { issueSessionCookies, clearSessionCookies } from '../middleware/auth.js';
import { logActivity } from '../services/activityService.js';
import { CSRF_COOKIE_NAME } from '../utils/constants.js';

const BCRYPT_SALT_ROUNDS = 10;

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, [
      { field: 'email', message: 'Email address is already registered.' },
    ]);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });

  const csrfToken = issueSessionCookies(res, user._id);

  await logActivity({
    userId: user._id,
    action: 'user.registered',
    details: { email: user.email },
  });

  return sendSuccess(res, 201, 'Account created successfully.', {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    csrfToken,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  const csrfToken = issueSessionCookies(res, user._id);

  await logActivity({
    userId: user._id,
    action: 'user.logged_in',
    details: { email: user.email },
  });

  return sendSuccess(res, 200, 'Logged in successfully.', {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    csrfToken,
  });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.user) {
    await logActivity({
      userId: req.user._id,
      action: 'user.logged_out',
      details: {},
    });
  }
  clearSessionCookies(res);
  return sendSuccess(res, 200, 'Logged out successfully.');
});

export const getMe = asyncHandler(async (req, res) => {
  const csrfToken = req.cookies?.[CSRF_COOKIE_NAME] || null;
  return sendSuccess(res, 200, 'Authenticated user profile retrieved.', {
    user: {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      createdAt: req.user.createdAt,
      updatedAt: req.user.updatedAt,
    },
    csrfToken,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name } = req.body;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { name } },
    { new: true, runValidators: true }
  );

  await logActivity({
    userId: req.user._id,
    action: 'user.profile_updated',
    details: { name: user.name },
  });

  return sendSuccess(res, 200, 'Profile updated successfully.', { user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+passwordHash');
  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400, [
      { field: 'currentPassword', message: 'Current password does not match.' },
    ]);
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await user.save();

  // Re-issue fresh session and CSRF cookies after credential rotation
  const csrfToken = issueSessionCookies(res, user._id);

  await logActivity({
    userId: req.user._id,
    action: 'user.password_changed',
    details: {},
  });

  return sendSuccess(res, 200, 'Password changed successfully.', { csrfToken });
});

