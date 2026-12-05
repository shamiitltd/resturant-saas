import crypto from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import { MarketplaceFoodDeliveryAdapter } from './adapters/marketplace.adapter.js';
import type { FoodDeliveryProviderAdapter } from './adapters/food-delivery-adapter.interface.js';
import type {
  TenantContextDto,
  ExternalFoodProvider,
  ExternalOrderDto,
  ExternalOrderItemDto,
  ExternalDeliveryAttemptDto,
  ExternalOrderActionResponseDto,
  ExternalChannelConnectionDto,
  ExternalChannelOutletDto,
  ExternalOrdersReportDto,
  AcceptExternalOrderRequestDto,
  RejectExternalOrderRequestDto,
  UpdateExternalOrderStatusRequestDto,
  ConnectFoodDeliveryRequestDto,
  MapFoodDeliveryOutletRequestDto,
  WebhookOrderIngestPayloadDto,
  WebhookStatusEventPayloadDto,
} from '@restaurant-saas/contracts';

const SUPPORTED_PROVIDERS: ExternalFoodProvider[] = [
  'ZOMATO',
  'SWIGGY',
  'UBER_EATS',
  'AGGREGATOR_SANDBOX',
];

@Injectable()
export class ExternalOrdersService {
  private readonly adapters: Map<ExternalFoodProvider, FoodDeliveryProviderAdapter>;

  constructor(private readonly db: DatabaseService) {
    this.adapters = new Map();
    for (const provider of SUPPORTED_PROVIDERS) {
      this.adapters.set(provider, new MarketplaceFoodDeliveryAdapter(provider));
    }
  }

  private resolveProvider(rawProvider: string): ExternalFoodProvider {
    const normalized = rawProvider.trim().toUpperCase() as ExternalFoodProvider;
    if (!SUPPORTED_PROVIDERS.includes(normalized)) {
      throw new BadRequestException(`Unsupported food-delivery provider: ${rawProvider}`);
    }
    return normalized;
  }

