'use client';

import React from 'react';
import type { ContentBlockDto, PublicSiteOfferDto } from '@restaurant-saas/contracts';
import type { StorefrontThemePalette } from './theme';
import { HeroBannerBlock } from './blocks/HeroBannerBlock';
import { PromoBannerBlock } from './blocks/PromoBannerBlock';
import { OfferSpotlightBlock } from './blocks/OfferSpotlightBlock';
import { InfoStripBlock } from './blocks/InfoStripBlock';
import { StorySectionBlock } from './blocks/StorySectionBlock';
import { LinkListBlock } from './blocks/LinkListBlock';

interface BlockErrorBoundaryState {
  hasError: boolean;
}

class BlockErrorBoundary extends React.Component<
  { children: React.ReactNode },
  BlockErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): BlockErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

interface StorefrontBlockRegistryProps {
  blocks: ContentBlockDto[];
  tenantSlug: string;
  tenantName: string;
  tagline?: string | null;
  activeOffers: PublicSiteOfferDto[];
  theme: StorefrontThemePalette;
  accentColor: string;
}

export function StorefrontBlockRegistry({
  blocks,
  tenantSlug,
  tenantName,
  tagline,
  activeOffers,
  theme,
  accentColor,
}: StorefrontBlockRegistryProps) {
  const orderedVisibleBlocks = [...blocks]
    .filter((b) => b && b.isVisible !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  if (orderedVisibleBlocks.length === 0) {
    return null;
  }

  return (
    <>
      {orderedVisibleBlocks.map((block, index) => {
        const props =
          block.props && typeof block.props === 'object'
            ? (block.props as Record<string, unknown>)
            : {};

        let content: React.ReactNode = null;

        switch (block.blockType) {
          case 'HERO_BANNER':
            content = (
              <HeroBannerBlock
                props={props}
                tenantSlug={tenantSlug}
                tenantName={tenantName}
                tagline={tagline}
                theme={theme}
                accentColor={accentColor}
                isFirstBlock={index === 0}
              />
            );
            break;

          case 'PROMO_BANNER':
            content = (
              <PromoBannerBlock
                props={props}
                tenantSlug={tenantSlug}
                theme={theme}
                accentColor={accentColor}
              />
            );
            break;

          case 'OFFER_SPOTLIGHT':
            content = (
              <OfferSpotlightBlock
                props={props}
                tenantSlug={tenantSlug}
                activeOffers={activeOffers}
                theme={theme}
                accentColor={accentColor}
              />
            );
            break;

          case 'INFO_STRIP':
            content = (
              <InfoStripBlock
                props={props}
                theme={theme}
                accentColor={accentColor}
              />
            );
            break;

          case 'STORY_SECTION':
            content = (
              <StorySectionBlock
                props={props}
                theme={theme}
              />
            );
            break;

          case 'LINK_LIST':
            content = (
              <LinkListBlock
                props={props}
                theme={theme}
              />
            );
            break;

          default:
            // Unsupported or unknown block type: fail gracefully
            content = null;
            break;
        }

        if (!content) return null;

        return (
          <BlockErrorBoundary key={block.id || `${block.blockType}-${index}`}>
            {content}
          </BlockErrorBoundary>
        );
      })}
    </>
  );
}
