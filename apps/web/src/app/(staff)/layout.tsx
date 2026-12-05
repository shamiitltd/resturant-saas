'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChefHat, ClipboardList, User, Receipt, MapPin, LogOut, Calendar, Truck, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { NotificationBell } from '@/components/NotificationBell';
import {
  fetchTenantThemeById,
  getTenantThemeStyleVars,
  isDarkThemePreset,
} from '@/lib/tenant-theme';
import type { AuthMeResponseDto, ThemePresetCode } from '@restaurant-saas/contracts';

interface StationLink {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
}

const ALL_STATIONS: StationLink[] = [
  {
    href: '/reception',
    label: 'Reception',
    icon: ClipboardList,
    roles: ['RECEPTIONIST', 'MANAGER', 'OWNER'],
  },
  {
    href: '/billing',
    label: 'Billing',
    icon: Receipt,
    roles: ['RECEPTIONIST', 'MANAGER', 'OWNER'],
  },
  {
    href: '/kitchen',
    label: 'KDS',
    icon: ChefHat,
    roles: ['CHEF', 'MANAGER', 'OWNER'],
  },
  {
    href: '/waiter',
    label: 'Waiter',
    icon: User,
    roles: ['WAITER', 'MANAGER', 'OWNER'],
  },
  {
    href: '/reservations',
    label: 'Reservations',
    icon: Calendar,
    roles: ['RECEPTIONIST', 'WAITER', 'MANAGER', 'OWNER'],
  },
  {
    href: '/external-orders',
    label: 'External Orders',
    icon: Truck,
    roles: ['RECEPTIONIST', 'MANAGER', 'OWNER'],
  },
];

