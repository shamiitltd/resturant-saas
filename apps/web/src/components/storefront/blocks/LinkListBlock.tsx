import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, ArrowRight } from 'lucide-react';
import type { LinkListProps } from '@restaurant-saas/contracts';
import { type StorefrontThemePalette, isExternalHref, sanitizeHref } from '../theme';

interface LinkListBlockProps {
  props: Partial<LinkListProps>;
  theme: StorefrontThemePalette;
}

export function LinkListBlock({ props, theme }: LinkListBlockProps) {
  const heading =
    typeof props.heading === 'string' && props.heading.trim()
      ? props.heading.trim()
      : 'Quick links';
  const rawLinks = Array.isArray(props.links) ? props.links : [];
  const validLinks = rawLinks
    .filter((lnk) => lnk && typeof lnk.label === 'string' && lnk.label.trim().length > 0)
    .map((lnk) => ({
      label: lnk.label.trim(),
      url: sanitizeHref(lnk.url, '#'),
    }));

  if (validLinks.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={heading}
      style={{ borderColor: theme.border }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2
            style={{ color: theme.textPrimary }}
            className="text-base font-medium sm:text-lg"
          >
            {heading}
          </h2>

          <div className="flex flex-wrap gap-2.5">
            {validLinks.map((lnk, idx) => {
              const external = isExternalHref(lnk.url);
              const sharedStyle = {
                backgroundColor: theme.cardBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              };
              const sharedClass =
                'inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-opacity hover:opacity-80';

              if (external) {
                return (
                  <a
                    key={`${lnk.label}-${idx}`}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={sharedStyle}
                    className={sharedClass}
                  >
                    <span>{lnk.label}</span>
                    <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
                  </a>
                );
              }

              return (
                <Link
                  key={`${lnk.label}-${idx}`}
                  href={lnk.url}
                  style={sharedStyle}
                  className={sharedClass}
                >
                  <span>{lnk.label}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
