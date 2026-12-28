import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from '../components/common/Logo.jsx';
import { extractApiError } from '../utils/format.js';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.')
      .regex(/[^A-Za-z0-9]/, 'Include at least one special character.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const WORKFLOW_STEPS = [
  { step: '01', text: 'Define required keys, expected types, and severity rules per project.' },
  { step: '02', text: 'Parse .env files locally in browser memory. Zero secrets uploaded.' },
  { step: '03', text: 'Compare environments in O(n + m) time and flag Levenshtein key typos.' },
  { step: '04', text: 'Version every metadata snapshot and export safe CSV or JSON reports.' },
];

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await registerUser(values);
      toast.success('Account created. Welcome to EnvSync.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Could not create account.'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F5F7] px-4 py-10 dark:bg-[#111315]">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-md border border-[#C8CDD6] bg-[#FBFBFC] md:grid-cols-2 dark:border-[#2A2F36] dark:bg-[#181B1F]">
        <div className="hidden flex-col justify-between border-r border-[#2A2F36] bg-[#181B1F] p-8 text-[#E6E8EB] md:flex">
          <div>
            <Logo />
            <h1 className="mt-7 text-xl font-bold leading-snug text-white">
              Structured configuration verification across every environment.
            </h1>
            <ol className="mt-6 divide-y divide-[#2A2F36] border-y border-[#2A2F36] text-xs text-[#D1D5DB]">
              {WORKFLOW_STEPS.map(({ step, text }) => (
                <li key={step} className="flex gap-3 py-3">
                  <span className="font-mono font-semibold text-[#60A5FA]">{step}</span>
                  <span className="leading-relaxed">{text}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="font-mono text-[11px] text-[#6B7280]">
            EnvSync / Frigga Cloud Labs Assessment
          </p>
        </div>

        <div className="p-8 sm:p-9">
          <h2 className="text-xl font-bold text-[#181B1F] dark:text-[#F3F4F6]">Create account</h2>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            Start auditing environment metadata securely.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#F87171]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="label-text">
                Full name
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                placeholder="Disha C Gowda"
                className="input-field"
                {...register('name')}
              />
              {errors.name && <p className="mt-1 text-xs text-[#B91C1C]">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="email" className="label-text">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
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
                autoComplete="new-password"
                placeholder="Min 8 chars, upper, lower, number, symbol"
                className="input-field"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="label-text">
                Confirm password
              </label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className="input-field"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.confirmPassword.message}</p>
              )}
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-2.5">
              <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#4B5563] dark:text-[#9CA3AF]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              Sign in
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
