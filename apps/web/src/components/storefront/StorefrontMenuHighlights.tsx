import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PublicMenuResponseDto, MenuItemDto } from '@restaurant-saas/contracts';
import type { StorefrontThemePalette } from './theme';
import { sanitizeImageUrl } from './theme';

interface StorefrontMenuHighlightsProps {
  menu: PublicMenuResponseDto;
  tenantSlug: string;
  theme: StorefrontThemePalette;
  accentColor: string;
}

function formatPriceMinor(priceMinor: number, currency = 'INR'): string {
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  return `${symbol}${(priceMinor / 100).toFixed(0)}`;
}

export function StorefrontMenuHighlights({
  menu,
  tenantSlug,
  theme,
  accentColor,
}: StorefrontMenuHighlightsProps) {
  const allItems: Array<MenuItemDto & { categoryName: string }> = [];
  for (const cat of menu.categories || []) {
    for (const item of cat.items || []) {
      if (item.isAvailable !== false) {
        allItems.push({ ...item, categoryName: cat.name });
      }
    }
  }

  if (allItems.length === 0) {
    return null;
  }

  const featured = allItems.slice(0, 4);

  return (
    <section
      aria-label="From the kitchen"
      style={{ borderColor: theme.border }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2
              style={{ color: theme.textPrimary }}
              className="text-xl font-medium tracking-tight sm:text-2xl"
            >
              From the kitchen
            </h2>
            <p style={{ color: theme.textSecondary }} className="mt-1 text-sm">
              A selection from today&apos;s menu
            </p>
          </div>

          <Link
            href={`/${tenantSlug}/menu`}
            style={{ color: accentColor }}
            className="inline-flex items-center gap-1.5 text-sm font-medium transition-opacity hover:opacity-80"
          >
            <span>Explore full menu</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((item) => {
            const imgUrl = sanitizeImageUrl(item.imageUrl);
            return (
              <Link
                key={item.id}
                href={`/${tenantSlug}/menu`}
                style={{
                  backgroundColor: theme.cardBg,
                  borderColor: theme.border,
                }}
                className="group flex flex-col overflow-hidden rounded-xl border transition-opacity hover:opacity-90"
              >
                {imgUrl && (
                  <div
                    style={{ backgroundColor: theme.raisedBg }}
                    className="aspect-[4/3] w-full overflow-hidden"
                  >
                    <img
                      src={imgUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        style={{ color: theme.textPrimary }}
                        className="text-sm font-medium leading-snug"
                      >
                        {item.name}
                      </h3>
                      <span
                        style={{ color: theme.textPrimary }}
                        className="shrink-0 font-mono-code text-sm font-medium tabular-nums"
                      >
                        {formatPriceMinor(item.basePriceMinor, menu.currency || item.currency)}
                      </span>
                    </div>
                    {item.description && (
                      <p
                        style={{ color: theme.textSecondary }}
                        className="mt-1.5 line-clamp-2 text-xs leading-relaxed"
                      >
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div
                    style={{ color: theme.textMuted }}
                    className="mt-3 text-xs"
                  >
                    {item.categoryName}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
