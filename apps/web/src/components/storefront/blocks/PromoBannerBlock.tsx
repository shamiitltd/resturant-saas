'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Copy, Check, ArrowRight } from 'lucide-react';
import type { PromoBannerProps } from '@restaurant-saas/contracts';
import { type StorefrontThemePalette, getContrastTextColor } from '../theme';

interface PromoBannerBlockProps {
  props: Partial<PromoBannerProps>;
  tenantSlug: string;
  theme: StorefrontThemePalette;
  accentColor: string;
}

export function PromoBannerBlock({
  props,
  tenantSlug,
  theme,
  accentColor,
}: PromoBannerBlockProps) {
  const [copied, setCopied] = useState(false);

  const title = typeof props.title === 'string' && props.title.trim() ? props.title.trim() : '';
  const description = typeof props.description === 'string' ? props.description.trim() : '';
  const badge = typeof props.badge === 'string' ? props.badge.trim() : '';
  const offerCode = typeof props.offerCode === 'string' ? props.offerCode.trim() : '';
  const ctaLabel = typeof props.ctaLabel === 'string' ? props.ctaLabel.trim() : '';

  if (!title && !description && !offerCode) {
    return null;
  }

  const badgeTextColor = getContrastTextColor(accentColor);

  const handleCopy = async () => {
    if (!offerCode || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(offerCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <section
      aria-label={title || 'Promotion'}
      style={{
        backgroundColor: theme.raisedBg,
        borderColor: theme.border,
      }}
      className="border-b"
    >
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center lg:px-8">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            {badge && (
              <span
                style={{ backgroundColor: accentColor, color: badgeTextColor }}
                className="rounded-md px-2 py-0.5 text-xs font-medium"
              >
                {badge}
              </span>
            )}
            {title && (
              <h2
                style={{ color: theme.textPrimary }}
                className="text-base font-medium sm:text-lg"
              >
                {title}
              </h2>
            )}
          </div>
          {description && (
            <p style={{ color: theme.textSecondary }} className="max-w-2xl text-sm">
              {description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {offerCode && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={`Copy offer code ${offerCode}`}
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 font-mono-code text-xs font-medium tabular-nums transition-opacity hover:opacity-85"
            >
              <span>Code: {offerCode}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5" style={{ color: accentColor }} strokeWidth={1.5} />
              ) : (
                <Copy className="h-3.5 w-3.5" style={{ color: theme.textMuted }} strokeWidth={1.5} />
              )}
            </button>
          )}

          {ctaLabel && (
            <Link
              href={`/${tenantSlug}/menu`}
              style={{
                borderColor: theme.border,
                backgroundColor: theme.cardBg,
                color: theme.textPrimary,
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border px-4 text-xs font-medium transition-opacity hover:opacity-85"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
