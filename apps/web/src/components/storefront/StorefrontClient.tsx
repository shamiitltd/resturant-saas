'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PublicMenuResponseDto, PublicSiteResponseDto } from '@restaurant-saas/contracts';
import { CustomerCartProvider } from '@/lib/customer-cart';
import {
  cacheTenantTheme,
  getContrastTextColor,
  normalizeAccentColor,
  resolveStorefrontTheme,
} from './theme';
import { StorefrontNav } from './StorefrontNav';
import { StorefrontBlockRegistry } from './StorefrontBlockRegistry';
import { StorefrontMenuHighlights } from './StorefrontMenuHighlights';
import { StorefrontFooter } from './StorefrontFooter';

interface StorefrontClientProps {
  site: PublicSiteResponseDto;
  menu: PublicMenuResponseDto | null;
}

export function StorefrontClient({ site, menu }: StorefrontClientProps) {
  const theme = resolveStorefrontTheme(site.themePreset);
  const accentColor = normalizeAccentColor(site.accentColor);
  const ctaTextColor = getContrastTextColor(accentColor);

  useEffect(() => {
    cacheTenantTheme(site.tenantSlug, site.themePreset, accentColor);
  }, [site.tenantSlug, site.themePreset, accentColor]);

  const visibleBlocks = (site.blocks || []).filter((b) => b && b.isVisible !== false);
  const hasStorySection = visibleBlocks.some((b) => b.blockType === 'STORY_SECTION');
  const hasOffersSection = visibleBlocks.some((b) => b.blockType === 'OFFER_SPOTLIGHT');
  const hasVisitSection = visibleBlocks.some((b) => b.blockType === 'INFO_STRIP');

  return (
    <CustomerCartProvider>
      <div
        style={{
          backgroundColor: theme.pageBg,
          color: theme.textPrimary,
        }}
        className="flex min-h-screen flex-col"
      >
        <StorefrontNav
          tenantSlug={site.tenantSlug}
          tenantName={site.tenantName}
          theme={theme}
          accentColor={accentColor}
          hasStorySection={hasStorySection}
          hasOffersSection={hasOffersSection}
          hasVisitSection={hasVisitSection}
        />

        <main className="flex-1">
          {visibleBlocks.length > 0 ? (
            <StorefrontBlockRegistry
              blocks={visibleBlocks}
              tenantSlug={site.tenantSlug}
              tenantName={site.tenantName}
              tagline={site.tagline}
              activeOffers={site.activeOffers || []}
              theme={theme}
              accentColor={accentColor}
            />
          ) : (
            <section
              aria-label={site.tenantName}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
              }}
              className="border-b"
            >
              <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
                <div className="max-w-2xl">
                  <h1
                    style={{ color: theme.textPrimary }}
                    className="text-3xl font-medium tracking-tight sm:text-5xl"
                  >
                    {site.tenantName}
                  </h1>
                  <p
                    style={{ color: theme.textSecondary }}
                    className="mt-4 text-base leading-relaxed sm:text-lg"
                  >
                    {site.tagline || 'Freshly prepared to order for dine-in table service.'}
                  </p>
                  <div className="mt-8">
                    <Link
                      href={`/${site.tenantSlug}/menu`}
                      style={{ backgroundColor: accentColor, color: ctaTextColor }}
                      className="inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-opacity hover:opacity-90"
                    >
                      <span>Explore digital menu</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {menu && (
            <StorefrontMenuHighlights
              menu={menu}
              tenantSlug={site.tenantSlug}
              theme={theme}
              accentColor={accentColor}
            />
          )}
        </main>

        <StorefrontFooter
          tenantSlug={site.tenantSlug}
          tenantName={site.tenantName}
          tagline={site.tagline}
          blocks={visibleBlocks}
          theme={theme}
        />
      </div>
    </CustomerCartProvider>
  );
}
