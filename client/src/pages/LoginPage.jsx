import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from '../components/common/Logo.jsx';
import { extractApiError } from '../utils/format.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await login(values);
      toast.success('Welcome back to EnvSync.');
      const target = location.state?.from?.pathname || '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password.'));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 dark:bg-[#0F172A]">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="hidden flex-col justify-between bg-[#0F172A] p-8 text-white md:flex">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Zero-Secret Configuration Auditing
            </div>
            <h1 className="mt-6 text-2xl font-bold leading-tight tracking-tight">
              Catch configuration errors before they become production incidents.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Compare Development, Testing, Staging, and Production environments, detect typos with
              Levenshtein distance, and verify deployment readiness — without storing secret values.
            </p>
          </div>
          <div className="space-y-2.5 border-t border-slate-800 pt-5 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Browser-local `.env` parsing — secrets never leave your machine</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-400" aria-hidden="true" />
              <span>HttpOnly JWT cookies & CSRF double-submit protection</span>
            </div>
          </div>
        </div>

        <div className="p-8 sm:p-10">
          <div className="mb-8">
            <Logo />
            <h2 className="mt-6 text-2xl font-bold text-slate-900 dark:text-white">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Access your environment audits and deployment readiness reports.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label htmlFor="email" className="label-text">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="engineer@company.com"
                className="input-field"
                {...register('email')}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="label-text">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                className="input-field"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
              )}
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary mt-2 w-full py-2.5">
              <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            New to EnvSync?{' '}
            <Link
              to="/register"
              className="font-semibold text-[#4F46E5] hover:underline dark:text-indigo-400"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

