'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { BistroLogo } from '@/components/BistroLogo';
import { AuthHeroPanel } from '@/components/AuthHeroPanel';
import { Button } from '@/components/ui';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Bell,
  BarChart3,
  Store,
  Cloud,
} from 'lucide-react';
import type { AuthMeResponseDto } from '@restaurant-saas/contracts';

const LOGIN_HERO_FEATURES = [
  { icon: Bell, label: 'Real-time Order & Table Management' },
  { icon: BarChart3, label: 'Outlet Revenue & Sales Insights' },
  { icon: Store, label: 'Multi-Outlet Operations & RBAC' },
  { icon: Cloud, label: 'Direct UPI & Consolidated Billing' },
];

export default function LoginPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        throw new Error(error.message);
      }

      if (!data.session) {
        throw new Error('Authentication succeeded but no active session was returned.');
      }

      const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');

      if (profile.isPlatformAdmin) {
        router.push('/admin/dashboard');
        return;
      }

      if (profile.memberships.length === 0) {
        const pending = localStorage.getItem('pending_owner_onboarding');
        if (pending) {
          try {
            const payload = JSON.parse(pending);
            await fetchWithAuth<AuthMeResponseDto>('/v1/auth/register-owner', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            localStorage.removeItem('pending_owner_onboarding');
            localStorage.removeItem('pending_owner_password');
            router.push('/owner/dashboard');
            return;
          } catch (onboardingErr) {
            console.error('Pending onboarding on login error:', onboardingErr);
          }
        }
        router.push('/register');
        return;
      }

      const totalLocations = profile.memberships.flatMap((m) => m.locations);
      if (totalLocations.length > 1) {
        router.push('/select-outlet');
        return;
      }

      const roleCode = (
        profile.memberships[0]?.roles[0]?.code ||
        profile.memberships[0]?.roles[0]?.name ||
        ''
      ).toUpperCase();

      if (roleCode.includes('OWNER')) {
        router.push('/owner/dashboard');
      } else if (roleCode.includes('CHEF')) {
        router.push('/kitchen');
      } else if (roleCode.includes('WAITER')) {
        router.push('/waiter');
      } else {
        router.push('/reception');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('not confirmed') || msg.toLowerCase().includes('email_not_confirmed')) {
        router.push(`/verify-otp?email=${encodeURIComponent(email.trim().toLowerCase())}`);
        return;
      }
      setErrorMessage(msg || 'Failed to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F7F6F2]">
      <AuthHeroPanel
        className="hidden lg:flex lg:w-[44%] xl:w-[40%]"
        titlePrefix="Run your restaurant"
        titleHighlight="with clarity"
        subtitle="Unified platform for QR table ordering, kitchen display, staff coordination, and direct settlement."
        features={LOGIN_HERO_FEATURES}
        footerBadge="Bistro OS · Multi-Tenant Platform"
      />

      <div className="flex flex-1 flex-col justify-center items-center px-4 sm:px-8 lg:px-12 py-8 overflow-y-auto scrollbar-sleek">
        <div className="mb-6 lg:hidden">
          <BistroLogo theme="dark" size="md" />
        </div>

        <div className="w-full max-w-[420px] rounded-xl border border-[#E5E1D8] bg-white p-7 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-semibold tracking-tight text-[#161513]">
              Sign in to Bistro OS
            </h2>
            <p className="mt-1 text-xs text-[#7A756D]">
              Enter your workspace credentials to continue.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">
                <p>{errorMessage}</p>
                {errorMessage.toLowerCase().includes('email not confirmed') && (
                  <p className="mt-1">
                    <Link
                      href={`/verify-otp?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                      className="font-semibold underline"
                    >
                      Verify your email code
                    </Link>
                  </p>
                )}
              </div>
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
              {infoMessage}
            </div>
          )}

          {mounted ? (
            <form onSubmit={handleSubmit} className="space-y-4" suppressHydrationWarning>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-medium text-[#161513]">
                  Work email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]" strokeWidth={1.75} />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@restaurant.in"
                    className="w-full rounded-lg border border-[#E5E1D8] bg-white py-2 pl-9 pr-3 text-[13px] text-[#161513] placeholder:text-[#7A756D] hover:border-[#CFC9BD] focus:border-[#C84B1F] focus:outline-none focus:ring-2 focus:ring-[#C84B1F]/15 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#161513]">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-[#C84B1F] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]" strokeWidth={1.75} />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#E5E1D8] bg-white py-2 pl-9 pr-10 text-[13px] text-[#161513] placeholder:text-[#7A756D] hover:border-[#CFC9BD] focus:border-[#C84B1F] focus:outline-none focus:ring-2 focus:ring-[#C84B1F]/15 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#7A756D] hover:text-[#161513]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFC9BD] text-[#C84B1F] focus:ring-[#C84B1F]"
                />
                <span className="text-xs text-[#524F49]">Keep me signed in on this device</span>
              </label>

              <Button type="submit" loading={loading} size="lg" className="w-full">
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#E5E1D8]" />
                </div>
                <div className="relative flex justify-center text-[11px]">
                  <span className="bg-white px-2.5 text-[#7A756D]">or</span>
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() =>
                  setInfoMessage('Google OAuth requires configured provider credentials in your Supabase project.')
                }
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Continue with Google</span>
              </Button>
            </form>
          ) : (
            <div className="h-64 rounded-lg bg-[#EFECE6]" />
          )}

          <p className="mt-6 text-center text-xs text-[#524F49]">
            New to Bistro OS?{' '}
            <Link href="/register" className="font-semibold text-[#C84B1F] hover:underline">
              Create restaurant account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
