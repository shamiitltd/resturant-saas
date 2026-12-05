import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import {
  assertSafeOptionalText,
  assertSafeText,
  validateAndNormalizeBlocks,
  validateThemeConfig,
} from './content-schema.validator.js';
import type {
  TenantContextDto,
  ContentBlockDto,
  SitePageDraftDto,
  ContentVersionDto,
  SaveSitePageDraftRequestDto,
  PublishSitePageRequestDto,
  RollbackSitePageRequestDto,
  PublicSiteResponseDto,
  ThemePresetCode,
} from '@restaurant-saas/contracts';

@Injectable()
export class ContentBuilderService {
  constructor(private readonly db: DatabaseService) {}

  private assertOwnerAccess(tenantContext: TenantContextDto) {
    if (tenantContext.actorType === 'PLATFORM_ADMIN') return;
    if (tenantContext.roleCodes.includes('OWNER') || tenantContext.roleCodes.includes('MANAGER')) {
      return;
    }
    throw new ForbiddenException('Owner or Manager role required for storefront content builder');
  }

  private getDefaultBlocks(tenantName: string): ContentBlockDto[] {
    return [
      {
        id: 'hero_1',
        blockType: 'HERO_BANNER',
        schemaVersion: 1,
        sortOrder: 0,
        isVisible: true,
        props: {
          headline: `Welcome to ${tenantName}`,
          subheadline: 'Freshly prepared dishes served to your table',
          ctaLabel: 'Browse menu',
          ctaHref: '#menu-catalog',
        },
      },
      {
        id: 'offers_1',
        blockType: 'OFFER_SPOTLIGHT',
        schemaVersion: 1,
        sortOrder: 1,
        isVisible: true,
        props: {
          heading: 'Today’s specials & offers',
          highlightText: 'Active offers are applied automatically at checkout',
          showActiveOffers: true,
        },
      },
      {
        id: 'info_1',
        blockType: 'INFO_STRIP',
        schemaVersion: 1,
        sortOrder: 2,
        isVisible: true,
        props: {
          hoursText: 'Open daily · 11:00 AM – 11:00 PM',
          serviceNote: 'Contactless QR ordering & table service',
        },
      },
    ];
  }

  /**
   * 1. Get (or auto-provision) Owner Site Page Draft (FR-OWN-05)
   */
  async getOwnerSitePage(
    tenantContext: TenantContextDto,
    slug = 'home'
  ): Promise<SitePageDraftDto> {
    this.assertOwnerAccess(tenantContext);

    const existing = await this.db.query<any>(
      `SELECT sp.*, ts.tagline, cv.version_number as published_version_number
       FROM site_pages sp
       JOIN tenant_sites ts ON ts.id = sp.site_id
       LEFT JOIN content_versions cv ON cv.id = sp.published_version_id
       WHERE sp.tenant_id = $1 AND sp.slug = $2
       LIMIT 1`,
      [tenantContext.tenantId, slug]
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      return {
        id: row.id,
        siteId: row.site_id,
        tenantId: row.tenant_id,
        slug: row.slug,
        title: row.title,
        themePreset: row.draft_theme_preset,
        accentColor: row.draft_accent_color,
        tagline: row.tagline,
        blocks: Array.isArray(row.draft_blocks) ? row.draft_blocks : [],
        publishedVersionId: row.published_version_id,
        publishedVersionNumber: row.published_version_number ?? null,
        updatedAt: new Date(row.updated_at).toISOString(),
      };
    }

    // Auto-provision default site & home page for this tenant
    const tenantRes = await this.db.query<{ name: string }>(
      `SELECT name FROM tenants WHERE id = $1`,
      [tenantContext.tenantId]
    );
    const tenantName = tenantRes.rows[0]?.name || 'Our Restaurant';
    const defaultBlocks = this.getDefaultBlocks(tenantName);

    const provisioned = await this.db.transaction(async (client) => {
      const siteRes = await client.query<{ id: string }>(
        `INSERT INTO tenant_sites (tenant_id, theme_preset, accent_color, tagline)
         VALUES ($1, 'WARM_LINEN', '#C84B1F', 'Freshly prepared to order')
         ON CONFLICT (tenant_id) DO UPDATE SET updated_at = now()
         RETURNING id`,
        [tenantContext.tenantId]
      );
      const siteId = siteRes.rows[0].id;

      const pageRes = await client.query<any>(
        `INSERT INTO site_pages (
           site_id, tenant_id, slug, title, draft_theme_preset, draft_accent_color, draft_blocks
         ) VALUES ($1, $2, $3, 'Storefront Home', 'WARM_LINEN', '#C84B1F', $4::jsonb)
         RETURNING *`,
        [siteId, tenantContext.tenantId, slug, JSON.stringify(defaultBlocks)]
      );
      const page = pageRes.rows[0];

      for (const blk of defaultBlocks) {
        await client.query(
          `INSERT INTO content_blocks (
             page_id, tenant_id, block_key, block_type, schema_version, sort_order, is_visible, props
           ) VALUES ($1, $2, $3, $4, 1, $5, $6, $7::jsonb)`,
          [page.id, tenantContext.tenantId, blk.id, blk.blockType, blk.sortOrder, blk.isVisible, JSON.stringify(blk.props)]
        );
      }
      return page;
    });

    return {
      id: provisioned.id,
      siteId: provisioned.site_id,
      tenantId: provisioned.tenant_id,
      slug: provisioned.slug,
      title: provisioned.title,
      themePreset: provisioned.draft_theme_preset,
      accentColor: provisioned.draft_accent_color,
      tagline: 'Freshly prepared to order',
      blocks: defaultBlocks,
      publishedVersionId: null,
      publishedVersionNumber: null,
      updatedAt: new Date(provisioned.updated_at).toISOString(),
    };
  }

