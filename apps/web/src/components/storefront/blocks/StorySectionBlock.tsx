'use client';

import React, { useState } from 'react';
import type { StorySectionProps } from '@restaurant-saas/contracts';
import { type StorefrontThemePalette, sanitizeImageUrl } from '../theme';

interface StorySectionBlockProps {
  props: Partial<StorySectionProps>;
  theme: StorefrontThemePalette;
}

export function StorySectionBlock({ props, theme }: StorySectionBlockProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const title = typeof props.title === 'string' ? props.title.trim() : '';
  const body = typeof props.body === 'string' ? props.body.trim() : '';
  const imageUrl = !imgFailed ? sanitizeImageUrl(props.imageUrl) : null;

  if (!title && !body) {
    return null;
  }

  return (
    <section
      id="story"
      aria-label={title || 'Our story'}
      style={{ borderColor: theme.border }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {imageUrl ? (
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <div
                style={{
                  backgroundColor: theme.raisedBg,
                  borderColor: theme.border,
                }}
                className="overflow-hidden rounded-2xl border"
              >
                <img
                  src={imageUrl}
                  alt={title || 'Restaurant story'}
                  onError={() => setImgFailed(true)}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              {title && (
                <h2
                  style={{ color: theme.textPrimary }}
                  className="text-2xl font-medium tracking-tight sm:text-3xl"
                >
                  {title}
                </h2>
              )}
              {body && (
                <p
                  style={{ color: theme.textSecondary }}
                  className="mt-4 max-w-prose whitespace-pre-line text-base leading-relaxed"
                >
                  {body}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              {title && (
                <h2
                  style={{ color: theme.textPrimary }}
                  className="text-2xl font-medium tracking-tight sm:text-3xl"
                >
                  {title}
                </h2>
              )}
            </div>
            <div className="lg:col-span-8">
              {body && (
                <p
                  style={{ color: theme.textSecondary }}
                  className="max-w-prose whitespace-pre-line text-base leading-relaxed"
                >
                  {body}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
