'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { fetchWithAuth } from '@/lib/api';
import { BistroLogo } from '@/components/BistroLogo';
import { NotificationBell } from '@/components/NotificationBell';
import {
  fetchTenantThemeById,
  getTenantThemeStyleVars,
  isDarkThemePreset,
} from '@/lib/tenant-theme';
import {
  Home,
  BarChart2,
  UtensilsCrossed,
  BookOpen,
  Users2,
  Layers,
  Store,
  HeartHandshake,
  GitFork,
  Settings,
  LogOut,
  MapPin,
  Menu,
  X,
  Tag,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import type { AuthMeResponseDto, ThemePresetCode } from '@restaurant-saas/contracts';

const OWNER_NAV_ITEMS = [
  { href: '/owner/dashboard', label: 'Overview', icon: Home },
  { href: '/owner/sales', label: 'Sales & Reports', icon: BarChart2 },
  { href: '/owner/menu', label: 'Menu Management', icon: UtensilsCrossed },
  { href: '/owner/tables', label: 'Tables & QR', icon: Layers },
  { href: '/owner/reservations', label: 'Reservations', icon: Calendar },
  { href: '/owner/offers', label: 'Offers & Promotions', icon: Tag },
  { href: '/owner/content', label: 'Storefront', icon: BookOpen },
  { href: '/owner/integrations', label: 'Food Delivery', icon: GitFork },
  { href: '/owner/staff', label: 'Staff & Roles', icon: Users2 },
  { href: '/owner/settings', label: 'Settings', icon: Settings },
];

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [restaurantName, setRestaurantName] = useState('Restaurant');
  const [outletName, setOutletName] = useState('Primary Outlet');
  const [userName, setUserName] = useState('Owner');
  const [userInitial, setUserInitial] = useState('O');
  const [tenantId, setTenantId] = useState<string>('');
  const [themePreset, setThemePreset] = useState<ThemePresetCode>('WARM_LINEN');
  const [accentColor, setAccentColor] = useState<string>('#C84B1F');

  useEffect(() => {
    async function loadProfile() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.replace('/login');
          return;
        }

        const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
        if (profile.isPlatformAdmin) {
          router.replace('/access-denied');
          return;
        }
        if (profile.memberships.length === 0) {
          router.replace('/register');
          return;
        }
        if (profile.memberships.length > 0) {
          const m = profile.memberships[0];
          setTenantId(m.tenantId);
          setRestaurantName(m.tenantName || 'Restaurant');
          if (m.locations.length > 0) {
            setOutletName(m.locations[0].name);
          }
          const themeRes = await fetchTenantThemeById(m.tenantId);
          if (themeRes) {
            setThemePreset(themeRes.themePreset);
            setAccentColor(themeRes.accentColor);
          }
        }
        const name = profile.user.fullName || session.user.user_metadata?.full_name || 'Owner';
        setUserName(name);
        setUserInitial(name.charAt(0).toUpperCase() || 'O');
        setAuthorized(true);
      } catch (err) {
        console.warn('Failed to load owner profile in layout:', err);
        router.replace('/login');
      }
    }
    loadProfile();
  }, [router]);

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
    router.push('/login');
  };

  if (!authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6F2] text-xs text-[#7A756D]">
        Verifying workspace session...
      </div>
    );
  }

  return (
    <div
      data-tenant-themed="true"
      data-theme-mode={isDarkThemePreset(themePreset) ? 'dark' : 'light'}
      className="flex min-h-screen w-full transition-colors"
      style={getTenantThemeStyleVars(themePreset, accentColor)}
      suppressHydrationWarning
    >
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#161513]/45 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Navigation Rail */}
      <aside
        suppressHydrationWarning
        style={{
          backgroundColor: 'var(--brand-raised, #EFECE6)',
          borderColor: 'var(--brand-border, #E5E1D8)',
          color: 'var(--brand-text-secondary, #524F49)',
        }}
        className={`fixed inset-y-0 left-0 z-50 w-60 shrink-0 border-r flex flex-col justify-between p-3.5 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1.5 pt-1">
            <BistroLogo theme="dark" size="sm" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              suppressHydrationWarning
              className="lg:hidden rounded-lg p-1 text-[#7A756D] hover:bg-[#E6E2DA] hover:text-[#161513]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1">
            <p className="px-2.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A756D]">
              Management
            </p>
            <nav className="space-y-0.5 text-[13px] font-medium max-h-[calc(100vh-195px)] overflow-y-auto scrollbar-none">
              {OWNER_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href === '/owner/dashboard' && pathname === '/dashboard');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
                      isActive
                        ? 'bg-white text-[#161513] font-semibold border border-[#E5E1D8] shadow-sm'
                        : 'text-[#524F49] border border-transparent hover:bg-[#E6E2DA]/70 hover:text-[#161513]'
                    }`}
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                      style={{
                        color: isActive
                          ? 'var(--brand-accent, #C84B1F)'
                          : 'var(--brand-text-muted, #7A756D)',
                      }}
                      strokeWidth={1.75}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="border-t border-[#E5E1D8] pt-3">
          <div className="flex items-center justify-between rounded-lg px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#171614] text-white font-medium text-xs">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#161513] truncate">{userName}</p>
                <p className="text-[11px] text-[#7A756D]">Owner</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              suppressHydrationWarning
              className="rounded-lg p-1.5 text-[#7A756D] hover:bg-[#E6E2DA] hover:text-[#161513] transition-colors"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full overflow-x-hidden" suppressHydrationWarning>
        <header className="h-14 bg-white border-b border-[#E5E1D8] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-40" suppressHydrationWarning>
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              suppressHydrationWarning
              className="lg:hidden p-1.5 text-[#524F49] hover:bg-[#EFECE6] rounded-lg"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/select-outlet"
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] hover:bg-[#EFECE6] px-2.5 py-1.5 text-xs font-medium text-[#161513] transition-colors truncate max-w-[260px] sm:max-w-sm"
            >
              <MapPin className="h-3.5 w-3.5 text-[#C84B1F] shrink-0" />
              <span className="truncate">{restaurantName} — {outletName}</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#7A756D] shrink-0" />
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell accent="ember" />
            <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#FBF0EB] text-[#C84B1F] font-semibold text-xs">
              {userInitial}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto scrollbar-sleek" suppressHydrationWarning>
          <div className="mx-auto w-full max-w-[1380px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
