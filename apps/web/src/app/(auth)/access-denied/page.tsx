'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { BistroLogo } from '@/components/BistroLogo';
import { ShieldAlert, ArrowLeft, Info, Headphones } from 'lucide-react';
import type { AuthMeResponseDto } from '@restaurant-saas/contracts';

export default function AccessDeniedPage() {
  const [userName, setUserName] = useState('Signed-in User');
  const [userInitials, setUserInitials] = useState('U');
  const [dashboardUrl, setDashboardUrl] = useState('/login');

  useEffect(() => {
    async function resolveUser() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session) {
          const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
          const name =
            profile.user.fullName ||
            session.user.user_metadata?.full_name ||
            session.user.email?.split('@')[0] ||
            'Staff Member';
          setUserName(name);
          setUserInitials(
            name
              .split(' ')
              .map((n: string) => n[0])
              .slice(0, 2)
              .join('')
              .toUpperCase() || 'U'
          );

          if (profile.isPlatformAdmin) {
            setDashboardUrl('/admin/dashboard');
          } else if (profile.memberships.length > 0) {
            const role = profile.memberships[0]?.roles[0]?.name?.toLowerCase() || '';
            if (role.includes('owner')) {
              setDashboardUrl('/owner/dashboard');
            } else if (role.includes('chef')) {
              setDashboardUrl('/kitchen');
            } else if (role.includes('waiter')) {
              setDashboardUrl('/waiter');
            } else {
              setDashboardUrl('/reception');
            }
          } else {
            setDashboardUrl('/select-outlet');
          }
        }
      } catch {
        setDashboardUrl('/select-outlet');
      }
    }

    resolveUser();
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#F7F6F2] text-[#161513] flex flex-col">
      <header className="w-full bg-[#171614] px-6 py-3.5 flex items-center justify-between border-b border-[#2B2925]">
        <BistroLogo theme="light" size="sm" />
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C84B1F]/20 border border-[#C84B1F]/40 text-[#E87A52] font-semibold text-xs">
            {userInitials}
          </div>
          <span className="text-xs font-medium text-white hidden sm:inline-block">
            {userName}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-6 py-16 flex flex-col justify-center">
        <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B]">
            <ShieldAlert className="h-4 w-4" />
            <span>Access Denied</span>
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#161513]">
              You don&apos;t have permission to view this page.
            </h1>
            <p className="mt-2 text-sm text-[#524F49] leading-relaxed">
              Your account is signed in, but your current role or outlet membership does not grant access to this resource.
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#161513]">
              <Info className="h-4 w-4 text-[#C84B1F]" />
              <span>Possible reasons</span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#524F49] pl-5 list-disc">
              <li>Your assigned staff role is restricted to specific stations.</li>
              <li>You are attempting to open another restaurant or outlet context.</li>
              <li>An owner or platform administrator recently updated your permissions.</li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={dashboardUrl}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white hover:bg-[#AC3D16] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Go to Workspace
            </Link>

            <a
              href="mailto:support@thebistroos.com"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E5E1D8] bg-white px-4 text-xs font-medium text-[#161513] hover:bg-[#EFECE6] transition-colors"
            >
              <Headphones className="h-4 w-4 text-[#7A756D]" />
              Contact Support
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
