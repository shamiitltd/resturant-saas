'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChefHat, ClipboardList, User, Receipt, MapPin, LogOut, Calendar } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { NotificationBell } from '@/components/NotificationBell';
import type { AuthMeResponseDto } from '@restaurant-saas/contracts';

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
    roles: ['RECEPTIONIST', 'MANAGER', 'OWNER', 'PLATFORM_ADMIN'],
  },
  {
    href: '/billing',
    label: 'Billing',
    icon: Receipt,
    roles: ['RECEPTIONIST', 'MANAGER', 'OWNER', 'PLATFORM_ADMIN'],
  },
  {
    href: '/kitchen',
    label: 'KDS',
    icon: ChefHat,
    roles: ['CHEF', 'MANAGER', 'OWNER', 'PLATFORM_ADMIN'],
  },
  {
    href: '/waiter',
    label: 'Waiter',
    icon: User,
    roles: ['WAITER', 'MANAGER', 'OWNER', 'PLATFORM_ADMIN'],
  },
  {
    href: '/reservations',
    label: 'Reservations',
    icon: Calendar,
    roles: ['RECEPTIONIST', 'WAITER', 'MANAGER', 'OWNER', 'PLATFORM_ADMIN'],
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
        if (profile.memberships.length > 0) {
          const m = profile.memberships[0];
          try {
            localStorage.setItem('staff_tenant_id', m.tenantId);
            if (m.locations.length > 0) {
              localStorage.setItem('staff_location_id', m.locations[0].id);
            }
          } catch {}
        }

        const role = profile.isPlatformAdmin
          ? 'PLATFORM_ADMIN'
          : profile.memberships[0]?.roles[0]?.code?.toUpperCase() ||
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
          (s) => s.roles.includes(role) || role === 'PLATFORM_ADMIN' || role === 'OWNER' || role === 'MANAGER'
        );
        setAllowedStations(permitted);

        // Enforce RBAC station routing:
        // If user is a CHEF, they cannot access /staff/reception or /staff/waiter
        if (role === 'CHEF') {
          if (pathname.includes('/reception') || pathname.includes('/waiter') || pathname.includes('/billing') || pathname.includes('/reservations')) {
            router.replace('/kitchen');
            return;
          }
        } else if (role === 'WAITER') {
          if (pathname.includes('/kitchen') || pathname.includes('/reception') || pathname.includes('/billing')) {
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
    <div className="flex min-h-screen flex-col bg-[#F7F6F2] text-[#161513]">
      <header className="sticky top-0 z-40 flex min-h-[56px] flex-wrap items-center justify-between gap-3 border-b border-[#E5E1D8] bg-white px-4 py-2 sm:px-6">
        <div className="flex items-center gap-4 overflow-x-auto scrollbar-none">
          <Link href={allowedStations[0]?.href || '/kitchen'} className="flex items-center gap-2 shrink-0">
            <span className="rounded-md bg-[#171614] px-2 py-0.5 font-mono-code text-[11px] font-medium text-white">
              OPS
            </span>
            <span className="font-semibold text-[#161513] text-sm hidden sm:inline">Floor &amp; Kitchen</span>
          </Link>

          <nav className="flex items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium">
            {allowedStations.map((station) => {
              const Icon = station.icon;
              const active = isCurrentActive(station.href);
              return (
                <Link
                  key={station.href}
                  href={station.href}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#C84B1F] shadow-2xs'
                      : 'text-[#524F49] hover:text-[#161513]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{station.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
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
