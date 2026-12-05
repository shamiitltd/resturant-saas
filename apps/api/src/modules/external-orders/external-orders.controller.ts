import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Param,
  Query,
  Body,
  Headers,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../rbac/permissions.guard.js';
import { resolveTenantContextFromRequest } from '../tenant/tenant-context.middleware.js';
import { DatabaseService } from '../../database/database.service.js';
import { ExternalOrdersService } from './external-orders.service.js';
import type {
  AcceptExternalOrderRequestDto,
  RejectExternalOrderRequestDto,
  UpdateExternalOrderStatusRequestDto,
  ConnectFoodDeliveryRequestDto,
  MapFoodDeliveryOutletRequestDto,
  WebhookOrderIngestPayloadDto,
  WebhookStatusEventPayloadDto,
} from '@restaurant-saas/contracts';

@Controller('v1/staff')
@UseGuards(AuthGuard('supabase-jwt'), PermissionsGuard)
export class ExternalOrdersStaffController {
  constructor(
    private readonly service: ExternalOrdersService,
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

  @Get('locations/:locationId/external-orders')
  async listExternalOrders(
    @Req() req: any,
    @Param('locationId') locationId: string,
    @Query('provider') provider?: string,
    @Query('status') status?: string
  ) {
    const ctx = await this.getContext(req);
    return this.service.listStaffExternalOrders(ctx, locationId, { provider, status });
  }

  @Post('locations/:locationId/external-orders/simulate')
  async simulateSandboxOrder(
    @Req() req: any,
    @Param('locationId') locationId: string,
    @Body() body?: { provider?: string }
  ) {
    const ctx = await this.getContext(req);
    return this.service.simulateSandboxOrder(ctx, locationId, body?.provider);
  }

  @Post('external-orders/:orderId/accept')
  async acceptOrder(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Body() dto: AcceptExternalOrderRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.acceptExternalOrder(ctx, orderId, dto || {});
  }

  @Post('external-orders/:orderId/reject')
  async rejectOrder(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Body() dto: RejectExternalOrderRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.rejectExternalOrder(ctx, orderId, dto);
  }

  @Patch('external-orders/:orderId/status')
  async updateStatus(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Body() dto: UpdateExternalOrderStatusRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.updateExternalOrderStatus(ctx, orderId, dto);
  }

  @Post('external-orders/:orderId/delivery-attempts/:attemptId/retry')
  async retryAttempt(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Param('attemptId') attemptId: string
  ) {
    const ctx = await this.getContext(req);
    return this.service.retryDeliveryAttempt(ctx, orderId, attemptId);
  }
}

@Controller('v1/owner')
@UseGuards(AuthGuard('supabase-jwt'), PermissionsGuard)
export class ExternalOrdersOwnerController {
  constructor(
    private readonly service: ExternalOrdersService,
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

  @Get('integrations/food-delivery')
  async getConnections(@Req() req: any) {
    const ctx = await this.getContext(req);
    return this.service.getOwnerConnections(ctx);
  }

  @Post('integrations/food-delivery/:provider/connect')
  async connectProvider(
    @Req() req: any,
    @Param('provider') provider: string,
    @Body() dto: ConnectFoodDeliveryRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.connectProvider(ctx, provider, dto || {});
  }

  @Put('integrations/food-delivery/outlets/:outletId/mapping')
  async mapOutlet(
    @Req() req: any,
    @Param('outletId') outletId: string,
    @Body() dto: MapFoodDeliveryOutletRequestDto
  ) {
    const ctx = await this.getContext(req);
    return this.service.mapOutlet(ctx, outletId, dto);
  }

  @Get('reports/external-orders')
  async getReport(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('locationId') locationId?: string
  ) {
    const ctx = await this.getContext(req);
    return this.service.getExternalOrdersReport(ctx, from, to, locationId);
  }
}

@Controller('v1/webhooks/food-delivery')
export class ExternalOrdersWebhookController {
  constructor(private readonly service: ExternalOrdersService) {}

  @Post(':provider/orders')
  async receiveOrderWebhook(
    @Param('provider') provider: string,
    @Body() payload: WebhookOrderIngestPayloadDto,
    @Headers('x-provider-signature') signature?: string,
    @Req() req?: any
  ) {
    const rawBody = req?.rawBody ? req.rawBody.toString('utf8') : undefined;
    return this.service.ingestOrderWebhook(provider, payload, signature, rawBody);
  }

  @Post(':provider/status')
  async receiveStatusWebhook(
    @Param('provider') provider: string,
    @Body() payload: WebhookStatusEventPayloadDto,
    @Headers('x-provider-signature') signature?: string,
    @Req() req?: any
  ) {
    const rawBody = req?.rawBody ? req.rawBody.toString('utf8') : undefined;
    return this.service.ingestStatusWebhook(provider, payload, signature, rawBody);
  }
}
