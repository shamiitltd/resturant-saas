import React from 'react';
import Link from 'next/link';
import { Clock, MapPin, Phone } from 'lucide-react';
import type { ContentBlockDto, InfoStripProps } from '@restaurant-saas/contracts';
import type { StorefrontThemePalette } from './theme';

interface StorefrontFooterProps {
  tenantSlug: string;
  tenantName: string;
  tagline?: string | null;
  blocks: ContentBlockDto[];
  theme: StorefrontThemePalette;
}

export function StorefrontFooter({
  tenantSlug,
  tenantName,
  tagline,
  blocks,
  theme,
}: StorefrontFooterProps) {
  const infoBlock = blocks.find(
    (b) => b.blockType === 'INFO_STRIP' && b.isVisible !== false
  );
  const infoProps = (infoBlock?.props || {}) as Partial<InfoStripProps>;

  const hoursText = typeof infoProps.hoursText === 'string' ? infoProps.hoursText.trim() : '';
  const addressText = typeof infoProps.addressText === 'string' ? infoProps.addressText.trim() : '';
  const phoneText = typeof infoProps.phoneText === 'string' ? infoProps.phoneText.trim() : '';

  const hasContactDetails = Boolean(hoursText || addressText || phoneText);

  return (
    <footer
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
      }}
      className="border-t"
    >
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <h2
              style={{ color: theme.textPrimary }}
              className="text-base font-medium"
            >
              {tenantName}
            </h2>
            {tagline && (
              <p
                style={{ color: theme.textSecondary }}
                className="mt-1.5 max-w-sm text-sm leading-relaxed"
              >
                {tagline}
              </p>
            )}
          </div>

          {hasContactDetails && (
            <div className="space-y-2 md:col-span-4">
              <h3
                style={{ color: theme.textPrimary }}
                className="text-sm font-medium"
              >
                Visit
              </h3>
              <ul className="space-y-2 text-sm" style={{ color: theme.textSecondary }}>
                {hoursText && (
                  <li className="flex items-start gap-2 font-mono-code text-xs tabular-nums">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span>{hoursText}</span>
                  </li>
                )}
                {addressText && (
                  <li className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span>{addressText}</span>
                  </li>
                )}
                {phoneText && (
                  <li className="flex items-start gap-2 font-mono-code text-xs tabular-nums">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span>{phoneText}</span>
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className={hasContactDetails ? 'md:col-span-3' : 'md:col-span-7'}>
            <h3
              style={{ color: theme.textPrimary }}
              className="text-sm font-medium"
            >
              Ordering
            </h3>
            <ul className="mt-2 space-y-2 text-sm" style={{ color: theme.textSecondary }}>
              <li>
                <Link href={`/${tenantSlug}`} className="transition-opacity hover:opacity-75">
                  Home
                </Link>
              </li>
              <li>
                <Link href={`/${tenantSlug}/menu`} className="transition-opacity hover:opacity-75">
                  Digital menu
                </Link>
              </li>
              <li>
                <Link href={`/${tenantSlug}/cart`} className="transition-opacity hover:opacity-75">
                  Your cart
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div
          style={{
            borderColor: theme.border,
            color: theme.textMuted,
          }}
          className="mt-8 flex flex-col justify-between gap-2 border-t pt-6 text-xs sm:flex-row sm:items-center"
        >
          <span>{tenantName}</span>
          <span>Contactless dine-in ordering</span>
        </div>
      </div>
    </footer>
  );
}
