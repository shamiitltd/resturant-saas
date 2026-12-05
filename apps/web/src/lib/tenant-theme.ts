'use client';

import type React from 'react';
import { publicFetch } from '@/lib/api';
import { THEME_PRESET_STYLES } from '@/components/ContentBlockRenderer';
import type { ThemePresetCode } from '@restaurant-saas/contracts';

export function isDarkThemePreset(themePreset: ThemePresetCode): boolean {
  return themePreset === 'MIDNIGHT_BISTRO' || themePreset === 'ESPRESSO_ROAST';
}

export function getTenantThemeStyleVars(
  themePreset: ThemePresetCode = 'WARM_LINEN',
  accentColor = '#C84B1F'
): React.CSSProperties {
  const theme = THEME_PRESET_STYLES[themePreset] || THEME_PRESET_STYLES.WARM_LINEN;
  const accent = accentColor || '#C84B1F';

  return {
    '--brand-bg': theme.pageBg,
    '--brand-card': theme.cardBg,
    '--brand-raised': theme.raisedBg,
    '--brand-border': theme.border,
    '--brand-text': theme.textPrimary,
    '--brand-text-secondary': theme.textSecondary,
    '--brand-text-muted': theme.textMuted,
    '--brand-accent': accent,
    '--bg-canvas': theme.pageBg,
    '--bg-surface': theme.cardBg,
    '--bg-subtle': theme.raisedBg,
    '--ink-primary': theme.textPrimary,
    '--ink-secondary': theme.textSecondary,
    '--ink-muted': theme.textMuted,
    '--border-subtle': theme.border,
    '--brand-primary': accent,
    '--brand-primary-hover': accent,
    backgroundColor: theme.pageBg,
    color: theme.textPrimary,
  } as React.CSSProperties;
}

export async function fetchTenantThemeById(tenantId: string): Promise<{
  themePreset: ThemePresetCode;
  accentColor: string;
} | null> {
  try {
    const res = await publicFetch<{
      themePreset: ThemePresetCode;
      accentColor: string;
    }>(`/v1/public/site/by-tenant/${tenantId}`);
    return res || null;
  } catch {
    return null;
  }
}

export function emitTenantThemeUpdated(
  tenantId: string,
  themePreset: ThemePresetCode,
  accentColor: string
) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('tenant-theme-updated', {
        detail: { tenantId, themePreset, accentColor },
      })
    );
  }
}
