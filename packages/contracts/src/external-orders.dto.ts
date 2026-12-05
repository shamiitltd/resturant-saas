export type ExternalFoodProvider =
  | 'ZOMATO'
  | 'SWIGGY'
  | 'UBER_EATS'
  | 'AGGREGATOR_SANDBOX';

export type ExternalFulfilmentType = 'DELIVERY' | 'PICKUP' | 'OTHER';

export type ExternalConnectionStatus =
  | 'CONNECTED'
  | 'PENDING_APPROVAL'
  | 'DISCONNECTED'
  | 'ERROR';

export type ExternalDeliveryAttemptStatus =
  | 'PENDING'
  | 'ACKNOWLEDGED'
  | 'RETRYING'
  | 'DEAD_LETTER';

export interface ExternalOrderItemDto {
  id: string;
  itemName: string;
  providerItemId?: string | null;
  internalMenuItemId?: string | null;
  mappingStatus?: 'MAPPED' | 'UNMAPPED';
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  selectedModifiers: Array<{
    name: string;
    priceDeltaMinor: number;
  }>;
  specialInstructions?: string | null;
}

export interface ExternalDeliveryAttemptDto {
  id: string;
  action: 'ACCEPT' | 'REJECT' | 'STATUS_UPDATE';
  status: ExternalDeliveryAttemptStatus;
  attemptCount: number;
  correlationId?: string | null;
  lastError?: string | null;
  nextRetryAt?: string | null;
  createdAt: string;
}

export interface ExternalOrderDto {
  id: string; // internal order UUID
  orderNumber: string;
  tenantId: string;
  locationId: string;
  provider: ExternalFoodProvider;
  providerOutletId: string;
  externalOrderId: string;
  externalOrderCode: string;
  fulfilmentType: ExternalFulfilmentType;
  internalStatus: string;
  sourceStatus: string;
  acknowledgementDeadline?: string | null;
  acknowledgedAt?: string | null;
  rejectionReason?: string | null;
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
  maskedCustomerName?: string | null;
  maskedCustomerPhone?: string | null;
  deliveryAddressSummary?: string | null;
  riderStatus?: string | null;
  specialInstructions?: string | null;
  chefEtaMinutes?: number | null;
  items: ExternalOrderItemDto[];
  latestDeliveryAttempt?: ExternalDeliveryAttemptDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface AcceptExternalOrderRequestDto {
  idempotencyKey?: string;
  prepTimeMinutes?: number;
}

export interface RejectExternalOrderRequestDto {
  idempotencyKey?: string;
  reason: string;
}

export interface UpdateExternalOrderStatusRequestDto {
  idempotencyKey?: string;
  status: 'PREPARING' | 'READY' | 'SERVED' | 'COMPLETED';
  etaMinutes?: number;
}

export interface ExternalOrderActionResponseDto {
  order: ExternalOrderDto;
  deliveryAttempt: ExternalDeliveryAttemptDto;
}

export interface ExternalChannelOutletDto {
  id: string;
  connectionId: string;
  locationId: string;
  locationName?: string;
  provider: ExternalFoodProvider;
  providerOutletId: string;
  providerOutletName?: string | null;
  mappingStatus: 'ACTIVE' | 'INACTIVE' | 'PENDING';
  activatedAt?: string | null;
}

export interface ExternalChannelConnectionDto {
  id: string;
  tenantId: string;
  provider: ExternalFoodProvider;
  displayName: string;
  status: ExternalConnectionStatus;
  credentialSecretRef?: string | null;
  autoAcceptEnabled: boolean;
  approvedAt?: string | null;
  lastHealthCheckAt?: string | null;
  lastEventAt?: string | null;
  lastError?: string | null;
  outlets: ExternalChannelOutletDto[];
}

export interface ConnectFoodDeliveryRequestDto {
  displayName?: string;
  credentialSecretRef?: string;
  webhookSecret?: string;
  autoAcceptEnabled?: boolean;
}

export interface MapFoodDeliveryOutletRequestDto {
  provider: ExternalFoodProvider;
  locationId: string;
  providerOutletName?: string;
  mappingStatus?: 'ACTIVE' | 'INACTIVE';
}

export interface ExternalOrdersReportRowDto {
  provider: ExternalFoodProvider;
  locationId: string;
  locationName?: string;
  orderCount: number;
  grossTotalMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  providerDiscountMinor: number;
  commissionMinor: number;
  netSettlementMinor: number;
}

export interface ExternalOrdersReportDto {
  fromDate: string;
  toDate: string;
  currency: string;
  totalOrders: number;
  totalGrossMinor: number;
  totalCommissionMinor: number;
  totalNetSettlementMinor: number;
  rows: ExternalOrdersReportRowDto[];
}

export interface WebhookOrderIngestPayloadDto {
  eventId: string;
  outletId: string;
  externalOrderId: string;
  externalOrderCode?: string;
  fulfilmentType?: ExternalFulfilmentType;
  sourceStatus?: string;
  acknowledgementDeadlineSeconds?: number;
  currency?: string;
  subtotalMinor: number;
  taxMinor?: number;
  discountMinor?: number;
  packagingChargeMinor?: number;
  deliveryChargeMinor?: number;
  commissionMinor?: number;
  providerDiscountMinor?: number;
  totalMinor: number;
  paymentMode?: 'PREPAID' | 'COD';
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  specialInstructions?: string;
  items: Array<{
    providerItemId?: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    modifiers?: Array<{ name: string; priceDeltaMinor?: number }>;
    specialInstructions?: string;
  }>;
}

export interface WebhookStatusEventPayloadDto {
  eventId: string;
  outletId: string;
  externalOrderId: string;
  eventType: 'CANCELLED' | 'TIMEOUT' | 'RIDER_ASSIGNED' | 'RIDER_ARRIVED' | 'PICKED_UP' | 'DELIVERED';
  sourceStatus: string;
  riderStatus?: string;
  reason?: string;
}
