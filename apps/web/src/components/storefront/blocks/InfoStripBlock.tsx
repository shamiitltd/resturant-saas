import React from 'react';
import { Clock, MapPin, Phone, Info } from 'lucide-react';
import type { InfoStripProps } from '@restaurant-saas/contracts';
import type { StorefrontThemePalette } from '../theme';

interface InfoStripBlockProps {
  props: Partial<InfoStripProps>;
  theme: StorefrontThemePalette;
  accentColor: string;
}

export function InfoStripBlock({ props, theme, accentColor }: InfoStripBlockProps) {
  const hoursText = typeof props.hoursText === 'string' ? props.hoursText.trim() : '';
  const addressText = typeof props.addressText === 'string' ? props.addressText.trim() : '';
  const phoneText = typeof props.phoneText === 'string' ? props.phoneText.trim() : '';
  const serviceNote = typeof props.serviceNote === 'string' ? props.serviceNote.trim() : '';

  const items = [
    hoursText
      ? { key: 'hours', label: 'Hours', value: hoursText, icon: Clock, mono: true }
      : null,
    addressText
      ? { key: 'address', label: 'Location', value: addressText, icon: MapPin, mono: false }
      : null,
    phoneText
      ? { key: 'phone', label: 'Phone', value: phoneText, icon: Phone, mono: true }
      : null,
    serviceNote
      ? { key: 'service', label: 'Service', value: serviceNote, icon: Info, mono: false }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number; style?: React.CSSProperties }>;
    mono: boolean;
  }>;

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      id="visit"
      aria-label="Restaurant hours and location"
      style={{
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
      }}
      className="border-b"
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.key} className="flex items-start gap-3">
                <Icon
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: accentColor }}
                  strokeWidth={1.5}
                />
                <div className="min-w-0">
                  <div
                    style={{ color: theme.textMuted }}
                    className="text-xs font-medium"
                  >
                    {item.label}
                  </div>
                  <div
                    style={{ color: theme.textPrimary }}
                    className={`mt-0.5 text-sm ${item.mono ? 'font-mono-code tabular-nums' : ''}`}
                  >
                    {item.value}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
