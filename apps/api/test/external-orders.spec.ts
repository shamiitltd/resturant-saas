import crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ExternalOrdersService } from '../src/modules/external-orders/external-orders.service.js';
import { MarketplaceFoodDeliveryAdapter } from '../src/modules/external-orders/adapters/marketplace.adapter.js';
import type { TenantContextDto } from '@restaurant-saas/contracts';

describe('ExternalOrdersService - Phase J Food-Delivery Queue & Integration', () => {
  let service: ExternalOrdersService;
  let mockDb: any;
  let mockClient: any;

  const TENANT_A = '11111111-1111-1111-1111-111111111111';
  const TENANT_B = '99999999-9999-9999-9999-999999999999';
  const LOC_A = '22222222-2222-2222-2222-222222222222';
  const ORDER_1 = '33333333-3333-3333-3333-333333333333';
  const CONN_1 = '44444444-4444-4444-4444-444444444444';

  const staffCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A,
    actorType: 'TENANT_USER',
    actorId: 'reception-1',
    membershipId: 'mem-rec',
    roleCodes: ['RECEPTIONIST'],
    permissions: ['orders.view', 'orders.accept'],
    requestId: 'req-1',
  };

  const tenantBCtx: TenantContextDto = {
    tenantId: TENANT_B,
    locationId: LOC_A,
    actorType: 'TENANT_USER',
    actorId: 'owner-b',
    membershipId: 'mem-b',
    roleCodes: ['OWNER'],
    permissions: [],
    requestId: 'req-2',
  };

  const waiterCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A,
    actorType: 'TENANT_USER',
    actorId: 'waiter-1',
    membershipId: 'mem-w',
    roleCodes: ['WAITER'],
    permissions: [],
    requestId: 'req-3',
  };

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
    };
    mockDb = {
      query: jest.fn(),
      transaction: jest.fn(async (cb: (client: any) => Promise<any>) => cb(mockClient)),
    };
    service = new ExternalOrdersService(mockDb);
  });

  describe('MarketplaceFoodDeliveryAdapter', () => {
    it('verifies HMAC-SHA256 webhook signatures using timing-safe comparison', () => {
      const adapter = new MarketplaceFoodDeliveryAdapter('ZOMATO');
      const body = JSON.stringify({ eventId: 'e1' });
      const secret = 'test-secret-123';
      const validSig = crypto.createHmac('sha256', secret).update(body).digest('hex');

      expect(adapter.verifyWebhookSignature(body, validSig, secret)).toBe(true);
      expect(adapter.verifyWebhookSignature(body, `sha256=${validSig}`, secret)).toBe(true);
      expect(adapter.verifyWebhookSignature(body, 'invalid-sig', secret)).toBe(false);
      expect(adapter.verifyWebhookSignature(body, undefined, secret)).toBe(false);
    });

    it('normalizes order financials and net settlement in minor units', () => {
      const adapter = new MarketplaceFoodDeliveryAdapter('SWIGGY');
      const normalized = adapter.normalizeOrderPayload({
        eventId: 'evt-1',
        outletId: 'SWG-101',
        externalOrderId: 'ORD-9001',
        subtotalMinor: 50000,
        taxMinor: 2500,
        packagingChargeMinor: 1500,
        deliveryChargeMinor: 3000,
        commissionMinor: 8000,
        providerDiscountMinor: 2000,
        totalMinor: 57000,
        items: [{ name: 'Butter Chicken', quantity: 1, unitPriceMinor: 50000 }],
      });

      expect(normalized.netSettlementMinor).toBe(47000); // 57000 - 8000 - 2000
      expect(normalized.fulfilmentType).toBe('DELIVERY');
      expect(normalized.items[0].lineTotalMinor).toBe(50000);
    });
  });

  describe('Webhook Ingestion & Deduplication', () => {
    const samplePayload = {
      eventId: 'evt-zomato-1',
      outletId: 'ZOM-OUT-1',
      externalOrderId: 'Z-8841',
      subtotalMinor: 40000,
      commissionMinor: 6000,
      totalMinor: 42000,
      items: [{ providerItemId: 'p-1', name: 'Masala Dosa', quantity: 2, unitPriceMinor: 20000 }],
    };

    it('rejects webhook with invalid HMAC signature and marks inbox FAILED', async () => {
      mockDb.query
        .mockResolvedValueOnce({
          rows: [
            {
              outlet_map_id: 'om-1',
              tenant_id: TENANT_A,
              location_id: LOC_A,
              connection_id: CONN_1,
              mapping_status: 'ACTIVE',
              webhook_secret_hash: 'super-secret',
              connection_status: 'CONNECTED',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // no duplicate inbox
        .mockResolvedValueOnce({ rows: [{ id: 'inbox-1' }] }) // insert inbox
        .mockResolvedValueOnce({ rows: [] }); // update inbox FAILED

      await expect(
        service.ingestOrderWebhook('ZOMATO', samplePayload, 'bad-signature', JSON.stringify(samplePayload))
      ).rejects.toThrow(UnauthorizedException);
    });

    it('returns duplicate=true when provider eventId was already received', async () => {
      const rawBody = JSON.stringify(samplePayload);
      const validSig = crypto.createHmac('sha256', 'super-secret').update(rawBody).digest('hex');

      mockDb.query
        .mockResolvedValueOnce({
          rows: [
            {
              outlet_map_id: 'om-1',
              tenant_id: TENANT_A,
              location_id: LOC_A,
              connection_id: CONN_1,
              mapping_status: 'ACTIVE',
              webhook_secret_hash: 'super-secret',
              connection_status: 'CONNECTED',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: 'inbox-1', processing_status: 'PROCESSED' }] })
        .mockResolvedValueOnce({ rows: [] }) // increment attempt_count
        .mockResolvedValueOnce({ rows: [{ internal_order_id: ORDER_1 }] });

      const result = await service.ingestOrderWebhook('ZOMATO', samplePayload, validSig, rawBody);
      expect(result.duplicate).toBe(true);
      expect(result.internalOrderId).toBe(ORDER_1);
    });

    it('ingests valid signed webhook into canonical orders without table session', async () => {
      const rawBody = JSON.stringify(samplePayload);
      const validSig = crypto.createHmac('sha256', 'super-secret').update(rawBody).digest('hex');

      mockDb.query
        .mockResolvedValueOnce({
          rows: [
            {
              outlet_map_id: 'om-1',
              tenant_id: TENANT_A,
              location_id: LOC_A,
              connection_id: CONN_1,
              mapping_status: 'ACTIVE',
              webhook_secret_hash: 'super-secret',
              connection_status: 'CONNECTED',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // no duplicate inbox
        .mockResolvedValueOnce({ rows: [{ id: 'inbox-1' }] }) // insert inbox
        .mockResolvedValueOnce({ rows: [] }); // no duplicate order mapping

      mockClient.query
        .mockResolvedValueOnce({ rows: [{ id: ORDER_1 }] }) // insert orders
        .mockResolvedValueOnce({ rows: [] }) // menu mapping lookup (unmapped)
        .mockResolvedValueOnce({ rows: [] }) // insert order_items
        .mockResolvedValueOnce({ rows: [] }) // insert order_status_events
        .mockResolvedValueOnce({ rows: [] }) // insert external_order_mappings
        .mockResolvedValueOnce({ rows: [] }) // insert external_order_events
        .mockResolvedValueOnce({ rows: [] }) // update connection health
        .mockResolvedValueOnce({ rows: [] }) // update inbox PROCESSED
        .mockResolvedValueOnce({ rows: [] }); // insert notification

      const result = await service.ingestOrderWebhook('ZOMATO', samplePayload, validSig, rawBody);
      expect(result.accepted).toBe(true);
      expect(result.duplicate).toBe(false);
      expect(result.internalOrderId).toBe(ORDER_1);
    });
  });

  describe('Authorization & Cross-Tenant Isolation', () => {
    it('denies waiter role from viewing or managing external delivery queue', async () => {
      await expect(service.listStaffExternalOrders(waiterCtx, LOC_A)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('denies cross-tenant access when Tenant B requests Tenant A external order', async () => {
      mockDb.query.mockResolvedValueOnce({ rows: [] }); // getExternalOrderForTenant scoped by tenant_id
      await expect(service.acceptExternalOrder(tenantBCtx, ORDER_1, {})).rejects.toThrow(
        NotFoundException
      );
    });

    it('requires a rejection reason when rejecting an external order', async () => {
      await expect(
        service.rejectExternalOrder(staffCtx, ORDER_1, { reason: '   ' })
      ).rejects.toThrow(BadRequestException);
    });
  });
});
