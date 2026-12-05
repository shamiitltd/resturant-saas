import type {
  ExternalFoodProvider,
  ExternalFulfilmentType,
  WebhookOrderIngestPayloadDto,
  WebhookStatusEventPayloadDto,
} from '@restaurant-saas/contracts';

export interface NormalizedExternalOrderItem {
  providerItemId: string | null;
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  modifiers: Array<{ name: string; priceDeltaMinor: number }>;
  specialInstructions: string | null;
}

export interface NormalizedExternalOrder {
  provider: ExternalFoodProvider;
  providerEventId: string;
  providerOutletId: string;
  externalOrderId: string;
  externalOrderCode: string;
  fulfilmentType: ExternalFulfilmentType;
  sourceStatus: string;
  acknowledgementDeadline: Date;
  currency: string;
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  commissionMinor: number;
  providerDiscountMinor: number;
  netSettlementMinor: number;
  totalMinor: number;
  providerPaymentMode: 'PREPAID' | 'COD';
  maskedCustomerName: string | null;
  maskedCustomerPhone: string | null;
  deliveryAddressSummary: string | null;
  specialInstructions: string | null;
  items: NormalizedExternalOrderItem[];
}

export interface NormalizedExternalStatusEvent {
  provider: ExternalFoodProvider;
  providerEventId: string;
  providerOutletId: string;
  externalOrderId: string;
  eventType: string;
  sourceStatus: string;
  normalizedInternalStatus: string | null;
  riderStatus: string | null;
  reason: string | null;
}

export interface OutboundDispatchInput {
  provider: ExternalFoodProvider;
  externalOrderId: string;
  providerOutletId: string;
  action: 'ACCEPT' | 'REJECT' | 'STATUS_UPDATE';
  status?: string;
  prepTimeMinutes?: number;
  reason?: string;
  idempotencyKey: string;
}

export interface OutboundDispatchResult {
  acknowledged: boolean;
  correlationId: string;
  responsePayload: Record<string, unknown>;
  errorMessage?: string;
}

export interface FoodDeliveryProviderAdapter {
  readonly provider: ExternalFoodProvider;
  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | undefined,
    secret: string | null
  ): boolean;
  normalizeOrderPayload(payload: WebhookOrderIngestPayloadDto): NormalizedExternalOrder;
  normalizeStatusPayload(payload: WebhookStatusEventPayloadDto): NormalizedExternalStatusEvent;
  dispatchAction(input: OutboundDispatchInput): Promise<OutboundDispatchResult>;
}
