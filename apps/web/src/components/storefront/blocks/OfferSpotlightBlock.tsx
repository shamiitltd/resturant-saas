'use client';

import React from 'react';
import Link from 'next/link';
import { Tag, ArrowRight } from 'lucide-react';
import type { OfferSpotlightProps, PublicSiteOfferDto } from '@restaurant-saas/contracts';
import type { StorefrontThemePalette } from '../theme';

interface OfferSpotlightBlockProps {
  props: Partial<OfferSpotlightProps>;
  tenantSlug: string;
  activeOffers: PublicSiteOfferDto[];
  theme: StorefrontThemePalette;
  accentColor: string;
}

export function OfferSpotlightBlock({
  props,
  tenantSlug,
  activeOffers,
  theme,
  accentColor,
}: OfferSpotlightBlockProps) {
  const heading =
    typeof props.heading === 'string' && props.heading.trim()
      ? props.heading.trim()
      : 'Current offers';
  const highlightText =
    typeof props.highlightText === 'string' ? props.highlightText.trim() : '';
  const validUntilText =
    typeof props.validUntilText === 'string' ? props.validUntilText.trim() : '';
  const showActiveOffers = props.showActiveOffers !== false;

  return (
    <section
      id="offers"
      aria-label={heading}
      style={{ borderColor: theme.border }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 shrink-0" style={{ color: accentColor }} strokeWidth={1.5} />
              <h2
                style={{ color: theme.textPrimary }}
                className="text-xl font-medium tracking-tight sm:text-2xl"
              >
                {heading}
              </h2>
            </div>
            {highlightText && (
              <p style={{ color: theme.textSecondary }} className="mt-1.5 max-w-2xl text-sm">
                {highlightText}
              </p>
            )}
          </div>

          <div className="flex items-center gap-4">
            {validUntilText && (
              <span style={{ color: theme.textMuted }} className="text-xs font-medium">
                {validUntilText}
              </span>
            )}
            <Link
              href={`/${tenantSlug}/menu`}
              style={{ color: accentColor }}
              className="inline-flex items-center gap-1 text-sm font-medium transition-opacity hover:opacity-80"
            >
              <span>Order now</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
        </div>

        {showActiveOffers && activeOffers.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeOffers.map((offer) => (
              <div
                key={offer.id}
                style={{
                  backgroundColor: theme.cardBg,
                  borderColor: theme.border,
                }}
                className="flex flex-col justify-between gap-3 rounded-xl border p-5"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      style={{ color: theme.textPrimary }}
                      className="text-base font-medium"
                    >
                      {offer.title}
                    </h3>
                    <span
                      style={{ color: accentColor }}
                      className="shrink-0 font-mono-code text-sm font-medium tabular-nums"
                    >
                      {offer.discountType === 'PERCENTAGE'
                        ? `${offer.discountValue}% off`
                        : `₹${(offer.discountValue / 100).toFixed(0)} off`}
                    </span>
                  </div>
                  {offer.description && (
                    <p
                      style={{ color: theme.textSecondary }}
                      className="mt-1.5 text-sm leading-relaxed"
                    >
                      {offer.description}
                    </p>
                  )}
                </div>

                {offer.code && (
                  <div className="pt-2">
                    <span
                      style={{
                        backgroundColor: theme.raisedBg,
                        borderColor: theme.border,
                        color: theme.textPrimary,
                      }}
                      className="inline-block rounded-md border px-2.5 py-1 font-mono-code text-xs font-medium tabular-nums"
                    >
                      {offer.code}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {showActiveOffers && activeOffers.length === 0 && !highlightText && (
          <p style={{ color: theme.textMuted }} className="mt-4 text-sm">
            No active promotions at the moment.
          </p>
        )}
      </div>
    </section>
  );
}
