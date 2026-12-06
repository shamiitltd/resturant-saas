import type { ThemePresetCode } from '@restaurant-saas/contracts';

export interface StorefrontThemePalette {
  name: string;
  description: string;
  pageBg: string;
  cardBg: string;
  raisedBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  isDark: boolean;
}

export const STOREFRONT_THEME_PRESETS: Record<ThemePresetCode, StorefrontThemePalette> = {
  WARM_LINEN: {
    name: 'Warm Linen',
    description: 'Light paper surface with warm charcoal ink',
    pageBg: '#F7F6F2',
    cardBg: '#FFFFFF',
    raisedBg: '#EFECE6',
    border: '#E5E1D8',
    textPrimary: '#161513',
    textSecondary: '#524F49',
    textMuted: '#7A756D',
    isDark: false,
  },
  MIDNIGHT_BISTRO: {
    name: 'Midnight Bistro',
    description: 'Deep espresso dark theme for evening dining',
    pageBg: '#12110F',
    cardBg: '#1C1A18',
    raisedBg: '#262421',
    border: '#2E2B27',
    textPrimary: '#EFE9DE',
    textSecondary: '#B8B0A4',
    textMuted: '#8A847A',
    isDark: true,
  },
  FRESH_MARKET: {
    name: 'Fresh Market',
    description: 'Crisp botanical white with natural stone borders',
    pageBg: '#F6F8F6',
    cardBg: '#FFFFFF',
    raisedBg: '#ECF1EC',
    border: '#DCE3DC',
    textPrimary: '#141B15',
    textSecondary: '#445045',
    textMuted: '#6D7A6E',
    isDark: false,
  },
  COASTAL_CLAY: {
    name: 'Coastal Clay',
    description: 'Soft sand canvas with muted slate ink',
    pageBg: '#F5F3EE',
    cardBg: '#FDFBF7',
    raisedBg: '#EAE5DC',
    border: '#DFD8CC',
    textPrimary: '#1F1B16',
    textSecondary: '#5E554A',
    textMuted: '#7B7266',
    isDark: false,
  },
  ESPRESSO_ROAST: {
    name: 'Espresso Roast',
    description: 'Roasted coffee-brown dark surface with cream ink',
    pageBg: '#14100E',
    cardBg: '#1D1714',
    raisedBg: '#29211D',
    border: '#352B26',
    textPrimary: '#F2EAE1',
    textSecondary: '#C2B6AA',
    textMuted: '#8F8276',
    isDark: true,
  },
  SAGE_TERRACE: {
    name: 'Sage Terrace',
    description: 'Botanical pale sage with deep pine ink',
    pageBg: '#F2F5F2',
    cardBg: '#FAFCFA',
    raisedBg: '#E4ECE5',
    border: '#D2DDD4',
    textPrimary: '#162118',
    textSecondary: '#415244',
    textMuted: '#6A7C6D',
    isDark: false,
  },
  SLATE_HARBOR: {
    name: 'Slate Harbor',
    description: 'Cool coastal stone with crisp navy ink',
    pageBg: '#F4F6F8',
    cardBg: '#FFFFFF',
    raisedBg: '#E8EDF2',
    border: '#D5DDE5',
    textPrimary: '#111827',
    textSecondary: '#4B5563',
    textMuted: '#6B7280',
    isDark: false,
  },
  TERRACOTTA_SUN: {
    name: 'Terracotta Sun',
    description: 'Sunlit plaster canvas with warm umber ink',
    pageBg: '#FAF3ED',
    cardBg: '#FFFDFB',
    raisedBg: '#F2E5DA',
    border: '#E5D2C3',
    textPrimary: '#231710',
    textSecondary: '#614B3E',
    textMuted: '#856B5C',
    isDark: false,
  },
};

export function resolveStorefrontTheme(
  preset?: ThemePresetCode | string | null
): StorefrontThemePalette {
  if (preset && preset in STOREFRONT_THEME_PRESETS) {
    return STOREFRONT_THEME_PRESETS[preset as ThemePresetCode];
  }
  return STOREFRONT_THEME_PRESETS.WARM_LINEN;
}

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6})$/;

export function normalizeAccentColor(hex?: string | null): string {
  if (typeof hex === 'string' && HEX_COLOR_RE.test(hex.trim())) {
    return hex.trim();
  }
  return '#C84B1F';
}

/**
 * Computes accessible foreground text color (#FFFFFF or #161513) for a hex background
 * using WCAG relative luminance so accent buttons always meet readable contrast.
 */
export function getContrastTextColor(hexColor: string): string {
  const safeHex = normalizeAccentColor(hexColor).slice(1);
  const r = parseInt(safeHex.slice(0, 2), 16) / 255;
  const g = parseInt(safeHex.slice(2, 4), 16) / 255;
  const b = parseInt(safeHex.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? '#161513' : '#FFFFFF';
}

/**
 * Validates href values on the client/server render boundary:
 * allows relative paths (/...), #anchors, and http(s):// URLs only.
 */
export function sanitizeHref(rawUrl: unknown, fallback = '#'): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^#[a-zA-Z0-9_-]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

export function isExternalHref(href: string): boolean {
  return href.startsWith('http://') || href.startsWith('https://');
}

export function sanitizeImageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return null;
}

export function hexToSoftTint(hexColor: string, alpha = 0.1): string {
  const safeHex = normalizeAccentColor(hexColor).slice(1);
  const r = parseInt(safeHex.slice(0, 2), 16);
  const g = parseInt(safeHex.slice(2, 4), 16);
  const b = parseInt(safeHex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getCachedTenantTheme(tenantSlug: string): {
  themePreset: ThemePresetCode;
  accentColor: string;
} | null {
  if (typeof window === 'undefined' || !tenantSlug) return null;
  try {
    const raw = localStorage.getItem(`tenant_theme_${tenantSlug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.accentColor === 'string') {
      return {
        themePreset: (parsed.themePreset as ThemePresetCode) || 'WARM_LINEN',
        accentColor: normalizeAccentColor(parsed.accentColor),
      };
    }
  } catch {}
  return null;
}

export function cacheTenantTheme(
  tenantSlug: string,
  themePreset: ThemePresetCode,
  accentColor: string
) {
  if (typeof window === 'undefined' || !tenantSlug) return;
  try {
    localStorage.setItem(
      `tenant_theme_${tenantSlug}`,
      JSON.stringify({ themePreset, accentColor: normalizeAccentColor(accentColor) })
    );
  } catch {}
}