export default function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('Staff');
  const [userRole, setUserRole] = useState<string>('STAFF');
  const [outletName, setOutletName] = useState<string>('Main Outlet');
  const [allowedStations, setAllowedStations] = useState<StationLink[]>([]);
  const [tenantId, setTenantId] = useState<string>('');
  const [themePreset, setThemePreset] = useState<ThemePresetCode>('WARM_LINEN');
  const [accentColor, setAccentColor] = useState<string>('#C84B1F');

  useEffect(() => {
    async function checkAuthAndRole() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          router.replace('/login');
          return;
        }

        const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
        if (profile.isPlatformAdmin) {
          router.replace('/access-denied');
          return;
        }
        if (profile.memberships.length > 0) {
          const m = profile.memberships[0];
          setTenantId(m.tenantId);
          const themeRes = await fetchTenantThemeById(m.tenantId);
          if (themeRes) {
            setThemePreset(themeRes.themePreset);
            setAccentColor(themeRes.accentColor);
          }
          try {
            localStorage.setItem('staff_tenant_id', m.tenantId);
            if (m.locations.length > 0) {
              localStorage.setItem('staff_location_id', m.locations[0].id);
            }
          } catch {}
        }

        const role =
          profile.memberships[0]?.roles[0]?.code?.toUpperCase() ||
          profile.memberships[0]?.roles[0]?.name?.toUpperCase() ||
          'STAFF';

        const name =
          profile.user.fullName ||
          session.user.user_metadata?.full_name ||
          session.user.email?.split('@')[0] ||
          'Staff';

        const location =
          profile.memberships[0]?.locations[0]?.name || 'Main Outlet';

        setUserName(name);
        setUserRole(role);
        setOutletName(location);

        // Filter permitted stations based on user's role
        const permitted = ALL_STATIONS.filter(
          (s) => s.roles.includes(role) || role === 'OWNER' || role === 'MANAGER'
        );
        setAllowedStations(permitted);

        // Enforce RBAC station routing:
        // If user is a CHEF, they cannot access /staff/reception or /staff/waiter
        if (role === 'CHEF') {
          if (pathname.includes('/reception') || pathname.includes('/waiter') || pathname.includes('/billing') || pathname.includes('/reservations') || pathname.includes('/external-orders')) {
            router.replace('/kitchen');
            return;
          }
        } else if (role === 'WAITER') {
          if (pathname.includes('/kitchen') || pathname.includes('/reception') || pathname.includes('/billing') || pathname.includes('/external-orders')) {
            router.replace('/waiter');
            return;
          }
        } else if (role === 'RECEPTIONIST') {
          if (pathname.includes('/kitchen')) {
            router.replace('/reception');
            return;
          }
        }

        setLoading(false);
      } catch (err) {
        console.warn('Failed to resolve staff profile in layout:', err);
        setLoading(false);
      }
    }

    checkAuthAndRole();
  }, [pathname, router]);

  useEffect(() => {
    const onThemeUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      if (!tenantId || !detail.tenantId || detail.tenantId === tenantId) {
        setThemePreset(detail.themePreset);
        setAccentColor(detail.accentColor);
      }
    };
    window.addEventListener('tenant-theme-updated', onThemeUpdated);
    return () => window.removeEventListener('tenant-theme-updated', onThemeUpdated);
  }, [tenantId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  const isCurrentActive = (href: string) => {
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6F2] text-xs text-[#7A756D]">
        Verifying station access...
      </div>
    );
  }

  return (
    <div
      data-tenant-themed="true"
      data-theme-mode={isDarkThemePreset(themePreset) ? 'dark' : 'light'}
      className="flex min-h-screen flex-col transition-colors"
      style={getTenantThemeStyleVars(themePreset, accentColor)}
    >
      <header
        style={{
          backgroundColor: 'var(--brand-card, #FFFFFF)',
          borderColor: 'var(--brand-border, #E5E1D8)',
        }}
        className="sticky top-0 z-40 flex min-h-[56px] flex-wrap items-center justify-between gap-3 border-b px-4 py-2 sm:px-6"
      >
        <div className="flex items-center gap-4 overflow-x-auto scrollbar-none">
          <Link href={allowedStations[0]?.href || '/kitchen'} className="flex items-center gap-2 shrink-0">
            <span className="rounded-md bg-[#171614] px-2 py-0.5 font-mono-code text-[11px] font-medium text-white">
              OPS
            </span>
            <span className="font-semibold text-[#161513] text-sm hidden sm:inline">Floor &amp; Kitchen</span>
          </Link>

          <nav
            style={{
              backgroundColor: 'var(--brand-raised, #EFECE6)',
              borderColor: 'var(--brand-border, #E5E1D8)',
            }}
            className="flex items-center gap-1 rounded-lg border p-1 text-xs font-medium"
          >
            {allowedStations.map((station) => {
              const Icon = station.icon;
              const active = isCurrentActive(station.href);
              return (
                <Link
                  key={station.href}
                  href={station.href}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--brand-card, #FFFFFF)',
                          color: 'var(--brand-accent, #C84B1F)',
                        }
                      : { color: 'var(--brand-text-secondary, #524F49)' }
                  }
                  className="flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{station.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          {(userRole === 'OWNER' || userRole === 'MANAGER') && (
            <Link
              href="/owner/dashboard"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] px-2.5 text-xs font-medium text-[#161513] transition-colors hover:bg-[#E5E1D8]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#524F49]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Owner dashboard</span>
              <span className="sm:hidden">Owner</span>
            </Link>
          )}

          <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 py-1 text-xs font-medium text-[#524F49]">
            <MapPin className="h-3.5 w-3.5 text-[#C84B1F]" />
            <span className="truncate max-w-[140px]">{outletName}</span>
          </div>

          <span className="rounded-md border border-[#E5E1D8] bg-[#EFECE6] px-2 py-0.5 font-mono-code text-[11px] font-medium text-[#524F49] uppercase">
            {userRole}
          </span>

          <span className="text-xs font-medium text-[#524F49] hidden md:inline">
            {userName}
          </span>

          <NotificationBell accent="ember" />

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] hover:bg-[#EFECE6] hover:text-[#161513] transition-colors"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 overflow-y-auto scrollbar-sleek">
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>
    </div>
  );
}
