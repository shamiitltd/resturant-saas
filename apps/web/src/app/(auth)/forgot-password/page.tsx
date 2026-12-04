'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { BistroLogo } from '@/components/BistroLogo';
import { AuthHeroPanel } from '@/components/AuthHeroPanel';
import { Button } from '@/components/ui';
import {
  ShieldCheck,
  Mail,
  Zap,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

const FORGOT_HERO_FEATURES = [
  { icon: ShieldCheck, label: 'Encrypted password reset flow' },
  { icon: Mail, label: 'Verification link sent to your work email' },
  { icon: Zap, label: 'Back into operations in minutes' },
];

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [devRecoveryLink, setDevRecoveryLink] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setDevRecoveryLink(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    try {
      localStorage.setItem('bistro_reset_email', cleanEmail);
    } catch {}

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        console.warn('Supabase resetPasswordForEmail notice:', error.message);
      }

      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
        const res = await fetch(`${apiUrl}/v1/auth/dev-recovery-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            redirectTo: `${window.location.origin}/reset-password`,
          }),
        });
        if (res.ok) {
          const devData = await res.json();
          if (devData.actionLink) {
            setDevRecoveryLink(devData.actionLink);
          }
        }
      } catch (devErr) {
        console.warn('Dev recovery link helper skipped:', devErr);
      }

      setSuccessMessage(
        `A password reset link has been dispatched to ${cleanEmail}. Please check your inbox and spam folder.`
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to dispatch reset instructions.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F7F6F2]">
      <AuthHeroPanel
        className="hidden lg:flex lg:w-[44%] xl:w-[40%]"
        titlePrefix="Recover your account"
        titleHighlight="securely"
        subtitle="Enter your registered work email to receive a secure password recovery link."
        features={FORGOT_HERO_FEATURES}
        footerBadge="Protected by Bistro OS"
      />

      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto scrollbar-sleek">
        <div className="mb-6 lg:hidden">
          <BistroLogo theme="dark" size="md" />
        </div>

        <div className="w-full max-w-[420px] rounded-xl border border-[#E5E1D8] bg-white p-7 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-[#161513]">
            Forgot password
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#7A756D]">
            Enter your registered email and we&apos;ll send a link to reset your password.
          </p>

          {errorMessage && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="mt-4 space-y-3">
              <div className="flex items-start gap-2.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#166534]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="flex-1">{successMessage}</div>
              </div>

              {devRecoveryLink && (
                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF]">
                    <Zap className="h-3.5 w-3.5" />
                    <span>Direct Recovery Link (Dev Mode)</span>
                  </div>
                  <p className="text-[11px] text-[#1E40AF]">
                    Open the password reset screen directly:
                  </p>
                  <a
                    href={devRecoveryLink}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] py-2 px-3 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors"
                  >
                    <span>Open Reset Password Screen</span>
                    <span aria-hidden="true">&rarr;</span>
                  </a>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="block text-xs font-medium text-[#161513]">
                Registered email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]" />
                <input
                  id="reset-email"
                  type="email"
                  placeholder="owner@restaurant.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E1D8] bg-white py-2 pl-9 pr-3 text-[13px] text-[#161513] placeholder:text-[#7A756D] hover:border-[#CFC9BD] focus:border-[#C84B1F] focus:outline-none focus:ring-2 focus:ring-[#C84B1F]/15 transition-colors"
                  required
                />
              </div>
            </div>

            <Button type="submit" loading={loading} size="lg" className="w-full">
              {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
            </Button>
          </form>

          <div className="mt-6 border-t border-[#E5E1D8] pt-4 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#524F49] hover:text-[#161513] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
