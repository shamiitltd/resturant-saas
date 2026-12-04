import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OffersService } from './offers.service.js';
import { RolesGuard } from '../rbac/roles.guard.js';
import { RequireRoles } from '../rbac/decorators.js';
import { DatabaseService } from '../../database/database.service.js';
import { resolveTenantContextFromRequest } from '../tenant/tenant-context.middleware.js';
import type {
  CreateOwnerOfferRequestDto,
  UpdateOwnerOfferRequestDto,
  ValidateOfferRequestDto,
} from '@restaurant-saas/contracts';

@Controller('v1')
export class OffersController {
  constructor(
    private readonly offersService: OffersService,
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

  // ---------------------------------------------------------------------------
  // Owner Offers & Promotions Management
  // ---------------------------------------------------------------------------

  @Get('owner/offers')
  @UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
  @RequireRoles('OWNER', 'MANAGER', 'RESTAURANT_OWNER')
  async listOffers(@Req() req: any, @Query('locationId') locationId?: string) {
    const tenantContext = await this.getContext(req);
    return this.offersService.listOffers(tenantContext, locationId);
  }

  @Post('owner/offers')
  @UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
  @RequireRoles('OWNER', 'MANAGER', 'RESTAURANT_OWNER')
  async createOffer(
    @Req() req: any,
    @Body() dto: CreateOwnerOfferRequestDto
  ) {
    const tenantContext = await this.getContext(req);
    return this.offersService.createOffer(tenantContext, dto);
  }

  @Patch('owner/offers/:id')
  @UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
  @RequireRoles('OWNER', 'MANAGER', 'RESTAURANT_OWNER')
  async updateOffer(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOwnerOfferRequestDto
  ) {
    const tenantContext = await this.getContext(req);
    return this.offersService.updateOffer(tenantContext, id, dto);
  }

  @Delete('owner/offers/:id')
  @UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
  @RequireRoles('OWNER', 'MANAGER', 'RESTAURANT_OWNER')
  async deleteOffer(@Req() req: any, @Param('id') id: string) {
    const tenantContext = await this.getContext(req);
    return this.offersService.deleteOffer(tenantContext, id);
  }

  // ---------------------------------------------------------------------------
  // Public & Customer Offer Discovery & Validation
  // ---------------------------------------------------------------------------

  @Get('public/offers/:tenantSlug')
  async getPublicOffers(
    @Param('tenantSlug') tenantSlug: string,
    @Query('locationId') locationId?: string
  ) {
    return this.offersService.getPublicActiveOffers(tenantSlug, locationId);
  }

  @Post('customer/offers/validate')
  @HttpCode(HttpStatus.OK)
  async validateOffer(@Body() dto: ValidateOfferRequestDto) {
    return this.offersService.validateOfferForSession(dto);
  }
}