  private getAdapter(provider: ExternalFoodProvider): FoodDeliveryProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new BadRequestException(`No adapter registered for ${provider}`);
    }
    return adapter;
  }

  private assertStaffAccess(tenantContext: TenantContextDto, action: 'view' | 'manage') {
    if (tenantContext.actorType === 'PLATFORM_ADMIN') return;
    if (
      tenantContext.roleCodes.includes('OWNER') ||
      tenantContext.roleCodes.includes('MANAGER') ||
      tenantContext.roleCodes.includes('RECEPTIONIST')
    ) {
      return;
    }
    if (action === 'view' && tenantContext.roleCodes.includes('CHEF')) {
      return;
    }
    const required = action === 'view' ? 'orders.view' : 'orders.accept';
    if (!tenantContext.permissions.includes(required)) {
      throw new ForbiddenException('Insufficient permissions for external delivery orders');
    }
  }

  private assertOwnerAccess(tenantContext: TenantContextDto) {
    if (tenantContext.actorType === 'PLATFORM_ADMIN') return;
    if (tenantContext.roleCodes.includes('OWNER') || tenantContext.roleCodes.includes('MANAGER')) {
      return;
    }
    throw new ForbiddenException('Owner or Manager role required for marketplace configuration');
  }

  private async verifyLocationAccess(tenantContext: TenantContextDto, locationId: string) {
    if (tenantContext.actorType === 'PLATFORM_ADMIN') {
      const check = await this.db.query(
        `SELECT id FROM locations WHERE id = $1 AND tenant_id = $2`,
        [locationId, tenantContext.tenantId]
      );
      if (check.rows.length === 0) {
        throw new NotFoundException(`Location ${locationId} not found for tenant`);
      }
      return;
    }

    const locCheck = await this.db.query(
      `SELECT id FROM locations WHERE id = $1 AND tenant_id = $2 AND status = 'ACTIVE'`,
      [locationId, tenantContext.tenantId]
    );
    if (locCheck.rows.length === 0) {
      throw new ForbiddenException('Location access denied');
    }

    if (
      !tenantContext.roleCodes.includes('OWNER') &&
      !tenantContext.roleCodes.includes('MANAGER') &&
      tenantContext.locationId !== locationId
    ) {
      const memberCheck = await this.db.query(
        `SELECT 1 FROM location_memberships WHERE membership_id = $1 AND location_id = $2`,
        [tenantContext.membershipId, locationId]
      );
      if (memberCheck.rows.length === 0) {
        throw new ForbiddenException('You are not assigned to this branch location');
      }
    }
  }

  /**
   * 1. Inbound Order Webhook (FR-EXT-01, FR-EXT-03, TRD 11.4)
   */
  async ingestOrderWebhook(
    rawProvider: string,
    payload: WebhookOrderIngestPayloadDto,
    signatureHeader?: string,
    rawBody?: string
  ): Promise<{ accepted: boolean; duplicate: boolean; internalOrderId?: string; inboxId: string }> {
    const provider = this.resolveProvider(rawProvider);
    const adapter = this.getAdapter(provider);

    if (!payload.eventId || !payload.outletId || !payload.externalOrderId) {
      throw new BadRequestException('eventId, outletId, and externalOrderId are required');
    }

    const bodyText = rawBody || JSON.stringify(payload);
    const payloadHash = crypto.createHash('sha256').update(bodyText).digest('hex');

    // Resolve outlet mapping first to locate tenant + connection webhook secret
    const outletRes = await this.db.query<any>(
      `SELECT o.id as outlet_map_id, o.tenant_id, o.location_id, o.connection_id, o.mapping_status,
              c.webhook_secret_hash, c.status as connection_status
       FROM external_channel_outlets o
       JOIN external_channel_connections c ON c.id = o.connection_id
       WHERE o.provider = $1 AND o.provider_outlet_id = $2
       LIMIT 1`,
      [provider, payload.outletId]
    );

    const outletRow = outletRes.rows[0] || null;
    const secret = outletRow?.webhook_secret_hash || process.env.EXTERNAL_WEBHOOK_SECRET || null;
    const signatureValid = adapter.verifyWebhookSignature(bodyText, signatureHeader, secret);

    // Check duplicate event in durable inbox
    const existingInbox = await this.db.query<{ id: string; processing_status: string }>(
      `SELECT id, processing_status FROM external_webhook_inbox
       WHERE provider = $1 AND provider_event_id = $2`,
      [provider, payload.eventId]
    );

    if (existingInbox.rows.length > 0) {
      await this.db.query(
        `UPDATE external_webhook_inbox SET attempt_count = attempt_count + 1 WHERE id = $1`,
        [existingInbox.rows[0].id]
      );
      const existingOrder = await this.db.query<{ internal_order_id: string }>(
        `SELECT internal_order_id FROM external_order_mappings
         WHERE provider = $1 AND provider_outlet_id = $2 AND external_order_id = $3`,
        [provider, payload.outletId, payload.externalOrderId]
      );
      return {
        accepted: true,
        duplicate: true,
        inboxId: existingInbox.rows[0].id,
        internalOrderId: existingOrder.rows[0]?.internal_order_id,
      };
    }

    // Persist durable inbox entry before processing
    const inboxRes = await this.db.query<{ id: string }>(
      `INSERT INTO external_webhook_inbox
         (provider, provider_event_id, provider_outlet_id, event_type, signature_valid, payload_hash, raw_payload, processing_status)
       VALUES ($1, $2, $3, 'ORDER_CREATED', $4, $5, $6::jsonb, 'RECEIVED')
       RETURNING id`,
      [provider, payload.eventId, payload.outletId, signatureValid, payloadHash, JSON.stringify(payload)]
    );
    const inboxId = inboxRes.rows[0].id;

    if (!signatureValid) {
      await this.db.query(
        `UPDATE external_webhook_inbox SET processing_status = 'FAILED', error_message = 'Invalid webhook signature', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
      throw new UnauthorizedException('Invalid external webhook signature');
    }

    if (!outletRow || outletRow.mapping_status !== 'ACTIVE' || outletRow.connection_status !== 'CONNECTED') {
      await this.db.query(
        `UPDATE external_webhook_inbox SET processing_status = 'FAILED', error_message = 'Unmapped or inactive outlet', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
      throw new NotFoundException(`No active outlet mapping found for ${provider}:${payload.outletId}`);
    }

    const normalized = adapter.normalizeOrderPayload(payload);

    // Check if external order already exists (idempotent order key)
    const dupOrder = await this.db.query<{ internal_order_id: string }>(
      `SELECT internal_order_id FROM external_order_mappings
       WHERE provider = $1 AND provider_outlet_id = $2 AND external_order_id = $3`,
      [provider, normalized.providerOutletId, normalized.externalOrderId]
    );
    if (dupOrder.rows.length > 0) {
      await this.db.query(
        `UPDATE external_webhook_inbox SET processing_status = 'DUPLICATE', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
      return {
        accepted: true,
        duplicate: true,
        inboxId,
        internalOrderId: dupOrder.rows[0].internal_order_id,
      };
    }

    const internalOrderId = await this.db.transaction(async (client) => {
      const orderNumber = `EXT-${normalized.externalOrderCode.slice(-8).toUpperCase()}`;
      const idempotencyKey = `ext:${provider}:${normalized.providerOutletId}:${normalized.externalOrderId}`;

      const orderRes = await client.query<{ id: string }>(
        `INSERT INTO orders (
           tenant_id, location_id, table_session_id, table_id,
           order_number, status, currency,
           subtotal_minor, tax_minor, discount_minor, total_minor,
           idempotency_key, source_channel, fulfilment_type, special_instructions
         ) VALUES (
           $1, $2, NULL, NULL,
           $3, 'PLACED', $4,
           $5, $6, $7, $8,
           $9, $10, $11, $12
         ) RETURNING id`,
        [
          outletRow.tenant_id,
          outletRow.location_id,
          orderNumber,
          normalized.currency,
          normalized.subtotalMinor,
          normalized.taxMinor,
          normalized.discountMinor,
          normalized.totalMinor,
          idempotencyKey,
          provider,
          normalized.fulfilmentType,
          normalized.specialInstructions,
        ]
      );
      const orderId = orderRes.rows[0].id;

      // Insert order items preserving source labels & price snapshots
      for (const item of normalized.items) {
        let internalMenuItemId: string | null = null;
        if (item.providerItemId) {
          const mapRes = await client.query<{ internal_menu_item_id: string | null }>(
            `SELECT internal_menu_item_id FROM external_menu_item_mappings
             WHERE tenant_id = $1 AND location_id = $2 AND provider = $3 AND provider_item_id = $4 AND mapping_status = 'MAPPED'`,
            [outletRow.tenant_id, outletRow.location_id, provider, item.providerItemId]
          );
          internalMenuItemId = mapRes.rows[0]?.internal_menu_item_id || null;
        }

        await client.query(
          `INSERT INTO order_items (
             order_id, item_id, item_name_snapshot,
             unit_price_minor, quantity, subtotal_minor,
             selected_modifiers, notes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
          [
            orderId,
            internalMenuItemId,
            item.name,
            item.unitPriceMinor,
            item.quantity,
            item.lineTotalMinor,
            JSON.stringify(item.modifiers),
            item.specialInstructions,
          ]
        );
      }

      // Insert initial order_status_event
      await client.query(
        `INSERT INTO order_status_events (order_id, from_status, to_status, actor_type, notes)
         VALUES ($1, NULL, 'PLACED', 'SYSTEM', $2)`,
        [orderId, `Ingested from ${provider} (${normalized.externalOrderCode})`]
      );

      // Insert external_order_mappings
      await client.query(
        `INSERT INTO external_order_mappings (
           tenant_id, location_id, internal_order_id, connection_id,
           provider, provider_outlet_id, external_order_id, external_order_code,
           fulfilment_type, source_status, acknowledgement_deadline,
           packaging_charge_minor, delivery_charge_minor, commission_minor,
           provider_discount_minor, net_settlement_minor, provider_payment_mode,
           masked_customer_name, masked_customer_phone, delivery_address_summary,
           raw_payload_ref
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6, $7, $8,
           $9, $10, $11,
           $12, $13, $14,
           $15, $16, $17,
           $18, $19, $20,
           $21
         )`,
        [
          outletRow.tenant_id,
          outletRow.location_id,
          orderId,
          outletRow.connection_id,
          provider,
          normalized.providerOutletId,
          normalized.externalOrderId,
          normalized.externalOrderCode,
          normalized.fulfilmentType,
          normalized.sourceStatus,
          normalized.acknowledgementDeadline,
          normalized.packagingChargeMinor,
          normalized.deliveryChargeMinor,
          normalized.commissionMinor,
          normalized.providerDiscountMinor,
          normalized.netSettlementMinor,
          normalized.providerPaymentMode,
          normalized.maskedCustomerName,
          normalized.maskedCustomerPhone,
          normalized.deliveryAddressSummary,
          inboxId,
        ]
      );

      // Record external_order_events
      await client.query(
        `INSERT INTO external_order_events (
           tenant_id, internal_order_id, provider, provider_event_id,
           event_type, source_status, normalized_status, payload_ref
         ) VALUES ($1, $2, $3, $4, 'ORDER_CREATED', $5, 'PLACED', $6)`,
        [outletRow.tenant_id, orderId, provider, normalized.providerEventId, normalized.sourceStatus, inboxId]
      );

      // Update connection health & inbox status
      await client.query(
        `UPDATE external_channel_connections SET last_event_at = now(), last_health_check_at = now(), last_error = NULL WHERE id = $1`,
        [outletRow.connection_id]
      );
      await client.query(
        `UPDATE external_webhook_inbox SET processing_status = 'PROCESSED', processed_at = now() WHERE id = $1`,
        [inboxId]
      );

      // Create durable notification outbox event
      await client.query(
        `INSERT INTO notification_outbox (tenant_id, location_id, event_type, payload)
         VALUES ($1, $2, 'EXTERNAL_ORDER_PLACED', $3::jsonb)`,
        [
          outletRow.tenant_id,
          outletRow.location_id,
          JSON.stringify({
            orderId,
            provider,
            externalOrderCode: normalized.externalOrderCode,
            itemCount: normalized.items.length,
          }),
        ]
      );

      return orderId;
    });

    return { accepted: true, duplicate: false, inboxId, internalOrderId };
  }

  /**
   * 2. Inbound Status / Cancellation / Rider Webhook (FR-EXT-06)
   */
  async ingestStatusWebhook(
    rawProvider: string,
    payload: WebhookStatusEventPayloadDto,
    signatureHeader?: string,
    rawBody?: string
  ): Promise<{ accepted: boolean; duplicate: boolean; internalOrderId?: string }> {
    const provider = this.resolveProvider(rawProvider);
    const adapter = this.getAdapter(provider);

    if (!payload.eventId || !payload.outletId || !payload.externalOrderId) {
      throw new BadRequestException('eventId, outletId, and externalOrderId are required');
    }

    const dup = await this.db.query<{ id: string }>(
      `SELECT id FROM external_webhook_inbox WHERE provider = $1 AND provider_event_id = $2`,
      [provider, payload.eventId]
    );
    if (dup.rows.length > 0) {
      return { accepted: true, duplicate: true };
    }

    const mappingRes = await this.db.query<any>(
      `SELECT m.internal_order_id, m.tenant_id, m.location_id, o.status as current_status,
              c.webhook_secret_hash, c.id as connection_id
       FROM external_order_mappings m
       JOIN orders o ON o.id = m.internal_order_id
       LEFT JOIN external_channel_connections c ON c.id = m.connection_id
       WHERE m.provider = $1 AND m.provider_outlet_id = $2 AND m.external_order_id = $3`,
      [provider, payload.outletId, payload.externalOrderId]
    );

    const bodyText = rawBody || JSON.stringify(payload);
    const payloadHash = crypto.createHash('sha256').update(bodyText).digest('hex');
    const secret = mappingRes.rows[0]?.webhook_secret_hash || process.env.EXTERNAL_WEBHOOK_SECRET || null;
    const signatureValid = adapter.verifyWebhookSignature(bodyText, signatureHeader, secret);

    const inboxRes = await this.db.query<{ id: string }>(
      `INSERT INTO external_webhook_inbox
         (provider, provider_event_id, provider_outlet_id, event_type, signature_valid, payload_hash, raw_payload, processing_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'RECEIVED')
       RETURNING id`,
      [provider, payload.eventId, payload.outletId, payload.eventType, signatureValid, payloadHash, JSON.stringify(payload)]
    );
    const inboxId = inboxRes.rows[0].id;

    if (!signatureValid) {
      await this.db.query(
        `UPDATE external_webhook_inbox SET processing_status = 'FAILED', error_message = 'Invalid signature', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
      throw new UnauthorizedException('Invalid external webhook signature');
    }

    if (mappingRes.rows.length === 0) {
      await this.db.query(
        `UPDATE external_webhook_inbox SET processing_status = 'FAILED', error_message = 'Order mapping not found', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
      throw new NotFoundException(`External order ${payload.externalOrderId} not found`);
    }

    const row = mappingRes.rows[0];
    const normalized = adapter.normalizeStatusPayload(payload);

    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE external_order_mappings
         SET source_status = $1,
             rider_status = COALESCE($2, rider_status),
             last_synced_at = now(),
             updated_at = now()
         WHERE internal_order_id = $3`,
        [normalized.sourceStatus, normalized.riderStatus, row.internal_order_id]
      );

      if (
        normalized.normalizedInternalStatus &&
        row.current_status !== normalized.normalizedInternalStatus &&
        row.current_status !== 'COMPLETED' &&
        row.current_status !== 'CANCELLED' &&
        row.current_status !== 'REJECTED'
      ) {
        await client.query(
          `UPDATE orders SET status = $1, cancellation_reason = COALESCE($2, cancellation_reason), updated_at = now() WHERE id = $3`,
          [normalized.normalizedInternalStatus, normalized.reason, row.internal_order_id]
        );
        await client.query(
          `INSERT INTO order_status_events (order_id, from_status, to_status, actor_type, notes)
           VALUES ($1, $2, $3, 'SYSTEM', $4)`,
          [
            row.internal_order_id,
            row.current_status,
            normalized.normalizedInternalStatus,
            normalized.reason || `Provider ${provider} event ${normalized.eventType}`,
          ]
        );
      }

      await client.query(
        `INSERT INTO external_order_events (
           tenant_id, internal_order_id, provider, provider_event_id,
           event_type, source_status, normalized_status, payload_ref
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          row.tenant_id,
          row.internal_order_id,
          provider,
          normalized.providerEventId,
          normalized.eventType,
          normalized.sourceStatus,
          normalized.normalizedInternalStatus || row.current_status,
          inboxId,
        ]
      );

      await client.query(
        `UPDATE external_webhook_inbox SET processing_status = 'PROCESSED', processed_at = now() WHERE id = $1`,
        [inboxId]
      );
    });

    return { accepted: true, duplicate: false, internalOrderId: row.internal_order_id };
  }

  /**
   * 3. List Staff External Orders Queue (FR-EXT-01, FR-EXT-03)
   */
  async listStaffExternalOrders(
    tenantContext: TenantContextDto,
    locationId: string,
    filters?: { provider?: string; status?: string }
  ): Promise<ExternalOrderDto[]> {
    this.assertStaffAccess(tenantContext, 'view');
    await this.verifyLocationAccess(tenantContext, locationId);

    let sql = `
      SELECT m.*, o.order_number, o.status as internal_status, o.currency,
             o.subtotal_minor, o.tax_minor, o.discount_minor, o.total_minor,
             o.special_instructions, o.chef_eta_minutes, o.created_at as order_created_at, o.updated_at as order_updated_at
      FROM external_order_mappings m
      JOIN orders o ON o.id = m.internal_order_id
      WHERE m.tenant_id = $1 AND m.location_id = $2
    `;
    const params: any[] = [tenantContext.tenantId, locationId];

    if (filters?.provider && filters.provider !== 'ALL') {
      params.push(filters.provider.toUpperCase());
      sql += ` AND m.provider = $${params.length}`;
    }
    if (filters?.status && filters.status !== 'ALL') {
      params.push(filters.status.toUpperCase());
      sql += ` AND o.status = $${params.length}`;
    }

    sql += ` ORDER BY o.created_at DESC LIMIT 100`;

    const res = await this.db.query<any>(sql, params);
    if (res.rows.length === 0) return [];

    const orderIds = res.rows.map((r: any) => r.internal_order_id);
    const itemsRes = await this.db.query<any>(
      `SELECT * FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY id ASC`,
      [orderIds]
    );
    const attemptsRes = await this.db.query<any>(
      `SELECT DISTINCT ON (internal_order_id) *
       FROM integration_delivery_attempts
       WHERE internal_order_id = ANY($1::uuid[])
       ORDER BY internal_order_id, created_at DESC`,
      [orderIds]
    );

    const itemsByOrder = new Map<string, ExternalOrderItemDto[]>();
    for (const row of itemsRes.rows) {
      const list = itemsByOrder.get(row.order_id) || [];
      list.push({
        id: row.id,
        itemName: row.item_name_snapshot,
        internalMenuItemId: row.item_id,
        mappingStatus: row.item_id ? 'MAPPED' : 'UNMAPPED',
        quantity: row.quantity,
        unitPriceMinor: row.unit_price_minor,
        lineTotalMinor: row.subtotal_minor,
        selectedModifiers: Array.isArray(row.selected_modifiers) ? row.selected_modifiers : [],
        specialInstructions: row.notes,
      });
      itemsByOrder.set(row.order_id, list);
    }

    const attemptByOrder = new Map<string, ExternalDeliveryAttemptDto>();
    for (const a of attemptsRes.rows) {
      attemptByOrder.set(a.internal_order_id, {
        id: a.id,
        action: a.action,
        status: a.status,
        attemptCount: a.attempt_count,
        correlationId: a.correlation_id,
        lastError: a.last_error,
        nextRetryAt: a.next_retry_at ? new Date(a.next_retry_at).toISOString() : null,
        createdAt: new Date(a.created_at).toISOString(),
      });
    }

    return res.rows.map((r: any) => ({
      id: r.internal_order_id,
      orderNumber: r.order_number,
      tenantId: r.tenant_id,
      locationId: r.location_id,
      provider: r.provider,
      providerOutletId: r.provider_outlet_id,
      externalOrderId: r.external_order_id,
      externalOrderCode: r.external_order_code,
      fulfilmentType: r.fulfilment_type,
      internalStatus: r.internal_status,
      sourceStatus: r.source_status,
      acknowledgementDeadline: r.acknowledgement_deadline
        ? new Date(r.acknowledgement_deadline).toISOString()
        : null,
      acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at).toISOString() : null,
      rejectionReason: r.rejection_reason,
      currency: r.currency,
      subtotalMinor: r.subtotal_minor,
      taxMinor: r.tax_minor,
      discountMinor: r.discount_minor,
      packagingChargeMinor: r.packaging_charge_minor,
      deliveryChargeMinor: r.delivery_charge_minor,
      commissionMinor: r.commission_minor,
      providerDiscountMinor: r.provider_discount_minor,
      netSettlementMinor: r.net_settlement_minor,
      totalMinor: r.total_minor,
      providerPaymentMode: r.provider_payment_mode,
      maskedCustomerName: r.masked_customer_name,
      maskedCustomerPhone: r.masked_customer_phone,
      deliveryAddressSummary: r.delivery_address_summary,
      riderStatus: r.rider_status,
      specialInstructions: r.special_instructions,
      chefEtaMinutes: r.chef_eta_minutes,
      items: itemsByOrder.get(r.internal_order_id) || [],
      latestDeliveryAttempt: attemptByOrder.get(r.internal_order_id) || null,
      createdAt: new Date(r.order_created_at).toISOString(),
      updatedAt: new Date(r.order_updated_at).toISOString(),
    }));
  }

  private async getExternalOrderForTenant(tenantContext: TenantContextDto, orderId: string) {
    const res = await this.db.query<any>(
      `SELECT m.*, o.status as internal_status
       FROM external_order_mappings m
       JOIN orders o ON o.id = m.internal_order_id
       WHERE m.internal_order_id = $1 AND m.tenant_id = $2`,
      [orderId, tenantContext.tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException(`External order ${orderId} not found`);
    }
    await this.verifyLocationAccess(tenantContext, res.rows[0].location_id);
    return res.rows[0];
  }

  /**
   * 4. Accept External Order (FR-EXT-02, idempotent)
   */
  async acceptExternalOrder(
    tenantContext: TenantContextDto,
    orderId: string,
    dto: AcceptExternalOrderRequestDto
  ): Promise<ExternalOrderActionResponseDto> {
    this.assertStaffAccess(tenantContext, 'manage');
    const row = await this.getExternalOrderForTenant(tenantContext, orderId);

    const idempotencyKey = dto.idempotencyKey || `accept:${orderId}`;
    const existingAttempt = await this.db.query<any>(
      `SELECT * FROM integration_delivery_attempts
       WHERE tenant_id = $1 AND action = 'ACCEPT' AND idempotency_key = $2`,
      [tenantContext.tenantId, idempotencyKey]
    );

    if (existingAttempt.rows.length > 0 && row.internal_status === 'ACCEPTED') {
      const orders = await this.listStaffExternalOrders(tenantContext, row.location_id);
      const order = orders.find((o) => o.id === orderId)!;
      const a = existingAttempt.rows[0];
      return {
        order,
        deliveryAttempt: {
          id: a.id,
          action: a.action,
          status: a.status,
          attemptCount: a.attempt_count,
          correlationId: a.correlation_id,
          lastError: a.last_error,
          nextRetryAt: a.next_retry_at ? new Date(a.next_retry_at).toISOString() : null,
          createdAt: new Date(a.created_at).toISOString(),
        },
      };
    }

    if (row.internal_status !== 'PLACED') {
      throw new BadRequestException(`Cannot accept order in status ${row.internal_status}`);
    }

    const adapter = this.getAdapter(row.provider);
    const dispatch = await adapter.dispatchAction({
      provider: row.provider,
      externalOrderId: row.external_order_id,
      providerOutletId: row.provider_outlet_id,
      action: 'ACCEPT',
      prepTimeMinutes: dto.prepTimeMinutes,
      idempotencyKey,
    });

    const attemptStatus = dispatch.acknowledged ? 'ACKNOWLEDGED' : 'RETRYING';
    const nextRetry = dispatch.acknowledged ? null : new Date(Date.now() + 30_000);

    const attemptRow = await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE orders
         SET status = 'ACCEPTED',
             chef_eta_minutes = COALESCE($1, chef_eta_minutes),
             updated_at = now()
         WHERE id = $2`,
        [dto.prepTimeMinutes ?? null, orderId]
      );
      await client.query(
        `UPDATE external_order_mappings
         SET acknowledged_at = now(),
             acknowledged_by = $1,
             source_status = 'ACCEPTED',
             last_synced_at = now(),
             updated_at = now()
         WHERE internal_order_id = $2`,
        [tenantContext.actorId, orderId]
      );
      await client.query(
        `INSERT INTO order_status_events (order_id, from_status, to_status, actor_type, actor_id, notes)
         VALUES ($1, 'PLACED', 'ACCEPTED', 'STAFF', $2, $3)`,
        [
          orderId,
          tenantContext.actorId,
          `Accepted external ${row.provider} order`,
        ]
      );

      const ins = await client.query<any>(
        `INSERT INTO integration_delivery_attempts (
           tenant_id, provider, internal_order_id, action, idempotency_key,
           request_ref, response_ref, status, attempt_count, next_retry_at, correlation_id, last_error
         ) VALUES ($1, $2, $3, 'ACCEPT', $4, $5::jsonb, $6::jsonb, $7, 1, $8, $9, $10)
         ON CONFLICT (tenant_id, action, idempotency_key) DO UPDATE
         SET attempt_count = integration_delivery_attempts.attempt_count + 1,
             status = EXCLUDED.status,
             response_ref = EXCLUDED.response_ref,
             next_retry_at = EXCLUDED.next_retry_at,
             last_error = EXCLUDED.last_error,
             updated_at = now()
         RETURNING *`,
        [
          tenantContext.tenantId,
          row.provider,
          orderId,
          idempotencyKey,
          JSON.stringify({ prepTimeMinutes: dto.prepTimeMinutes }),
          JSON.stringify(dispatch.responsePayload),
          attemptStatus,
          nextRetry,
          dispatch.correlationId,
          dispatch.errorMessage || null,
        ]
      );
      return ins.rows[0];
    });

    const orders = await this.listStaffExternalOrders(tenantContext, row.location_id);
    const order = orders.find((o) => o.id === orderId)!;
    return {
      order,
      deliveryAttempt: {
        id: attemptRow.id,
        action: attemptRow.action,
        status: attemptRow.status,
        attemptCount: attemptRow.attempt_count,
        correlationId: attemptRow.correlation_id,
        lastError: attemptRow.last_error,
        nextRetryAt: attemptRow.next_retry_at ? new Date(attemptRow.next_retry_at).toISOString() : null,
        createdAt: new Date(attemptRow.created_at).toISOString(),
      },
    };
  }

  /**
   * 5. Reject External Order (FR-EXT-02, idempotent)
   */
  async rejectExternalOrder(
    tenantContext: TenantContextDto,
    orderId: string,
    dto: RejectExternalOrderRequestDto
  ): Promise<ExternalOrderActionResponseDto> {
    this.assertStaffAccess(tenantContext, 'manage');
    if (!dto.reason || !dto.reason.trim()) {
      throw new BadRequestException('Rejection reason is required');
    }

    const row = await this.getExternalOrderForTenant(tenantContext, orderId);
    const idempotencyKey = dto.idempotencyKey || `reject:${orderId}`;

    if (row.internal_status !== 'PLACED' && row.internal_status !== 'REJECTED') {
      throw new BadRequestException(`Cannot reject order in status ${row.internal_status}`);
    }

    const adapter = this.getAdapter(row.provider);
    const dispatch = await adapter.dispatchAction({
      provider: row.provider,
      externalOrderId: row.external_order_id,
      providerOutletId: row.provider_outlet_id,
      action: 'REJECT',
      reason: dto.reason.trim(),
      idempotencyKey,
    });

    const attemptStatus = dispatch.acknowledged ? 'ACKNOWLEDGED' : 'RETRYING';

    const attemptRow = await this.db.transaction(async (client) => {
      if (row.internal_status === 'PLACED') {
        await client.query(
          `UPDATE orders SET status = 'REJECTED', rejection_reason = $1, updated_at = now() WHERE id = $2`,
          [dto.reason.trim(), orderId]
        );
        await client.query(
          `UPDATE external_order_mappings
           SET acknowledged_at = now(), acknowledged_by = $1, rejection_reason = $2, source_status = 'REJECTED', updated_at = now()
           WHERE internal_order_id = $3`,
          [tenantContext.actorId, dto.reason.trim(), orderId]
        );
        await client.query(
          `INSERT INTO order_status_events (order_id, from_status, to_status, actor_type, actor_id, notes)
           VALUES ($1, 'PLACED', 'REJECTED', 'STAFF', $2, $3)`,
          [orderId, tenantContext.actorId, dto.reason.trim()]
        );
      }

      const ins = await client.query<any>(
        `INSERT INTO integration_delivery_attempts (
           tenant_id, provider, internal_order_id, action, idempotency_key,
           request_ref, response_ref, status, attempt_count, correlation_id, last_error
         ) VALUES ($1, $2, $3, 'REJECT', $4, $5::jsonb, $6::jsonb, $7, 1, $8, $9)
         ON CONFLICT (tenant_id, action, idempotency_key) DO UPDATE
         SET attempt_count = integration_delivery_attempts.attempt_count + 1,
             status = EXCLUDED.status,
             response_ref = EXCLUDED.response_ref,
             last_error = EXCLUDED.last_error,
             updated_at = now()
         RETURNING *`,
        [
          tenantContext.tenantId,
          row.provider,
          orderId,
          idempotencyKey,
          JSON.stringify({ reason: dto.reason.trim() }),
          JSON.stringify(dispatch.responsePayload),
          attemptStatus,
          dispatch.correlationId,
          dispatch.errorMessage || null,
        ]
      );
      return ins.rows[0];
    });

    const orders = await this.listStaffExternalOrders(tenantContext, row.location_id);
    const order = orders.find((o) => o.id === orderId)!;
    return {
      order,
      deliveryAttempt: {
        id: attemptRow.id,
        action: attemptRow.action,
        status: attemptRow.status,
        attemptCount: attemptRow.attempt_count,
        correlationId: attemptRow.correlation_id,
        lastError: attemptRow.last_error,
        nextRetryAt: null,
        createdAt: new Date(attemptRow.created_at).toISOString(),
      },
    };
  }

  /**
   * 6. Update External Order Prep Status & Dispatch to Provider (FR-EXT-05)
   */
  async updateExternalOrderStatus(
    tenantContext: TenantContextDto,
    orderId: string,
    dto: UpdateExternalOrderStatusRequestDto
  ): Promise<ExternalOrderActionResponseDto> {
    this.assertStaffAccess(tenantContext, 'manage');
    const row = await this.getExternalOrderForTenant(tenantContext, orderId);

    const idempotencyKey = dto.idempotencyKey || `status:${orderId}:${dto.status}`;
    const adapter = this.getAdapter(row.provider);
    const dispatch = await adapter.dispatchAction({
      provider: row.provider,
      externalOrderId: row.external_order_id,
      providerOutletId: row.provider_outlet_id,
      action: 'STATUS_UPDATE',
      status: dto.status,
      prepTimeMinutes: dto.etaMinutes,
      idempotencyKey,
    });

    const attemptStatus = dispatch.acknowledged ? 'ACKNOWLEDGED' : 'RETRYING';

    const attemptRow = await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE orders SET status = $1, chef_eta_minutes = COALESCE($2, chef_eta_minutes), updated_at = now() WHERE id = $3`,
        [dto.status, dto.etaMinutes ?? null, orderId]
      );
      await client.query(
        `UPDATE external_order_mappings SET source_status = $1, last_synced_at = now(), updated_at = now() WHERE internal_order_id = $2`,
        [dto.status, orderId]
      );
      await client.query(
        `INSERT INTO order_status_events (order_id, from_status, to_status, actor_type, actor_id, notes)
         VALUES ($1, $2, $3, 'STAFF', $4, $5)`,
        [orderId, row.internal_status, dto.status, tenantContext.actorId, `Updated external order to ${dto.status}`]
      );

      const ins = await client.query<any>(
        `INSERT INTO integration_delivery_attempts (
           tenant_id, provider, internal_order_id, action, idempotency_key,
           request_ref, response_ref, status, attempt_count, correlation_id, last_error
         ) VALUES ($1, $2, $3, 'STATUS_UPDATE', $4, $5::jsonb, $6::jsonb, $7, 1, $8, $9)
         ON CONFLICT (tenant_id, action, idempotency_key) DO UPDATE
         SET attempt_count = integration_delivery_attempts.attempt_count + 1,
             status = EXCLUDED.status,
             response_ref = EXCLUDED.response_ref,
             last_error = EXCLUDED.last_error,
             updated_at = now()
         RETURNING *`,
        [
          tenantContext.tenantId,
          row.provider,
          orderId,
          idempotencyKey,
          JSON.stringify({ status: dto.status, etaMinutes: dto.etaMinutes }),
          JSON.stringify(dispatch.responsePayload),
          attemptStatus,
          dispatch.correlationId,
          dispatch.errorMessage || null,
        ]
      );
      return ins.rows[0];
    });

    const orders = await this.listStaffExternalOrders(tenantContext, row.location_id);
    const order = orders.find((o) => o.id === orderId)!;
    return {
      order,
      deliveryAttempt: {
        id: attemptRow.id,
        action: attemptRow.action,
        status: attemptRow.status,
        attemptCount: attemptRow.attempt_count,
        correlationId: attemptRow.correlation_id,
        lastError: attemptRow.last_error,
        nextRetryAt: null,
        createdAt: new Date(attemptRow.created_at).toISOString(),
      },
    };
  }

  /**
   * 7. Retry Failed Outbound Delivery Attempt (FR-EXT-02, FR-EXT-05)
   */
  async retryDeliveryAttempt(
    tenantContext: TenantContextDto,
    orderId: string,
    attemptId: string
  ): Promise<ExternalDeliveryAttemptDto> {
    this.assertStaffAccess(tenantContext, 'manage');
    const row = await this.getExternalOrderForTenant(tenantContext, orderId);

    const attemptRes = await this.db.query<any>(
      `SELECT * FROM integration_delivery_attempts WHERE id = $1 AND internal_order_id = $2 AND tenant_id = $3`,
      [attemptId, orderId, tenantContext.tenantId]
    );
    if (attemptRes.rows.length === 0) {
      throw new NotFoundException(`Delivery attempt ${attemptId} not found`);
    }

    const attempt = attemptRes.rows[0];
    const adapter = this.getAdapter(row.provider);
    const dispatch = await adapter.dispatchAction({
      provider: row.provider,
      externalOrderId: row.external_order_id,
      providerOutletId: row.provider_outlet_id,
      action: attempt.action,
      status: row.internal_status,
      idempotencyKey: `retry_${attempt.id}_${attempt.attempt_count + 1}`,
    });

    const nextStatus = dispatch.acknowledged
      ? 'ACKNOWLEDGED'
      : attempt.attempt_count + 1 >= 5
      ? 'DEAD_LETTER'
      : 'RETRYING';

    const updated = await this.db.query<any>(
      `UPDATE integration_delivery_attempts
       SET status = $1,
           attempt_count = attempt_count + 1,
           response_ref = $2::jsonb,
           correlation_id = $3,
           last_error = $4,
           next_retry_at = CASE WHEN $1 = 'RETRYING' THEN now() + interval '1 minute' ELSE NULL END,
           updated_at = now()
       WHERE id = $5
       RETURNING *`,
      [nextStatus, JSON.stringify(dispatch.responsePayload), dispatch.correlationId, dispatch.errorMessage || null, attemptId]
    );

    const a = updated.rows[0];
    return {
      id: a.id,
      action: a.action,
      status: a.status,
      attemptCount: a.attempt_count,
      correlationId: a.correlation_id,
      lastError: a.last_error,
      nextRetryAt: a.next_retry_at ? new Date(a.next_retry_at).toISOString() : null,
      createdAt: new Date(a.created_at).toISOString(),
    };
  }

  /**
   * 8. Owner Connections & Outlet Mapping (FR-EXT-07)
   */
  async getOwnerConnections(tenantContext: TenantContextDto): Promise<ExternalChannelConnectionDto[]> {
    this.assertOwnerAccess(tenantContext);

    const connRes = await this.db.query<any>(
      `SELECT * FROM external_channel_connections WHERE tenant_id = $1 ORDER BY created_at ASC`,
      [tenantContext.tenantId]
    );

    const outletsRes = await this.db.query<any>(
      `SELECT o.*, l.name as location_name
       FROM external_channel_outlets o
       JOIN locations l ON l.id = o.location_id
       WHERE o.tenant_id = $1
       ORDER BY o.created_at ASC`,
      [tenantContext.tenantId]
    );

    const outletsByConn = new Map<string, ExternalChannelOutletDto[]>();
    for (const o of outletsRes.rows) {
      const list = outletsByConn.get(o.connection_id) || [];
      list.push({
        id: o.id,
        connectionId: o.connection_id,
        locationId: o.location_id,
        locationName: o.location_name,
        provider: o.provider,
        providerOutletId: o.provider_outlet_id,
        providerOutletName: o.provider_outlet_name,
        mappingStatus: o.mapping_status,
        activatedAt: o.activated_at ? new Date(o.activated_at).toISOString() : null,
      });
      outletsByConn.set(o.connection_id, list);
    }

    return connRes.rows.map((c: any) => ({
      id: c.id,
      tenantId: c.tenant_id,
      provider: c.provider,
      displayName: c.display_name,
      status: c.status,
      credentialSecretRef: c.credential_secret_ref,
      autoAcceptEnabled: c.auto_accept_enabled,
      approvedAt: c.approved_at ? new Date(c.approved_at).toISOString() : null,
      lastHealthCheckAt: c.last_health_check_at ? new Date(c.last_health_check_at).toISOString() : null,
      lastEventAt: c.last_event_at ? new Date(c.last_event_at).toISOString() : null,
      lastError: c.last_error,
      outlets: outletsByConn.get(c.id) || [],
    }));
  }

  async connectProvider(
    tenantContext: TenantContextDto,
    rawProvider: string,
    dto: ConnectFoodDeliveryRequestDto
  ): Promise<ExternalChannelConnectionDto> {
    this.assertOwnerAccess(tenantContext);
    const provider = this.resolveProvider(rawProvider);

    const displayName = dto.displayName?.trim() || `${provider} Marketplace`;
    const secretRef = dto.credentialSecretRef?.trim() || `vault://tenants/${tenantContext.tenantId}/${provider.toLowerCase()}`;
    const webhookSecret = dto.webhookSecret?.trim() || null;

    const res = await this.db.query<any>(
      `INSERT INTO external_channel_connections (
         tenant_id, provider, display_name, status, credential_secret_ref, webhook_secret_hash,
         auto_accept_enabled, approved_at, last_health_check_at, created_by
       ) VALUES ($1, $2, $3, 'CONNECTED', $4, $5, $6, now(), now(), $7)
       ON CONFLICT (tenant_id, provider) DO UPDATE
       SET display_name = EXCLUDED.display_name,
           status = 'CONNECTED',
           credential_secret_ref = EXCLUDED.credential_secret_ref,
           webhook_secret_hash = COALESCE(EXCLUDED.webhook_secret_hash, external_channel_connections.webhook_secret_hash),
           auto_accept_enabled = EXCLUDED.auto_accept_enabled,
           last_health_check_at = now(),
           updated_at = now()
       RETURNING *`,
      [
        tenantContext.tenantId,
        provider,
        displayName,
        secretRef,
        webhookSecret,
        Boolean(dto.autoAcceptEnabled),
        tenantContext.actorId,
      ]
    );

    const connections = await this.getOwnerConnections(tenantContext);
    return connections.find((c) => c.id === res.rows[0].id)!;
  }

  async mapOutlet(
    tenantContext: TenantContextDto,
    providerOutletId: string,
    dto: MapFoodDeliveryOutletRequestDto
  ): Promise<ExternalChannelOutletDto> {
    this.assertOwnerAccess(tenantContext);
    const provider = this.resolveProvider(dto.provider);
    await this.verifyLocationAccess(tenantContext, dto.locationId);

    // Ensure connection exists for this tenant & provider
    let connRes = await this.db.query<{ id: string }>(
      `SELECT id FROM external_channel_connections WHERE tenant_id = $1 AND provider = $2`,
      [tenantContext.tenantId, provider]
    );
    if (connRes.rows.length === 0) {
      await this.connectProvider(tenantContext, provider, {});
      connRes = await this.db.query<{ id: string }>(
        `SELECT id FROM external_channel_connections WHERE tenant_id = $1 AND provider = $2`,
        [tenantContext.tenantId, provider]
      );
    }

    const connectionId = connRes.rows[0].id;
    const mappingStatus = dto.mappingStatus || 'ACTIVE';

    const res = await this.db.query<any>(
      `INSERT INTO external_channel_outlets (
         connection_id, tenant_id, location_id, provider, provider_outlet_id, provider_outlet_name, mapping_status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (provider, provider_outlet_id) DO UPDATE
       SET location_id = EXCLUDED.location_id,
           provider_outlet_name = COALESCE(EXCLUDED.provider_outlet_name, external_channel_outlets.provider_outlet_name),
           mapping_status = EXCLUDED.mapping_status,
           updated_at = now()
       WHERE external_channel_outlets.tenant_id = $2
       RETURNING *`,
      [
        connectionId,
        tenantContext.tenantId,
        dto.locationId,
        provider,
        providerOutletId.trim(),
        dto.providerOutletName?.trim() || null,
        mappingStatus,
      ]
    );

    if (res.rows.length === 0) {
      throw new ForbiddenException('Provider outlet ID is already mapped to another tenant');
    }

    const o = res.rows[0];
    return {
      id: o.id,
      connectionId: o.connection_id,
      locationId: o.location_id,
      provider: o.provider,
      providerOutletId: o.provider_outlet_id,
      providerOutletName: o.provider_outlet_name,
      mappingStatus: o.mapping_status,
      activatedAt: o.activated_at ? new Date(o.activated_at).toISOString() : null,
    };
  }

  /**
   * 9. Separate Marketplace Settlement Report (FR-EXT-10)
   */
  async getExternalOrdersReport(
    tenantContext: TenantContextDto,
    fromDate?: string,
    toDate?: string,
    locationId?: string
  ): Promise<ExternalOrdersReportDto> {
    this.assertOwnerAccess(tenantContext);

    const from = fromDate || new Date(Date.now() - 30 * 86400_000).toISOString().split('T')[0];
    const to = toDate || new Date().toISOString().split('T')[0];

    let sql = `
      SELECT m.provider, m.location_id, l.name as location_name,
             COUNT(*)::int as order_count,
             COALESCE(SUM(o.total_minor), 0)::int as gross_total_minor,
             COALESCE(SUM(m.packaging_charge_minor), 0)::int as packaging_charge_minor,
             COALESCE(SUM(m.delivery_charge_minor), 0)::int as delivery_charge_minor,
             COALESCE(SUM(m.provider_discount_minor), 0)::int as provider_discount_minor,
             COALESCE(SUM(m.commission_minor), 0)::int as commission_minor,
             COALESCE(SUM(m.net_settlement_minor), 0)::int as net_settlement_minor
      FROM external_order_mappings m
      JOIN orders o ON o.id = m.internal_order_id
      JOIN locations l ON l.id = m.location_id
      WHERE m.tenant_id = $1
        AND o.created_at::date >= $2::date
        AND o.created_at::date <= $3::date
        AND o.status NOT IN ('REJECTED', 'CANCELLED')
    `;
    const params: any[] = [tenantContext.tenantId, from, to];
    if (locationId) {
      params.push(locationId);
      sql += ` AND m.location_id = $${params.length}`;
    }
    sql += ` GROUP BY m.provider, m.location_id, l.name ORDER BY gross_total_minor DESC`;

    const res = await this.db.query<any>(sql, params);

    const rows = res.rows.map((r: any) => ({
      provider: r.provider,
      locationId: r.location_id,
      locationName: r.location_name,
      orderCount: r.order_count,
      grossTotalMinor: r.gross_total_minor,
      packagingChargeMinor: r.packaging_charge_minor,
      deliveryChargeMinor: r.delivery_charge_minor,
      providerDiscountMinor: r.provider_discount_minor,
      commissionMinor: r.commission_minor,
      netSettlementMinor: r.net_settlement_minor,
    }));

    return {
      fromDate: from,
      toDate: to,
      currency: 'INR',
      totalOrders: rows.reduce((s, r) => s + r.orderCount, 0),
      totalGrossMinor: rows.reduce((s, r) => s + r.grossTotalMinor, 0),
      totalCommissionMinor: rows.reduce((s, r) => s + r.commissionMinor, 0),
      totalNetSettlementMinor: rows.reduce((s, r) => s + r.netSettlementMinor, 0),
      rows,
    };
  }

  /**
   * 10. Sandbox Order Simulator for local/browser testing (uses canonical webhook ingestion)
   */
  async simulateSandboxOrder(
    tenantContext: TenantContextDto,
    locationId: string,
    providerRaw?: string
  ) {
    this.assertStaffAccess(tenantContext, 'manage');
    await this.verifyLocationAccess(tenantContext, locationId);

    const provider = providerRaw ? this.resolveProvider(providerRaw) : 'AGGREGATOR_SANDBOX';
    const sandboxOutletId = `SANDBOX-${locationId.slice(0, 8).toUpperCase()}`;

    // Ensure sandbox connection & outlet mapping exist for this location
    let connRes = await this.db.query<{ id: string; webhook_secret_hash: string | null }>(
      `SELECT id, webhook_secret_hash FROM external_channel_connections WHERE tenant_id = $1 AND provider = $2`,
      [tenantContext.tenantId, provider]
    );
    if (connRes.rows.length === 0) {
      await this.db.query(
        `INSERT INTO external_channel_connections (tenant_id, provider, display_name, status, approved_at, created_by)
         VALUES ($1, $2, $3, 'CONNECTED', now(), $4)
         ON CONFLICT (tenant_id, provider) DO NOTHING`,
        [tenantContext.tenantId, provider, `${provider} Sandbox`, tenantContext.actorId]
      );
      connRes = await this.db.query<{ id: string; webhook_secret_hash: string | null }>(
        `SELECT id, webhook_secret_hash FROM external_channel_connections WHERE tenant_id = $1 AND provider = $2`,
        [tenantContext.tenantId, provider]
      );
    }

    await this.db.query(
      `INSERT INTO external_channel_outlets (connection_id, tenant_id, location_id, provider, provider_outlet_id, provider_outlet_name, mapping_status)
       VALUES ($1, $2, $3, $4, $5, 'Sandbox Branch Outlet', 'ACTIVE')
       ON CONFLICT (provider, provider_outlet_id) DO NOTHING`,
      [connRes.rows[0].id, tenantContext.tenantId, locationId, provider, sandboxOutletId]
    );

    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const payload: WebhookOrderIngestPayloadDto = {
      eventId: `evt_${Date.now()}_${suffix}`,
      outletId: sandboxOutletId,
      externalOrderId: `ord_${suffix}`,
      externalOrderCode: `${provider.slice(0, 3)}-${suffix}`,
      fulfilmentType: 'DELIVERY',
      sourceStatus: 'PLACED',
      acknowledgementDeadlineSeconds: 180,
      currency: 'INR',
      subtotalMinor: 54000,
      taxMinor: 2700,
      packagingChargeMinor: 2000,
      deliveryChargeMinor: 3500,
      commissionMinor: 9500,
      providerDiscountMinor: 0,
      totalMinor: 62200,
      paymentMode: 'PREPAID',
      customerName: 'A. Sharma',
      customerPhone: '+91-98XXXX1042',
      deliveryAddress: 'Sector 18, Block B (3.2 km)',
      specialInstructions: 'Pack cutlery separately',
      items: [
        {
          providerItemId: 'ext_item_1',
          name: 'Paneer Tikka Bowl',
          quantity: 1,
          unitPriceMinor: 32000,
          modifiers: [{ name: 'Extra Mint Chutney', priceDeltaMinor: 2000 }],
        },
        {
          providerItemId: 'ext_item_2',
          name: 'Garlic Naan (2 pcs)',
          quantity: 1,
          unitPriceMinor: 20000,
        },
      ],
    };

    const rawBody = JSON.stringify(payload);
    const secret = connRes.rows[0].webhook_secret_hash || process.env.EXTERNAL_WEBHOOK_SECRET || null;
    const signature = secret
      ? crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
      : undefined;

    return this.ingestOrderWebhook(provider, payload, signature, rawBody);
  }
}