  /**
   * 2. Save Validated Draft (PUT /v1/owner/site/pages/:pageId/draft)
   */
  async saveDraft(
    tenantContext: TenantContextDto,
    pageId: string,
    dto: SaveSitePageDraftRequestDto
  ): Promise<SitePageDraftDto> {
    this.assertOwnerAccess(tenantContext);

    validateThemeConfig(dto.themePreset, dto.accentColor);
    const cleanBlocks = validateAndNormalizeBlocks(dto.blocks);
    const cleanTitle = assertSafeOptionalText(dto.title, 'title', 120);
    const cleanTagline = assertSafeOptionalText(dto.tagline, 'tagline', 180);

    const existing = await this.db.query<any>(
      `SELECT id, site_id FROM site_pages WHERE id = $1 AND tenant_id = $2`,
      [pageId, tenantContext.tenantId]
    );
    if (existing.rows.length === 0) {
      throw new NotFoundException(`Site page ${pageId} not found`);
    }

    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE site_pages
         SET title = COALESCE($1, title),
             draft_theme_preset = $2,
             draft_accent_color = $3,
             draft_blocks = $4::jsonb,
             updated_at = now()
         WHERE id = $5 AND tenant_id = $6`,
        [
          cleanTitle || null,
          dto.themePreset,
          dto.accentColor,
          JSON.stringify(cleanBlocks),
          pageId,
          tenantContext.tenantId,
        ]
      );

      if (cleanTagline !== undefined) {
        await client.query(
          `UPDATE tenant_sites SET tagline = $1, updated_at = now() WHERE id = $2`,
          [cleanTagline, existing.rows[0].site_id]
        );
      }

      await client.query(`DELETE FROM content_blocks WHERE page_id = $1`, [pageId]);
      for (const blk of cleanBlocks) {
        await client.query(
          `INSERT INTO content_blocks (
             page_id, tenant_id, block_key, block_type, schema_version, sort_order, is_visible, props
           ) VALUES ($1, $2, $3, $4, 1, $5, $6, $7::jsonb)`,
          [pageId, tenantContext.tenantId, blk.id, blk.blockType, blk.sortOrder, blk.isVisible, JSON.stringify(blk.props)]
        );
      }
    });

    const slugRes = await this.db.query<{ slug: string }>(`SELECT slug FROM site_pages WHERE id = $1`, [pageId]);
    return this.getOwnerSitePage(tenantContext, slugRes.rows[0].slug);
  }

  /**
   * 3. Publish Validated Page Version (POST /v1/owner/site/pages/:pageId/publish)
   */
  async publishPage(
    tenantContext: TenantContextDto,
    pageId: string,
    dto: PublishSitePageRequestDto
  ): Promise<ContentVersionDto> {
    this.assertOwnerAccess(tenantContext);

    const pageRes = await this.db.query<any>(
      `SELECT * FROM site_pages WHERE id = $1 AND tenant_id = $2`,
      [pageId, tenantContext.tenantId]
    );
    if (pageRes.rows.length === 0) {
      throw new NotFoundException(`Site page ${pageId} not found`);
    }
    const page = pageRes.rows[0];
    const blocks = validateAndNormalizeBlocks(page.draft_blocks || []);
    validateThemeConfig(page.draft_theme_preset, page.draft_accent_color);

    const summary = assertSafeOptionalText(dto.changeSummary, 'changeSummary', 255) || 'Published storefront update';

    const version = await this.db.transaction(async (client) => {
      const maxVerRes = await client.query<{ max_ver: number }>(
        `SELECT COALESCE(MAX(version_number), 0)::int as max_ver FROM content_versions WHERE page_id = $1`,
        [pageId]
      );
      const nextVersion = maxVerRes.rows[0].max_ver + 1;

      const verRes = await client.query<any>(
        `INSERT INTO content_versions (
           page_id, tenant_id, version_number, theme_preset, accent_color, blocks_snapshot, change_summary, published_by
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
         RETURNING *`,
        [
          pageId,
          tenantContext.tenantId,
          nextVersion,
          page.draft_theme_preset,
          page.draft_accent_color,
          JSON.stringify(blocks),
          summary,
          tenantContext.actorType === 'PLATFORM_ADMIN' ? null : tenantContext.actorId,
        ]
      );
      const ver = verRes.rows[0];

      await client.query(
        `INSERT INTO published_versions (page_id, tenant_id, version_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (page_id) DO UPDATE SET version_id = EXCLUDED.version_id, published_at = now()`,
        [pageId, tenantContext.tenantId, ver.id]
      );

      await client.query(
        `UPDATE site_pages SET published_version_id = $1, updated_at = now() WHERE id = $2`,
        [ver.id, pageId]
      );

      await client.query(
        `UPDATE tenant_sites SET theme_preset = $1, accent_color = $2, updated_at = now() WHERE id = $3`,
        [page.draft_theme_preset, page.draft_accent_color, page.site_id]
      );

      return ver;
    });

    return {
      id: version.id,
      pageId: version.page_id,
      versionNumber: version.version_number,
      themePreset: version.theme_preset,
      accentColor: version.accent_color,
      blocksSnapshot: version.blocks_snapshot,
      changeSummary: version.change_summary,
      publishedBy: version.published_by,
      publishedAt: new Date(version.published_at).toISOString(),
      isCurrentPublished: true,
    };
  }

  /**
   * 4. List Published Content Versions (FR-OWN-06)
   */
  async listVersions(
    tenantContext: TenantContextDto,
    pageId: string
  ): Promise<ContentVersionDto[]> {
    this.assertOwnerAccess(tenantContext);

    const pageRes = await this.db.query<{ published_version_id: string | null }>(
      `SELECT published_version_id FROM site_pages WHERE id = $1 AND tenant_id = $2`,
      [pageId, tenantContext.tenantId]
    );
    if (pageRes.rows.length === 0) {
      throw new NotFoundException(`Site page ${pageId} not found`);
    }
    const activeVersionId = pageRes.rows[0].published_version_id;

    const res = await this.db.query<any>(
      `SELECT * FROM content_versions WHERE page_id = $1 AND tenant_id = $2 ORDER BY version_number DESC LIMIT 50`,
      [pageId, tenantContext.tenantId]
    );

    return res.rows.map((v: any) => ({
      id: v.id,
      pageId: v.page_id,
      versionNumber: v.version_number,
      themePreset: v.theme_preset,
      accentColor: v.accent_color,
      blocksSnapshot: Array.isArray(v.blocks_snapshot) ? v.blocks_snapshot : [],
      changeSummary: v.change_summary,
      publishedBy: v.published_by,
      publishedAt: new Date(v.published_at).toISOString(),
      isCurrentPublished: v.id === activeVersionId,
    }));
  }

  /**
   * 5. Rollback to a Previous Published Version (FR-OWN-06)
   */
  async rollbackVersion(
    tenantContext: TenantContextDto,
    pageId: string,
    dto: RollbackSitePageRequestDto
  ): Promise<ContentVersionDto> {
    this.assertOwnerAccess(tenantContext);
    const targetId = assertSafeText(dto.versionId, 'versionId', 64);

    const targetRes = await this.db.query<any>(
      `SELECT * FROM content_versions WHERE id = $1 AND page_id = $2 AND tenant_id = $3`,
      [targetId, pageId, tenantContext.tenantId]
    );
    if (targetRes.rows.length === 0) {
      throw new NotFoundException(`Content version ${targetId} not found`);
    }
    const target = targetRes.rows[0];

    await this.saveDraft(tenantContext, pageId, {
      themePreset: target.theme_preset,
      accentColor: target.accent_color,
      blocks: target.blocks_snapshot,
    });

    return this.publishPage(tenantContext, pageId, {
      changeSummary:
        assertSafeOptionalText(dto.changeSummary, 'changeSummary', 255) ||
        `Rolled back to v${target.version_number}`,
    });
  }

  /**
   * 6. Public Storefront Site & Published Blocks (no draft leakage)
   */
  async getPublicSiteBySlug(tenantSlug: string): Promise<PublicSiteResponseDto> {
    const tenantRes = await this.db.query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM tenants WHERE slug = $1 AND status = 'ACTIVE' LIMIT 1`,
      [tenantSlug]
    );
    if (tenantRes.rows.length === 0) {
      throw new NotFoundException(`Restaurant ${tenantSlug} not found`);
    }
    const tenant = tenantRes.rows[0];

    const pubRes = await this.db.query<any>(
      `SELECT cv.version_number, cv.theme_preset, cv.accent_color, cv.blocks_snapshot, ts.tagline
       FROM site_pages sp
       JOIN tenant_sites ts ON ts.id = sp.site_id
       JOIN published_versions pv ON pv.page_id = sp.id
       JOIN content_versions cv ON cv.id = pv.version_id
       WHERE sp.tenant_id = $1 AND sp.slug = 'home'
       LIMIT 1`,
      [tenant.id]
    );

    const offersRes = await this.db.query<any>(
      `SELECT id, name, code, description, offer_type, discount_value
       FROM offers
       WHERE tenant_id = $1 AND is_active = true
         AND starts_at <= now()
         AND (ends_at IS NULL OR ends_at >= now())
       ORDER BY created_at DESC
       LIMIT 6`,
      [tenant.id]
    );

    const activeOffers = offersRes.rows.map((o: any) => ({
      id: o.id,
      title: o.name,
      code: o.code,
      description: o.description,
      discountType: o.offer_type,
      discountValue: o.discount_value,
    }));

    if (pubRes.rows.length === 0) {
      return {
        tenantSlug: tenant.slug,
        tenantName: tenant.name,
        themePreset: 'WARM_LINEN' as ThemePresetCode,
        accentColor: '#C84B1F',
        tagline: 'Freshly prepared to order',
        blocks: [],
        activeOffers,
        publishedVersionNumber: null,
      };
    }

    const row = pubRes.rows[0];
    const visibleBlocks = (Array.isArray(row.blocks_snapshot) ? row.blocks_snapshot : []).filter(
      (b: ContentBlockDto) => b.isVisible !== false
    );

    return {
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      themePreset: row.theme_preset,
      accentColor: row.accent_color,
      tagline: row.tagline,
      blocks: visibleBlocks,
      activeOffers,
      publishedVersionNumber: row.version_number,
    };
  }

  /**
   * 7. Public/Shared Tenant Theme Lookup by tenantId (used by Owner & Staff shells)
   */
  async getPublicThemeByTenantId(tenantId: string): Promise<{
    themePreset: ThemePresetCode;
    accentColor: string;
    tagline: string | null;
  }> {
    const res = await this.db.query<{
      theme_preset: ThemePresetCode;
      accent_color: string;
      tagline: string | null;
    }>(
      `SELECT theme_preset, accent_color, tagline
       FROM tenant_sites
       WHERE tenant_id = $1
       LIMIT 1`,
      [tenantId]
    );

    if (res.rows.length === 0) {
      return {
        themePreset: 'WARM_LINEN',
        accentColor: '#C84B1F',
        tagline: null,
      };
    }

    return {
      themePreset: res.rows[0].theme_preset,
      accentColor: res.rows[0].accent_color,
      tagline: res.rows[0].tagline,
    };
  }
}
