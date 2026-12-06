import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getContrastTextColor,
  hexToSoftTint,
  isExternalHref,
  normalizeAccentColor,
  resolveStorefrontTheme,
  sanitizeHref,
  sanitizeImageUrl,
  STOREFRONT_THEME_PRESETS,
} from './theme.ts';

describe('Storefront Theme & Sanitization Helpers', () => {
  it('resolves all 8 supported theme presets and falls back safely to WARM_LINEN', () => {
    const presets = Object.keys(STOREFRONT_THEME_PRESETS);
    assert.equal(presets.length, 8);
    for (const preset of presets) {
      const resolved = resolveStorefrontTheme(preset);
      assert.equal(resolved.name, STOREFRONT_THEME_PRESETS[preset].name);
    }
    assert.equal(resolveStorefrontTheme('UNKNOWN_PRESET').name, 'Warm Linen');
    assert.equal(resolveStorefrontTheme(null).name, 'Warm Linen');
  });

  it('validates 6-digit hex accent colors and rejects unsafe values', () => {
    assert.equal(normalizeAccentColor('#1D4ED8'), '#1D4ED8');
    assert.equal(normalizeAccentColor('  #c84b1f  '), '#c84b1f');
    assert.equal(normalizeAccentColor('javascript:alert(1)'), '#C84B1F');
    assert.equal(normalizeAccentColor('#fff'), '#C84B1F');
    assert.equal(normalizeAccentColor(undefined), '#C84B1F');
  });

  it('computes high-contrast button text color for light and dark accents', () => {
    assert.equal(getContrastTextColor('#C84B1F'), '#FFFFFF');
    assert.equal(getContrastTextColor('#161513'), '#FFFFFF');
    assert.equal(getContrastTextColor('#F7F6F2'), '#161513');
    assert.equal(getContrastTextColor('#FDE047'), '#161513');
  });

  it('sanitizes hrefs to allow relative, anchor, and http(s) URLs while blocking XSS schemes', () => {
    assert.equal(sanitizeHref('/spice-garden/menu'), '/spice-garden/menu');
    assert.equal(sanitizeHref('#offers'), '#offers');
    assert.equal(sanitizeHref('https://example.com/reserve'), 'https://example.com/reserve');
    assert.equal(sanitizeHref('javascript:alert(1)', '/fallback'), '/fallback');
    assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>', '/fallback'), '/fallback');
    assert.equal(sanitizeHref('vbscript:msgbox(1)', '/fallback'), '/fallback');
    assert.equal(isExternalHref('https://example.com'), true);
    assert.equal(isExternalHref('/menu'), false);
  });

  it('sanitizes image URLs and rejects unsafe schemes', () => {
    assert.equal(sanitizeImageUrl('https://cdn.example.com/hero.jpg'), 'https://cdn.example.com/hero.jpg');
    assert.equal(sanitizeImageUrl('/images/hero.jpg'), '/images/hero.jpg');
    assert.equal(sanitizeImageUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeImageUrl('data:text/html,xss'), null);
    assert.equal(sanitizeImageUrl(''), null);
  });

  it('computes rgba soft tints from hex accent colors', () => {
    assert.equal(hexToSoftTint('#C84B1F', 0.1), 'rgba(200, 75, 31, 0.1)');
    assert.equal(hexToSoftTint('#1D4ED8', 0.15), 'rgba(29, 78, 216, 0.15)');
  });
});
