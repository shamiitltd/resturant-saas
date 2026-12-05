import crypto from 'node:crypto';
import type {
  ExternalFoodProvider,
  WebhookOrderIngestPayloadDto,
  WebhookStatusEventPayloadDto,
} from '@restaurant-saas/contracts';
import type {
  FoodDeliveryProviderAdapter,
  NormalizedExternalOrder,
  NormalizedExternalStatusEvent,
  OutboundDispatchInput,
  OutboundDispatchResult,
} from './food-delivery-adapter.interface.js';

const DEFAULT_ACK_DEADLINE_SECONDS = 180; // 3 minutes default marketplace SLA

export class MarketplaceFoodDeliveryAdapter implements FoodDeliveryProviderAdapter {
  constructor(public readonly provider: ExternalFoodProvider) {}

  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | undefined,
    secret: string | null
  ): boolean {
    if (!secret) {
      // Sandbox allows unsigned requests only when no secret is configured
      return this.provider === 'AGGREGATOR_SANDBOX';
    }
    if (!signatureHeader) {
      return false;
    }

    const normalizedSig = signatureHeader.replace(/^sha256=/i, '').trim();
    const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    const a = Buffer.from(normalizedSig, 'utf8');
    const b = Buffer.from(expectedHex, 'utf8');
    if (a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  }

  normalizeOrderPayload(payload: WebhookOrderIngestPayloadDto): NormalizedExternalOrder {
    const deadlineSeconds =
      payload.acknowledgementDeadlineSeconds && payload.acknowledgementDeadlineSeconds > 0
        ? payload.acknowledgementDeadlineSeconds
        : DEFAULT_ACK_DEADLINE_SECONDS;

    const packaging = payload.packagingChargeMinor ?? 0;
    const delivery = payload.deliveryChargeMinor ?? 0;
    const commission = payload.commissionMinor ?? 0;
    const providerDiscount = payload.providerDiscountMinor ?? 0;
    const tax = payload.taxMinor ?? 0;
    const discount = payload.discountMinor ?? 0;
    const netSettlement = Math.max(0, payload.totalMinor - commission - providerDiscount);

    return {
      provider: this.provider,
      providerEventId: payload.eventId,
      providerOutletId: payload.outletId,
      externalOrderId: payload.externalOrderId,
      externalOrderCode: payload.externalOrderCode || payload.externalOrderId,
      fulfilmentType: payload.fulfilmentType || 'DELIVERY',
      sourceStatus: payload.sourceStatus || 'PLACED',
      acknowledgementDeadline: new Date(Date.now() + deadlineSeconds * 1000),
      currency: (payload.currency || 'INR').toUpperCase(),
      subtotalMinor: payload.subtotalMinor,
      taxMinor: tax,
      discountMinor: discount,
      packagingChargeMinor: packaging,
      deliveryChargeMinor: delivery,
      commissionMinor: commission,
      providerDiscountMinor: providerDiscount,
      netSettlementMinor: netSettlement,
      totalMinor: payload.totalMinor,
      providerPaymentMode: payload.paymentMode || 'PREPAID',
      maskedCustomerName: payload.customerName ? payload.customerName.slice(0, 120) : null,
      maskedCustomerPhone: payload.customerPhone ? payload.customerPhone.slice(0, 40) : null,
      deliveryAddressSummary: payload.deliveryAddress
        ? payload.deliveryAddress.slice(0, 500)
        : null,
      specialInstructions: payload.specialInstructions
        ? payload.specialInstructions.slice(0, 500)
        : null,
      items: (payload.items || []).map((item) => {
        const modifiers = (item.modifiers || []).map((m) => ({
          name: m.name,
          priceDeltaMinor: m.priceDeltaMinor ?? 0,
        }));
        const modTotal = modifiers.reduce((s, m) => s + m.priceDeltaMinor, 0);
        const lineTotalMinor = (item.unitPriceMinor + modTotal) * item.quantity;
        return {
          providerItemId: item.providerItemId || null,
          name: item.name,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
          lineTotalMinor,
          modifiers,
          specialInstructions: item.specialInstructions || null,
        };
      }),
    };
  }

  normalizeStatusPayload(payload: WebhookStatusEventPayloadDto): NormalizedExternalStatusEvent {
    let normalizedInternalStatus: string | null = null;
    if (payload.eventType === 'CANCELLED' || payload.eventType === 'TIMEOUT') {
      normalizedInternalStatus = 'CANCELLED';
    } else if (payload.eventType === 'PICKED_UP' || payload.eventType === 'DELIVERED') {
      normalizedInternalStatus = 'COMPLETED';
    }

    return {
      provider: this.provider,
      providerEventId: payload.eventId,
      providerOutletId: payload.outletId,
      externalOrderId: payload.externalOrderId,
      eventType: payload.eventType,
      sourceStatus: payload.sourceStatus,
      normalizedInternalStatus,
      riderStatus: payload.riderStatus || payload.eventType,
      reason: payload.reason || null,
    };
  }

  async dispatchAction(input: OutboundDispatchInput): Promise<OutboundDispatchResult> {
    const correlationId = `${input.provider.toLowerCase()}_${input.action.toLowerCase()}_${crypto
      .randomBytes(6)
      .toString('hex')}`;

    // Deterministic failure hook for testing retry & dead-letter flows
    if (input.idempotencyKey.startsWith('SIMULATE_FAIL_')) {
      return {
        acknowledged: false,
        correlationId,
        responsePayload: { simulatedFailure: true, action: input.action },
        errorMessage: `Provider ${input.provider} timed out acknowledging ${input.action}`,
      };
    }

    return {
      acknowledged: true,
      correlationId,
      responsePayload: {
        provider: input.provider,
        externalOrderId: input.externalOrderId,
        action: input.action,
        status: input.status || input.action,
        acknowledgedAt: new Date().toISOString(),
      },
    };
  }
}
