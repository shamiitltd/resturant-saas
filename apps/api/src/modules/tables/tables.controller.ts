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
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TablesService } from './tables.service.js';
import { RolesGuard } from '../rbac/roles.guard.js';
import { RequireRoles } from '../rbac/decorators.js';
import { DatabaseService } from '../../database/database.service.js';
import { resolveTenantContextFromRequest } from '../tenant/tenant-context.middleware.js';
import type {
  CreateOwnerTableRequestDto,
  UpdateOwnerTableRequestDto,
} from '@restaurant-saas/contracts';

@Controller('v1/owner/tables')
@UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
@RequireRoles('OWNER', 'MANAGER', 'RESTAURANT_OWNER')
export class TablesController {
  constructor(
    private readonly tablesService: TablesService,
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

  @Get()
  async listTables(@Req() req: any, @Query('locationId') locationId?: string) {
    const tenantContext = await this.getContext(req);
    return this.tablesService.listTables(tenantContext, locationId);
  }

  @Post()
  async createTable(
    @Req() req: any,
    @Body() dto: CreateOwnerTableRequestDto
  ) {
    const tenantContext = await this.getContext(req);
    return this.tablesService.createTable(tenantContext, dto);
  }

  @Patch(':id')
  async updateTable(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOwnerTableRequestDto
  ) {
    const tenantContext = await this.getContext(req);
    return this.tablesService.updateTable(tenantContext, id, dto);
  }

  @Delete(':id')
  async deleteTable(@Req() req: any, @Param('id') id: string) {
    const tenantContext = await this.getContext(req);
    return this.tablesService.deleteTable(tenantContext, id);
  }

  @Post(':id/rotate-qr')
  async rotateQrToken(@Req() req: any, @Param('id') id: string) {
    const tenantContext = await this.getContext(req);
    return this.tablesService.rotateQrToken(tenantContext, id);
  }
}
