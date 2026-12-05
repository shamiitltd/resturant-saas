import {
  Controller,
  Get,
  Put,
  Post,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../rbac/permissions.guard.js';
import { resolveTenantContextFromRequest } from '../tenant/tenant-context.middleware.js';
import { DatabaseService } from '../../database/database.service.js';
import { ContentBuilderService } from './content-builder.service.js';
import type {
  SaveSitePageDraftRequestDto,
  PublishSitePageRequestDto,
  RollbackSitePageRequestDto,
} from '@restaurant-saas/contracts';

@Controller('v1/owner/site')
@UseGuards(AuthGuard('supabase-jwt'), PermissionsGuard)
export class ContentBuilderOwnerController {
  constructor(
    private readonly service: ContentBuilderService,
    private readonly db: DatabaseService
  ) {}

  private async getContext(req: any) {
    if (req.tenantContext) return req.tenantContext;
    const ctx = await resolveTenantContextFromRequest(this.db, req);
    if (!ctx) {
      throw new ForbiddenException('Tenant authorization context missing');
    }
    req.tenantContext = ctx;
    return ctx;
  }

  @Get('pages')
  async getPage(@Req() req: any, @Query('slug') slug?: string) {
    const ctx = await this.getContext(req);
    return this.service.getOwnerSitePage(ctx, slug || 'home');
  }

  @Put('pages/:pageId/draft')
  async saveDraft(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @Body() dto: SaveSitePageDraftRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.saveDraft(ctx, pageId, dto);
  }

  @Post('pages/:pageId/publish')
  async publishPage(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @Body() dto: PublishSitePageRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.publishPage(ctx, pageId, dto || {});
  }

  @Get('pages/:pageId/versions')
  async listVersions(@Req() req: any, @Param('pageId') pageId: string) {
    const ctx = await this.getContext(req);
    return this.service.listVersions(ctx, pageId);
  }

  @Post('pages/:pageId/rollback')
  async rollbackVersion(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @Body() dto: RollbackSitePageRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.rollbackVersion(ctx, pageId, dto);
  }
}

@Controller('v1/public/site')
export class ContentBuilderPublicController {
  constructor(private readonly service: ContentBuilderService) {}

  @Get('by-tenant/:tenantId')
  async getPublicThemeByTenant(@Param('tenantId') tenantId: string) {
    return this.service.getPublicThemeByTenantId(tenantId);
  }

  @Get(':tenantSlug')
  async getPublicSite(@Param('tenantSlug') tenantSlug: string) {
    return this.service.getPublicSiteBySlug(tenantSlug);
  }
}
