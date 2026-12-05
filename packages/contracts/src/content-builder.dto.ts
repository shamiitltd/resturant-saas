export type ThemePresetCode =
  | 'WARM_LINEN'
  | 'MIDNIGHT_BISTRO'
  | 'FRESH_MARKET'
  | 'COASTAL_CLAY'
  | 'ESPRESSO_ROAST'
  | 'SAGE_TERRACE'
  | 'SLATE_HARBOR'
  | 'TERRACOTTA_SUN';

export type ContentBlockType =
  | 'HERO_BANNER'
  | 'PROMO_BANNER'
  | 'OFFER_SPOTLIGHT'
  | 'INFO_STRIP'
  | 'STORY_SECTION'
  | 'LINK_LIST';

export interface HeroBannerProps {
  headline: string;
  subheadline: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
}

export interface PromoBannerProps {
  badge?: string;
  title: string;
  description: string;
  offerCode?: string;
  ctaLabel?: string;
}

export interface OfferSpotlightProps {
  heading: string;
  highlightText: string;
  validUntilText?: string;
  showActiveOffers?: boolean;
}

export interface InfoStripProps {
  hoursText?: string;
  addressText?: string;
  phoneText?: string;
  serviceNote?: string;
}

export interface StorySectionProps {
  title: string;
  body: string;
  imageUrl?: string;
}

export interface LinkListProps {
  heading: string;
  links: Array<{ label: string; url: string }>;
}

export type ContentBlockProps =
  | HeroBannerProps
  | PromoBannerProps
  | OfferSpotlightProps
  | InfoStripProps
  | StorySectionProps
  | LinkListProps
  | Record<string, unknown>;

export interface ContentBlockDto {
  id: string;
  blockType: ContentBlockType;
  schemaVersion: number;
  sortOrder: number;
  isVisible: boolean;
  props: ContentBlockProps;
}

export interface SitePageDraftDto {
  id: string;
  siteId: string;
  tenantId: string;
  slug: string;
  title: string;
  themePreset: ThemePresetCode;
  accentColor: string;
  tagline?: string | null;
  blocks: ContentBlockDto[];
  publishedVersionId?: string | null;
  publishedVersionNumber?: number | null;
  updatedAt: string;
}

export interface ContentVersionDto {
  id: string;
  pageId: string;
  versionNumber: number;
  themePreset: ThemePresetCode;
  accentColor: string;
  blocksSnapshot: ContentBlockDto[];
  changeSummary?: string | null;
  publishedBy?: string | null;
  publishedAt: string;
  isCurrentPublished: boolean;
}

export interface SaveSitePageDraftRequestDto {
  title?: string;
  themePreset: ThemePresetCode;
  accentColor: string;
  tagline?: string;
  blocks: ContentBlockDto[];
}

export interface PublishSitePageRequestDto {
  changeSummary?: string;
}

export interface RollbackSitePageRequestDto {
  versionId: string;
  changeSummary?: string;
}

export interface PublicSiteOfferDto {
  id: string;
  title: string;
  code?: string | null;
  description?: string | null;
  discountType: string;
  discountValue: number;
}

export interface PublicSiteResponseDto {
  tenantSlug: string;
  tenantName: string;
  themePreset: ThemePresetCode;
  accentColor: string;
  tagline?: string | null;
  blocks: ContentBlockDto[];
  activeOffers: PublicSiteOfferDto[];
  publishedVersionNumber?: number | null;
}
