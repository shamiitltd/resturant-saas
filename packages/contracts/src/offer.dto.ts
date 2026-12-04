export type OfferType = 'PERCENTAGE' | 'FLAT';

export type OfferLifecycleStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';

export interface OwnerOfferDto {
  id: string;
  tenantId: string;
  locationId: string | null;
  locationName: string | null;
  name: string;
  description: string | null;
  code: string | null;
  offerType: OfferType;
  discountValue: number;
  maxDiscountMinor: number | null;
  minOrderMinor: number;
  usageLimit: number | null;
  usageCount: number;
  startsAt: string;
  endsAt: string | null;
  isActive: boolean;
  lifecycleStatus: OfferLifecycleStatus;
  totalDiscountGivenMinor: number;
  createdAt: string;
  updatedAt: string;
}

export interface OffersSummaryMetricsDto {
  totalOffers: number;
  activeCount: number;
  scheduledCount: number;
  couponCodesCount: number;
  totalRedemptions: number;
  totalDiscountGivenMinor: number;
}

export interface OwnerOffersListResponseDto {
  offers: OwnerOfferDto[];
  metrics: OffersSummaryMetricsDto;
}

export interface CreateOwnerOfferRequestDto {
  locationId?: string | null;
  name: string;
  description?: string | null;
  code?: string | null;
  offerType: OfferType;
  discountValue: number;
  maxDiscountMinor?: number | null;
  minOrderMinor?: number;
  usageLimit?: number | null;
  startsAt?: string;
  endsAt?: string | null;
  isActive?: boolean;
}

export interface UpdateOwnerOfferRequestDto {
  locationId?: string | null;
  name?: string;
  description?: string | null;
  code?: string | null;
  offerType?: OfferType;
  discountValue?: number;
  maxDiscountMinor?: number | null;
  minOrderMinor?: number;
  usageLimit?: number | null;
  startsAt?: string;
  endsAt?: string | null;
  isActive?: boolean;
}

export interface PublicOfferDto {
  id: string;
  name: string;
  description: string | null;
  code: string | null;
  offerType: OfferType;
  discountValue: number;
  maxDiscountMinor: number | null;
  minOrderMinor: number;
  endsAt: string | null;
}

export interface ValidateOfferRequestDto {
  sessionToken: string;
  offerCode?: string;
  offerId?: string;
  subtotalMinor: number;
}

export interface ValidateOfferResponseDto {
  valid: boolean;
  offer: PublicOfferDto | null;
  discountMinor: number;
  reason?: string;
}
