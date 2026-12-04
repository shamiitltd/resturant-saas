export type TenantLifecycleStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELLED'
  | 'EXPIRED';

export type BillingCycle = 'MONTHLY' | 'YEARLY' | 'CUSTOM';

export interface PlanEntitlementsDto {
  qrOrdering: boolean;
  kds: boolean;
  billing: boolean;
  offers: boolean;
  advancedAnalytics: boolean;
  marketplace: boolean;
  apiAccess: boolean;
}

export interface SubscriptionPlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthlyMinor: number;
  priceYearlyMinor: number;
  currency: string;
  maxOutlets: number | null;
  maxStaffUsers: number | null;
  maxMenuItems: number | null;
  entitlements: PlanEntitlementsDto;
  isActive: boolean;
  sortOrder: number;
  subscriberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlanRequestDto {
  code: string;
  name: string;
  description?: string | null;
  priceMonthlyMinor: number;
  priceYearlyMinor: number;
  maxOutlets?: number | null;
  maxStaffUsers?: number | null;
  maxMenuItems?: number | null;
  entitlements?: Partial<PlanEntitlementsDto>;
  isActive?: boolean;
}

export interface UpdatePlanRequestDto {
  name?: string;
  description?: string | null;
  priceMonthlyMinor?: number;
  priceYearlyMinor?: number;
  maxOutlets?: number | null;
  maxStaffUsers?: number | null;
  maxMenuItems?: number | null;
  entitlements?: Partial<PlanEntitlementsDto>;
  isActive?: boolean;
}

export interface PlatformTenantDto {
  id: string;
  slug: string;
  name: string;
  status: TenantLifecycleStatus;
  locationCount: number;
  staffCount: number;
  menuItemCount: number;
  orderCount: number;
  ownerName: string | null;
  ownerEmail: string | null;
  subscription: {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    status: SubscriptionStatus;
    billingCycle: BillingCycle;
    priceMonthlyMinor: number;
    maxOutlets: number | null;
    maxStaffUsers: number | null;
    maxMenuItems: number | null;
    currentPeriodEnd: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlatformTenantRequestDto {
  name: string;
  slug: string;
  initialLocationName: string;
  initialLocationCode?: string;
  ownerEmail?: string;
  ownerName?: string;
  planCode?: string;
  subscriptionStatus?: SubscriptionStatus;
}

export interface UpdateTenantStatusRequestDto {
  status: TenantLifecycleStatus;
  reason?: string;
}

export interface AssignTenantPlanRequestDto {
  planId: string;
  status?: SubscriptionStatus;
  billingCycle?: BillingCycle;
}

export interface PlatformAuditLogDto {
  id: string;
  tenantId: string | null;
  tenantName: string | null;
  locationId: string | null;
  actorId: string | null;
  actorEmail: string | null;
  actorType: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformDashboardDto {
  kpis: {
    totalTenants: number;
    activeTenants: number;
    suspendedTenants: number;
    totalOutlets: number;
    totalUsers: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    mrrMinor: number;
  };
  planDistribution: Array<{
    planCode: string;
    planName: string;
    count: number;
    percent: number;
  }>;
  systemHealth: Array<{
    service: string;
    status: 'OPERATIONAL' | 'DEGRADED';
    latencyMs?: number;
  }>;
  recentTenants: PlatformTenantDto[];
  recentAuditLogs: PlatformAuditLogDto[];
}
