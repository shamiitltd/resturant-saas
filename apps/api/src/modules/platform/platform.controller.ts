import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../rbac/roles.guard.js';
import { RequireRoles } from '../rbac/decorators.js';
import { PlatformService } from './platform.service.js';
import type {
  CreatePlatformTenantRequestDto,
  UpdateTenantStatusRequestDto,
  AssignTenantPlanRequestDto,
  CreatePlanRequestDto,
  UpdatePlanRequestDto,
} from '@restaurant-saas/contracts';

@Controller('v1/platform')
@UseGuards(AuthGuard('supabase-jwt'), RolesGuard)
@RequireRoles('PLATFORM_ADMIN')
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  private getActorId(req: any): string | null {
    return req.tenantContext?.actorId || req.user?.userId || null;
  }

  @Get('dashboard')
  async getDashboard() {
    return this.platformService.getDashboard();
  }

  @Get('tenants')
  async listTenants(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('planCode') planCode?: string
  ) {
    return this.platformService.listTenants({ search, status, planCode });
  }

  @Post('tenants')
  async createTenant(
    @Req() req: any,
    @Body() dto: CreatePlatformTenantRequestDto
  ) {
    return this.platformService.createTenant(this.getActorId(req), dto);
  }

  @Patch('tenants/:id/status')
  async updateTenantStatus(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTenantStatusRequestDto
  ) {
    return this.platformService.updateTenantStatus(this.getActorId(req), id, dto);
  }

  @Patch('tenants/:id/subscription')
  async assignTenantPlan(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignTenantPlanRequestDto
  ) {
    return this.platformService.assignTenantPlan(this.getActorId(req), id, dto);
  }

  @Get('plans')
  async listPlans() {
    return this.platformService.listPlans();
  }

  @Post('plans')
  async createPlan(@Req() req: any, @Body() dto: CreatePlanRequestDto) {
    return this.platformService.createPlan(this.getActorId(req), dto);
  }

  @Patch('plans/:id')
  async updatePlan(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePlanRequestDto
  ) {
    return this.platformService.updatePlan(this.getActorId(req), id, dto);
  }

  @Get('audit-logs')
  async listAuditLogs(
    @Query('search') search?: string,
    @Query('action') action?: string,
    @Query('resourceType') resourceType?: string,
    @Query('limit') limit?: string
  ) {
    return this.platformService.listAuditLogs({
      search,
      action,
      resourceType,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
