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
      toast.success('Signed in to EnvSync.');
      const target = location.state?.from?.pathname || '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password.'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F5F7] px-4 py-10 dark:bg-[#111315]">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-md border border-[#C8CDD6] bg-[#FBFBFC] md:grid-cols-2 dark:border-[#2A2F36] dark:bg-[#181B1F]">
        <div className="hidden flex-col justify-between border-r border-[#2A2F36] bg-[#181B1F] p-8 text-[#E6E8EB] md:flex">
          <div>
            <p className="inline-block rounded border border-[#343A43] bg-[#22262C] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[#93C5FD]">
              Zero-Secret Metadata Audit
            </p>
            <h1 className="mt-6 text-2xl font-bold leading-snug tracking-tight text-white">
              Catch configuration errors before they become production incidents.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9CA3AF]">
              Audit Development, Testing, Staging, and Production key metadata. Detect missing
              variables, invalid types, duplicates, and typos with Levenshtein distance while
              keeping secret values local.
            </p>
          </div>
          <dl className="space-y-2.5 border-t border-[#2A2F36] pt-5 text-xs text-[#9CA3AF]">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
              <dd>Browser-local .env parsing. Raw values never leave your device.</dd>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#60A5FA]" aria-hidden="true" />
              <dd>HttpOnly JWT session cookies with double-submit CSRF verification.</dd>
            </div>
          </dl>
        </div>

        <div className="p-8 sm:p-9">
          <div className="mb-7">
            <Logo />
            <h2 className="mt-6 text-xl font-bold text-[#181B1F] dark:text-[#F3F4F6]">Sign in</h2>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              Access your environment audits and readiness reports.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#F87171]"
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
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.email.message}</p>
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
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.password.message}</p>
              )}
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary mt-2 w-full py-2.5">
              <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#4B5563] dark:text-[#9CA3AF]">
            New to EnvSync?{' '}
            <Link
              to="/register"
              className="font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>

      <footer className="mt-5 flex items-center gap-4 text-xs text-[#6B7280] dark:text-[#7A828E]">
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        <span>|</span>
        <Link to="/terms" className="hover:underline">Terms of Service</Link>
      </footer>
    </div>
  );
}
