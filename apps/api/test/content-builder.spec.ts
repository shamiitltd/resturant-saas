import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ContentBuilderService } from '../src/modules/content-builder/content-builder.service.js';
import {
  validateAndNormalizeBlocks,
  validateThemeConfig,
} from '../src/modules/content-builder/content-schema.validator.js';
import type { TenantContextDto } from '@restaurant-saas/contracts';

describe('ContentBuilderService - Phase K No-Code Content Builder', () => {
  let service: ContentBuilderService;
  let mockDb: any;
  let mockClient: any;

  const TENANT_A = '11111111-1111-1111-1111-111111111111';
  const TENANT_B = '99999999-9999-9999-9999-999999999999';
  const PAGE_1 = '22222222-2222-2222-2222-222222222222';
  const SITE_1 = '33333333-3333-3333-3333-333333333333';

  const ownerCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: 'loc-1',
    actorType: 'TENANT_USER',
    actorId: 'owner-1',
    membershipId: 'mem-1',
    roleCodes: ['OWNER'],
    permissions: [],
    requestId: 'req-1',
  };

  const waiterCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: 'loc-1',
    actorType: 'TENANT_USER',
    actorId: 'waiter-1',
    membershipId: 'mem-2',
    roleCodes: ['WAITER'],
    permissions: [],
    requestId: 'req-2',
  };

  const tenantBCtx: TenantContextDto = {
    tenantId: TENANT_B,
    locationId: 'loc-b',
    actorType: 'TENANT_USER',
    actorId: 'owner-b',
    membershipId: 'mem-b',
    roleCodes: ['OWNER'],
    permissions: [],
    requestId: 'req-3',
  };

  beforeEach(() => {
    mockClient = { query: jest.fn() };
    mockDb = {
      query: jest.fn(),
      transaction: jest.fn(async (cb: (client: any) => Promise<any>) => cb(mockClient)),
    };
    service = new ContentBuilderService(mockDb);
  });

  describe('Schema Validation & BR-13 Security', () => {
    it('rejects arbitrary HTML or script tags in content blocks', () => {
      expect(() =>
        validateAndNormalizeBlocks([
          {
            id: 'b1',
            blockType: 'HERO_BANNER',
            schemaVersion: 1,
            sortOrder: 0,
            isVisible: true,
            props: {
              headline: '<script>alert(1)</script>Welcome',
              subheadline: 'Fresh food',
            },
          },
        ])
      ).toThrow(BadRequestException);
    });

    it('rejects javascript: URLs in CTA or link fields', () => {
      expect(() =>
        validateAndNormalizeBlocks([
          {
            id: 'b1',
            blockType: 'HERO_BANNER',
            schemaVersion: 1,
            sortOrder: 0,
            isVisible: true,
            props: {
              headline: 'Welcome',
              subheadline: 'Fresh food',
              ctaLabel: 'Click',
              ctaHref: 'javascript:alert(1)',
            },
          },
        ])
      ).toThrow(BadRequestException);
    });

    it('rejects unknown block types and invalid theme presets/colors', () => {
      expect(() =>
        validateAndNormalizeBlocks([
          {
            id: 'b1',
            blockType: 'CUSTOM_HTML' as any,
            schemaVersion: 1,
            sortOrder: 0,
            isVisible: true,
            props: {},
          },
        ])
      ).toThrow(BadRequestException);

      expect(() => validateThemeConfig('NEON_GLOW', '#C84B1F')).toThrow(BadRequestException);
      expect(() => validateThemeConfig('WARM_LINEN', 'not-a-hex')).toThrow(BadRequestException);
    });
  });

  describe('Authorization & Cross-Tenant Isolation', () => {
    it('denies non-owner/non-manager roles from accessing storefront builder', async () => {
      await expect(service.getOwnerSitePage(waiterCtx, 'home')).rejects.toThrow(
        ForbiddenException
      );
    });

    it('denies Tenant B from saving draft on Tenant A page', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // scoped by tenant_id
      await expect(
        service.saveDraft(tenantBCtx, PAGE_1, {
          themePreset: 'WARM_LINEN',
          accentColor: '#C84B1F',
          blocks: [],
        })
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Publishing, Versioning & Public Storefront', () => {
    it('publishes validated draft as an immutable version', async () => {
      mockDb.query.mockResolvedValueOnce({
        rows: [
          {
            id: PAGE_1,
            site_id: SITE_1,
            tenant_id: TENANT_A,
            draft_theme_preset: 'MIDNIGHT_BISTRO',
            draft_accent_color: '#166534',
            draft_blocks: [
              {
                id: 'hero_1',
                blockType: 'HERO_BANNER',
                schemaVersion: 1,
                sortOrder: 0,
                isVisible: true,
                props: { headline: 'Bistro Night', subheadline: 'Wood fired' },
              },
            ],
          },
        ],
      });

      mockClient.query
        .mockResolvedValueOnce({ rows: [{ max_ver: 2 }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'ver-3',
              page_id: PAGE_1,
              version_number: 3,
              theme_preset: 'MIDNIGHT_BISTRO',
              accent_color: '#166534',
              blocks_snapshot: [],
              change_summary: 'Switched to Midnight Bistro',
              published_by: 'owner-1',
              published_at: new Date(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      const result = await service.publishPage(ownerCtx, PAGE_1, {
        changeSummary: 'Switched to Midnight Bistro',
      });

      expect(result.versionNumber).toBe(3);
      expect(result.isCurrentPublished).toBe(true);
      expect(result.themePreset).toBe('MIDNIGHT_BISTRO');
    });

    it('returns only visible published blocks and active offers on public storefront', async () => {
      mockDb.query
        .mockResolvedValueOnce({
          rows: [{ id: TENANT_A, name: 'Saffron Table', slug: 'saffron-table' }],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              version_number: 2,
              theme_preset: 'COASTAL_CLAY',
              accent_color: '#B45309',
              tagline: 'Coastal Indian Kitchen',
              blocks_snapshot: [
                {
                  id: 'b1',
                  blockType: 'HERO_BANNER',
                  schemaVersion: 1,
                  sortOrder: 0,
                  isVisible: true,
                  props: { headline: 'Welcome' },
                },
                {
                  id: 'b2',
                  blockType: 'PROMO_BANNER',
                  schemaVersion: 1,
                  sortOrder: 1,
                  isVisible: false,
                  props: { title: 'Hidden draft promo' },
                },
              ],
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'off-1',
              name: 'Weekend 15% Off',
              code: 'WKND15',
              description: 'Valid Sat-Sun',
              offer_type: 'PERCENTAGE',
              discount_value: 15,
            },
          ],
        });

      const pub = await service.getPublicSiteBySlug('saffron-table');
      expect(pub.themePreset).toBe('COASTAL_CLAY');
      expect(pub.blocks).toHaveLength(1);
      expect(pub.blocks[0].id).toBe('b1');
      expect(pub.activeOffers).toHaveLength(1);
      expect(pub.activeOffers[0].code).toBe('WKND15');
    });
  });
});
