'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, X, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { useCustomerCart } from '@/lib/customer-cart';
import { type StorefrontThemePalette, getContrastTextColor } from './theme';

interface StorefrontNavProps {
  tenantSlug: string;
  tenantName: string;
  theme: StorefrontThemePalette;
  accentColor: string;
  hasStorySection: boolean;
  hasOffersSection: boolean;
  hasVisitSection: boolean;
}

export function StorefrontNav({
  tenantSlug,
  tenantName,
  theme,
  accentColor,
  hasStorySection,
  hasOffersSection,
  hasVisitSection,
}: StorefrontNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { totalItemCount, session } = useCustomerCart();
  const ctaTextColor = getContrastTextColor(accentColor);

  const navLinks = [
    { label: 'Home', href: `/${tenantSlug}` },
    { label: 'Menu', href: `/${tenantSlug}/menu` },
    ...(hasOffersSection ? [{ label: 'Offers', href: '#offers' }] : []),
    ...(hasStorySection ? [{ label: 'Story', href: '#story' }] : []),
    ...(hasVisitSection ? [{ label: 'Visit', href: '#visit' }] : []),
  ];

  return (
    <header
      style={{
        backgroundColor: theme.pageBg,
        borderColor: theme.border,
      }}
      className="sticky top-0 z-30 border-b"
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href={`/${tenantSlug}`}
          className="flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span
            style={{ backgroundColor: accentColor, color: ctaTextColor }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            aria-hidden="true"
          >
            <UtensilsCrossed className="h-4 w-4" strokeWidth={1.5} />
          </span>
          <span
            style={{ color: theme.textPrimary }}
            className="truncate text-base font-medium tracking-tight sm:text-lg"
          >
            {tenantName}
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Restaurant navigation" className="hidden items-center gap-6 md:flex">
          {navLinks.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              style={{ color: theme.textSecondary }}
              className="text-sm font-medium transition-opacity hover:opacity-75"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          {session && (
            <span
              style={{
                backgroundColor: theme.raisedBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              <span>{session.tableLabel}</span>
            </span>
          )}

          {totalItemCount > 0 && (
            <Link
              href={`/${tenantSlug}/cart`}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium tabular-nums transition-opacity hover:opacity-80"
              aria-label={`View cart with ${totalItemCount} items`}
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.5} />
              <span>{totalItemCount}</span>
            </Link>
          )}

          <Link
            href={`/${tenantSlug}/menu`}
            style={{ backgroundColor: accentColor, color: ctaTextColor }}
            className="hidden h-9 items-center rounded-lg px-4 text-xs font-medium transition-opacity hover:opacity-90 sm:inline-flex"
          >
            Order menu
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            style={{
              borderColor: theme.border,
              color: theme.textPrimary,
              backgroundColor: theme.cardBg,
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border md:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
          }}
          className="border-t px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                style={{ color: theme.textPrimary }}
                className="flex h-10 items-center rounded-lg px-2 text-sm font-medium transition-opacity hover:opacity-75"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${theme.border}` }}>
              <Link
                href={`/${tenantSlug}/menu`}
                onClick={() => setMobileOpen(false)}
                style={{ backgroundColor: accentColor, color: ctaTextColor }}
                className="flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium"
              >
                Browse full menu
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
