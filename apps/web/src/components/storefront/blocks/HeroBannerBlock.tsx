'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { HeroBannerProps } from '@restaurant-saas/contracts';
import {
  type StorefrontThemePalette,
  getContrastTextColor,
  isExternalHref,
  sanitizeHref,
  sanitizeImageUrl,
} from '../theme';

interface HeroBannerBlockProps {
  props: Partial<HeroBannerProps>;
  tenantSlug: string;
  tenantName: string;
  tagline?: string | null;
  theme: StorefrontThemePalette;
  accentColor: string;
  isFirstBlock?: boolean;
}

export function HeroBannerBlock({
  props,
  tenantSlug,
  tenantName,
  tagline,
  theme,
  accentColor,
  isFirstBlock = false,
}: HeroBannerBlockProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const headline = typeof props.headline === 'string' && props.headline.trim()
    ? props.headline.trim()
    : tenantName;
  const subheadline = typeof props.subheadline === 'string' ? props.subheadline.trim() : '';
  const ctaLabel = typeof props.ctaLabel === 'string' && props.ctaLabel.trim()
    ? props.ctaLabel.trim()
    : 'Explore menu';

  const rawHref = typeof props.ctaHref === 'string' ? props.ctaHref.trim() : '';
  const resolvedHref =
    !rawHref || rawHref === '#menu-catalog'
      ? `/${tenantSlug}/menu`
      : sanitizeHref(rawHref, `/${tenantSlug}/menu`);

  const imageUrl = !imgFailed ? sanitizeImageUrl(props.imageUrl) : null;
  const ctaTextColor = getContrastTextColor(accentColor);
  const menuHref = `/${tenantSlug}/menu`;
  const showSecondaryMenuLink = resolvedHref !== menuHref;

  const HeadingTag = isFirstBlock ? 'h1' : 'h2';

  if (imageUrl) {
    return (
      <section
        aria-label={headline}
        style={{ borderColor: theme.border }}
        className="border-b"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-6">
            {tagline && (
              <p
                style={{ color: theme.textMuted }}
                className="mb-3 text-sm font-medium"
              >
                {tagline}
              </p>
            )}
            <HeadingTag
              style={{ color: theme.textPrimary }}
              className="text-3xl font-medium tracking-tight sm:text-4xl lg:text-5xl lg:leading-[1.1]"
            >
              {headline}
            </HeadingTag>
            {subheadline && (
              <p
                style={{ color: theme.textSecondary }}
                className="mt-4 max-w-xl text-base leading-relaxed sm:text-lg"
              >
                {subheadline}
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {isExternalHref(resolvedHref) ? (
                <a
                  href={resolvedHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: accentColor, color: ctaTextColor }}
                  className="inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </a>
              ) : (
                <Link
                  href={resolvedHref}
                  style={{ backgroundColor: accentColor, color: ctaTextColor }}
                  className="inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
              )}

              {showSecondaryMenuLink && (
                <Link
                  href={menuHref}
                  style={{
                    borderColor: theme.border,
                    color: theme.textPrimary,
                    backgroundColor: theme.cardBg,
                  }}
                  className="inline-flex h-11 items-center rounded-lg border px-5 text-sm font-medium transition-colors hover:opacity-85"
                >
                  View full menu
                </Link>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div
              style={{
                backgroundColor: theme.raisedBg,
                borderColor: theme.border,
              }}
              className="overflow-hidden rounded-2xl border"
            >
              <img
                src={imageUrl}
                alt={headline}
                onError={() => setImgFailed(true)}
                className="aspect-[4/3] w-full object-cover"
                loading={isFirstBlock ? 'eager' : 'lazy'}
              />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={headline}
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
      }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="max-w-3xl">
          {tagline && (
            <p
              style={{ color: theme.textMuted }}
              className="mb-3 text-sm font-medium"
            >
              {tagline}
            </p>
          )}
          <HeadingTag
            style={{ color: theme.textPrimary }}
            className="text-3xl font-medium tracking-tight sm:text-5xl lg:leading-[1.08]"
          >
            {headline}
          </HeadingTag>
          {subheadline && (
            <p
              style={{ color: theme.textSecondary }}
              className="mt-4 max-w-2xl text-base leading-relaxed sm:text-lg"
            >
              {subheadline}
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            {isExternalHref(resolvedHref) ? (
              <a
                href={resolvedHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor, color: ctaTextColor }}
                className="inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-opacity hover:opacity-90"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </a>
            ) : (
              <Link
                href={resolvedHref}
                style={{ backgroundColor: accentColor, color: ctaTextColor }}
                className="inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-opacity hover:opacity-90"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
            )}

            {showSecondaryMenuLink && (
              <Link
                href={menuHref}
                style={{
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
                className="inline-flex h-11 items-center rounded-lg border px-5 text-sm font-medium transition-opacity hover:opacity-80"
              >
                View full menu
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
