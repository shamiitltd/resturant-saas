'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { BistroLogo } from '@/components/BistroLogo';
import { NotificationBell } from '@/components/NotificationBell';
import {
  LayoutDashboard,
  Store,
  CreditCard,
  FileText,
  Shield,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { AuthMeResponseDto } from '@restaurant-saas/contracts';

const ADMIN_NAV = [
  { href: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/tenants', label: 'Restaurants', icon: Store },
  { href: '/admin/subscriptions', label: 'Plans & Entitlements', icon: CreditCard },
  { href: '/admin/audit', label: 'Audit Logs', icon: FileText },
];

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminName, setAdminName] = useState('Platform Admin');
  const [adminEmail, setAdminEmail] = useState('');
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function verifyAdmin() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          router.replace('/login');
          return;
        }
        const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
        if (cancelled) return;

        if (!profile.isPlatformAdmin) {
          router.replace('/access-denied');
          return;
        }

        setAdminName(profile.user.fullName || 'Platform Admin');
        setAdminEmail(profile.user.email || '');
        setAuthorized(true);
      } catch {
        if (!cancelled) router.replace('/login');
      }
    }
    verifyAdmin();
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  if (authorized === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Verifying platform administrator session...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-[#F8FAFC] text-[#111827]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col justify-between bg-[#0F172A] border-r border-slate-800 p-3.5 text-slate-300 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2 pt-2">
            <BistroLogo theme="light" size="sm" showSubtitle={false} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="px-1">
            <div className="flex items-center gap-2 rounded-lg border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-200">
              <Shield className="h-4 w-4 text-[#38BDF8] shrink-0" strokeWidth={1.5} />
              <span>Super Admin Console</span>
            </div>
          </div>

          <nav className="space-y-1 pt-1 text-[13px] font-medium max-h-[calc(100vh-210px)] overflow-y-auto scrollbar-none">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                    isActive
                      ? 'bg-[#1D4ED8] text-white font-medium'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-400'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 pt-3">
          <div className="flex items-center justify-between rounded-lg px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">{adminName}</p>
              <p className="truncate text-[11px] text-slate-400">{adminEmail}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} />
            </button>
            <span className="text-xs font-medium text-slate-500">
              Platform administration
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell accent="blue" />
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span>Platform operational</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto scrollbar-sleek-admin">
          {children}
        </main>
      </div>
    </div>
  );
}
