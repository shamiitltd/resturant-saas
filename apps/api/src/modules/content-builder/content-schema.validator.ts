import { BadRequestException } from '@nestjs/common';
import type {
  ContentBlockDto,
  ContentBlockType,
  ThemePresetCode,
} from '@restaurant-saas/contracts';

export const ALLOWED_THEME_PRESETS: ThemePresetCode[] = [
  'WARM_LINEN',
  'MIDNIGHT_BISTRO',
  'FRESH_MARKET',
  'COASTAL_CLAY',
  'ESPRESSO_ROAST',
  'SAGE_TERRACE',
  'SLATE_HARBOR',
  'TERRACOTTA_SUN',
];

export const ALLOWED_BLOCK_TYPES: ContentBlockType[] = [
  'HERO_BANNER',
  'PROMO_BANNER',
  'OFFER_SPOTLIGHT',
  'INFO_STRIP',
  'STORY_SECTION',
  'LINK_LIST',
];

const UNSAFE_HTML_OR_SCRIPT_PATTERN =
  /<\s*\/?\s*[a-zA-Z][^>]*>|javascript:|vbscript:|data:text\/html|on\w+\s*=/i;

const SAFE_HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function assertSafeText(value: unknown, fieldName: string, maxLength = 500): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(`${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new BadRequestException(`${fieldName} exceeds maximum length of ${maxLength}`);
  }
  if (UNSAFE_HTML_OR_SCRIPT_PATTERN.test(trimmed)) {
    throw new BadRequestException(
      `${fieldName} contains disallowed HTML or script content (BR-13)`
    );
  }
  return trimmed;
}

export function assertSafeOptionalText(
  value: unknown,
  fieldName: string,
  maxLength = 500
): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return assertSafeText(value, fieldName, maxLength);
}

export function assertSafeUrl(value: unknown, fieldName: string): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const url = assertSafeText(value, fieldName, 1000);
  if (
    url.startsWith('/') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    /^#[a-zA-Z0-9_-]+$/.test(url)
  ) {
    return url;
  }
  throw new BadRequestException(
    `${fieldName} must be a relative path, #anchor, or an http/https URL`
  );
}

export function validateThemeConfig(themePreset: string, accentColor: string) {
  if (!ALLOWED_THEME_PRESETS.includes(themePreset as ThemePresetCode)) {
    throw new BadRequestException(`Unsupported theme preset: ${themePreset}`);
  }
  if (!SAFE_HEX_COLOR_PATTERN.test(accentColor)) {
    throw new BadRequestException('accentColor must be a 6-digit hex color (e.g. #C84B1F)');
  }
}

export function validateAndNormalizeBlocks(blocks: ContentBlockDto[]): ContentBlockDto[] {
  if (!Array.isArray(blocks)) {
    throw new BadRequestException('blocks must be an array');
  }
  if (blocks.length > 25) {
    throw new BadRequestException('A page may contain at most 25 content blocks');
  }

  return blocks.map((block, index) => {
    if (!block || typeof block !== 'object') {
      throw new BadRequestException(`Block at index ${index} is invalid`);
    }
    if (!ALLOWED_BLOCK_TYPES.includes(block.blockType)) {
      throw new BadRequestException(`Unsupported block type: ${block.blockType}`);
    }

    const id = assertSafeText(block.id || `blk_${index + 1}`, `blocks[${index}].id`, 64);
    const props = (block.props || {}) as Record<string, unknown>;
    let cleanProps: Record<string, unknown> = {};

    switch (block.blockType) {
      case 'HERO_BANNER':
        cleanProps = {
          headline: assertSafeText(props.headline ?? '', `blocks[${index}].headline`, 160),
          subheadline: assertSafeOptionalText(
            props.subheadline,
            `blocks[${index}].subheadline`,
            280
          ) ?? '',
          ctaLabel: assertSafeOptionalText(props.ctaLabel, `blocks[${index}].ctaLabel`, 60),
          ctaHref: assertSafeUrl(props.ctaHref, `blocks[${index}].ctaHref`),
          imageUrl: assertSafeUrl(props.imageUrl, `blocks[${index}].imageUrl`),
        };
        break;

      case 'PROMO_BANNER':
        cleanProps = {
          badge: assertSafeOptionalText(props.badge, `blocks[${index}].badge`, 40),
          title: assertSafeText(props.title ?? '', `blocks[${index}].title`, 120),
          description: assertSafeOptionalText(
            props.description,
            `blocks[${index}].description`,
            280
          ) ?? '',
          offerCode: assertSafeOptionalText(props.offerCode, `blocks[${index}].offerCode`, 40),
          ctaLabel: assertSafeOptionalText(props.ctaLabel, `blocks[${index}].ctaLabel`, 60),
        };
        break;

      case 'OFFER_SPOTLIGHT':
        cleanProps = {
          heading: assertSafeText(props.heading ?? '', `blocks[${index}].heading`, 120),
          highlightText: assertSafeOptionalText(
            props.highlightText,
            `blocks[${index}].highlightText`,
            240
          ) ?? '',
          validUntilText: assertSafeOptionalText(
            props.validUntilText,
            `blocks[${index}].validUntilText`,
            80
          ),
          showActiveOffers: Boolean(props.showActiveOffers ?? true),
        };
        break;

      case 'INFO_STRIP':
        cleanProps = {
          hoursText: assertSafeOptionalText(props.hoursText, `blocks[${index}].hoursText`, 120),
          addressText: assertSafeOptionalText(props.addressText, `blocks[${index}].addressText`, 200),
          phoneText: assertSafeOptionalText(props.phoneText, `blocks[${index}].phoneText`, 40),
          serviceNote: assertSafeOptionalText(props.serviceNote, `blocks[${index}].serviceNote`, 160),
        };
        break;

      case 'STORY_SECTION':
        cleanProps = {
          title: assertSafeText(props.title ?? '', `blocks[${index}].title`, 140),
          body: assertSafeText(props.body ?? '', `blocks[${index}].body`, 1000),
          imageUrl: assertSafeUrl(props.imageUrl, `blocks[${index}].imageUrl`),
        };
        break;

      case 'LINK_LIST': {
        const rawLinks = Array.isArray(props.links) ? props.links : [];
        if (rawLinks.length > 10) {
          throw new BadRequestException(`blocks[${index}].links may contain at most 10 links`);
        }
        cleanProps = {
          heading: assertSafeText(props.heading ?? '', `blocks[${index}].heading`, 100),
          links: rawLinks.map((lnk: any, lIdx: number) => ({
            label: assertSafeText(lnk?.label ?? '', `blocks[${index}].links[${lIdx}].label`, 60),
            url: assertSafeUrl(lnk?.url ?? '', `blocks[${index}].links[${lIdx}].url`) || '/',
          })),
        };
        break;
      }
    }

    return {
      id,
      blockType: block.blockType,
      schemaVersion: 1,
      sortOrder: index,
      isVisible: block.isVisible !== false,
      props: cleanProps,
    };
  });
}
