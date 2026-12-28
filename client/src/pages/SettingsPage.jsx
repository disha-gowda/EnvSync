import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Sun, Moon, ShieldCheck, KeyRound, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { extractApiError } from '../utils/format.js';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [pwError, setPwError] = useState('');

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name || '' },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSaveProfile = async (values) => {
    try {
      const res = await api.patch('/auth/profile', values);
      updateUser(res.data?.data?.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update profile.'));
    }
  };

  const onChangePassword = async (values) => {
    setPwError('');
    try {
      await api.patch('/auth/password', values);
      passwordForm.reset();
      toast.success('Password updated successfully.');
    } catch (err) {
      setPwError(extractApiError(err, 'Could not change password.'));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Profile & Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your account profile, security credentials, and display preferences.
        </p>
      </div>

      {/* Profile */}
      <section className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Profile Information</h2>
        </div>
        <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
          <div>
            <label htmlFor="settings-email" className="label-text">Email address</label>
            <input id="settings-email" value={user?.email || ''} disabled className="input-field" />
          </div>
          <div>
            <label htmlFor="settings-name" className="label-text">Full name</label>
            <input id="settings-name" className="input-field" {...profileForm.register('name')} />
            {profileForm.formState.errors.name && (
              <p className="mt-1 text-xs text-[#DC2626]">{profileForm.formState.errors.name.message}</p>
            )}
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={profileForm.formState.isSubmitting} className="btn-primary">
              Save Profile
            </button>
          </div>
        </form>
      </section>

      {/* Password */}
      <section className="card p-6">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Change Password</h2>
        </div>
        {pwError && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {pwError}
          </div>
        )}
        <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
          <div>
            <label htmlFor="curr-pw" className="label-text">Current password</label>
            <input id="curr-pw" type="password" className="input-field" {...passwordForm.register('currentPassword')} />
            {passwordForm.formState.errors.currentPassword && (
              <p className="mt-1 text-xs text-[#DC2626]">{passwordForm.formState.errors.currentPassword.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="new-pw" className="label-text">New password</label>
              <input id="new-pw" type="password" className="input-field" {...passwordForm.register('newPassword')} />
              {passwordForm.formState.errors.newPassword && (
                <p className="mt-1 text-xs text-[#DC2626]">{passwordForm.formState.errors.newPassword.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="conf-pw" className="label-text">Confirm new password</label>
              <input id="conf-pw" type="password" className="input-field" {...passwordForm.register('confirmPassword')} />
              {passwordForm.formState.errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#DC2626]">{passwordForm.formState.errors.confirmPassword.message}</p>
              )}
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={passwordForm.formState.isSubmitting} className="btn-primary">
              Update Password
            </button>
          </div>
        </form>
      </section>

      {/* Appearance & Security */}
      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Toggle between light and dark workspace themes.
            </p>
          </div>
          <button type="button" onClick={toggleTheme} className="btn-secondary">
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </button>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <span>
            Sessions use HttpOnly JWT cookies with SameSite=Lax and double-submit CSRF tokens.
            Environment variable values are never persisted by EnvSync.
          </span>
        </div>
      </section>
    </div>
  );
}

