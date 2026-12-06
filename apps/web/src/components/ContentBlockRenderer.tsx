'use client';

import React from 'react';
import { Clock, MapPin, Phone, Tag, ArrowUpRight, Info } from 'lucide-react';
import type {
  ContentBlockDto,
  PublicSiteOfferDto,
  ThemePresetCode,
} from '@restaurant-saas/contracts';
import { STOREFRONT_THEME_PRESETS } from './storefront/theme';

export const THEME_PRESET_STYLES = STOREFRONT_THEME_PRESETS;

interface ContentBlockRendererProps {
  themePreset: ThemePresetCode;
  accentColor: string;
  blocks: ContentBlockDto[];
  activeOffers?: PublicSiteOfferDto[];
  compact?: boolean;
}

export function ContentBlockRenderer({
  themePreset,
  accentColor,
  blocks,
  activeOffers = [],
  compact = false,
}: ContentBlockRendererProps) {
  const theme = THEME_PRESET_STYLES[themePreset] || THEME_PRESET_STYLES.WARM_LINEN;
  const visibleBlocks = blocks.filter((b) => b.isVisible !== false);

  if (visibleBlocks.length === 0) {
    return null;
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {visibleBlocks.map((block) => {
        const props = (block.props || {}) as Record<string, any>;

        if (block.blockType === 'HERO_BANNER') {
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="overflow-hidden rounded-xl border"
            >
              <div className={compact ? 'p-4' : 'p-6'}>
                <h2 className={compact ? 'text-lg font-medium' : 'text-2xl font-medium'}>
                  {props.headline || 'Welcome'}
                </h2>
                {props.subheadline && (
                  <p
                    style={{ color: theme.textSecondary }}
                    className="mt-1.5 max-w-2xl text-sm"
                  >
                    {props.subheadline}
                  </p>
                )}
                {props.ctaLabel && (
                  <div className="mt-4">
                    <a
                      href={props.ctaHref || '#menu-catalog'}
                      style={{ backgroundColor: accentColor }}
                      className="inline-flex h-9 items-center rounded-lg px-4 text-xs font-medium text-white transition-opacity hover:opacity-90"
                    >
                      {props.ctaLabel}
                    </a>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (block.blockType === 'PROMO_BANNER') {
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.raisedBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {props.badge && (
                    <span
                      style={{ backgroundColor: accentColor }}
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                    >
                      {props.badge}
                    </span>
                  )}
                  <h3 className="text-sm font-medium">{props.title}</h3>
                </div>
                {props.description && (
                  <p style={{ color: theme.textSecondary }} className="mt-1 text-xs">
                    {props.description}
                  </p>
                )}
              </div>

              {props.offerCode && (
                <div
                  style={{
                    backgroundColor: theme.cardBg,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  }}
                  className="shrink-0 rounded-lg border px-3 py-1.5 font-mono-code text-xs font-medium tabular-nums"
                >
                  Code: {props.offerCode}
                </div>
              )}
            </section>
          );
        }

        if (block.blockType === 'OFFER_SPOTLIGHT') {
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 shrink-0" style={{ color: accentColor }} strokeWidth={1.5} />
                  <h3 className="text-sm font-medium">{props.heading || 'Active offers'}</h3>
                </div>
                {props.validUntilText && (
                  <span style={{ color: theme.textMuted }} className="text-xs">
                    {props.validUntilText}
                  </span>
                )}
              </div>

              {props.highlightText && (
                <p style={{ color: theme.textSecondary }} className="mt-1 text-xs">
                  {props.highlightText}
                </p>
              )}

              {props.showActiveOffers !== false && activeOffers.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeOffers.map((offer) => (
                    <div
                      key={offer.id}
                      style={{
                        backgroundColor: theme.raisedBg,
                        borderColor: theme.border,
                      }}
                      className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{offer.title}</div>
                        {offer.description && (
                          <div style={{ color: theme.textMuted }} className="truncate text-[11px]">
                            {offer.description}
                          </div>
                        )}
                      </div>
                      <span
                        style={{ color: accentColor }}
                        className="shrink-0 font-mono-code font-medium tabular-nums"
                      >
                        {offer.discountType === 'PERCENTAGE'
                          ? `${offer.discountValue}% off`
                          : `₹${(offer.discountValue / 100).toFixed(0)} off`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        }

        if (block.blockType === 'INFO_STRIP') {
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textSecondary,
              }}
              className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border px-4 py-3 text-xs"
            >
              {props.hoursText && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {props.hoursText}
                </span>
              )}
              {props.addressText && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {props.addressText}
                </span>
              )}
              {props.phoneText && (
                <span className="inline-flex items-center gap-1.5 font-mono-code tabular-nums">
                  <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {props.phoneText}
                </span>
              )}
              {props.serviceNote && (
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {props.serviceNote}
                </span>
              )}
            </section>
          );
        }

        if (block.blockType === 'STORY_SECTION') {
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="rounded-xl border p-5"
            >
              <h3 className="text-base font-medium">{props.title}</h3>
              <p style={{ color: theme.textSecondary }} className="mt-1.5 text-sm leading-relaxed">
                {props.body}
              </p>
            </section>
          );
        }

        if (block.blockType === 'LINK_LIST') {
          const links = Array.isArray(props.links) ? props.links : [];
          return (
            <section
              key={block.id}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="rounded-xl border p-4"
            >
              <h3 className="text-sm font-medium">{props.heading || 'Links'}</h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {links.map((lnk: any, idx: number) => (
                  <a
                    key={idx}
                    href={lnk.url || '#'}
                    style={{
                      backgroundColor: theme.raisedBg,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-opacity hover:opacity-80"
                  >
                    <span>{lnk.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </a>
                ))}
              </div>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
}
