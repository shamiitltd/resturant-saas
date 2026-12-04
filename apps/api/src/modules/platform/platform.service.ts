import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type {
  PlatformDashboardDto,
  PlatformTenantDto,
  CreatePlatformTenantRequestDto,
  UpdateTenantStatusRequestDto,
  AssignTenantPlanRequestDto,
  SubscriptionPlanDto,
  CreatePlanRequestDto,
  UpdatePlanRequestDto,
  PlatformAuditLogDto,
  PlanEntitlementsDto,
  TenantLifecycleStatus,
  SubscriptionStatus,
  BillingCycle,
} from '@restaurant-saas/contracts';

const VALID_TENANT_STATUSES: TenantLifecycleStatus[] = [
  'ACTIVE',
  'SUSPENDED',
  'ARCHIVED',
];

const VALID_SUB_STATUSES: SubscriptionStatus[] = [
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'CANCELLED',
  'EXPIRED',
];

const VALID_BILLING_CYCLES: BillingCycle[] = ['MONTHLY', 'YEARLY', 'CUSTOM'];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_ENTITLEMENTS: PlanEntitlementsDto = {
  qrOrdering: true,
  kds: true,
  billing: true,
  offers: false,
  advancedAnalytics: false,
  marketplace: false,
  apiAccess: false,
};

@Injectable()
export class PlatformService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly notifications?: NotificationsService
  ) {}

  private normalizeLimit(rawLimit: unknown, fallback = 50, max = 200): number {
    const n = Number(rawLimit);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.max(1, Math.min(max, Math.trunc(n)));
  }

  private assertValidUuid(value: string, fieldName: string) {
    if (!value || !UUID_REGEX.test(value)) {
      throw new BadRequestException(`Invalid ${fieldName} UUID format.`);
    }
  }

  private normalizeEntitlements(raw: unknown): PlanEntitlementsDto {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
      qrOrdering:
        obj.qrOrdering !== undefined
          ? Boolean(obj.qrOrdering)
          : DEFAULT_ENTITLEMENTS.qrOrdering,
      kds: obj.kds !== undefined ? Boolean(obj.kds) : DEFAULT_ENTITLEMENTS.kds,
      billing:
        obj.billing !== undefined ? Boolean(obj.billing) : DEFAULT_ENTITLEMENTS.billing,
      offers: Boolean(obj.offers),
      advancedAnalytics: Boolean(obj.advancedAnalytics),
      marketplace: Boolean(obj.marketplace),
      apiAccess: Boolean(obj.apiAccess),
    };
  }

  private validatePlanFields(params: {
    name: string;
    priceMonthlyMinor: number;
    priceYearlyMinor: number;
    maxOutlets: number | null;
    maxStaffUsers: number | null;
    maxMenuItems: number | null;
  }) {
    if (!params.name || params.name.trim().length === 0 || params.name.trim().length > 64) {
      throw new BadRequestException('Plan name is required and must be at most 64 characters.');
    }
    if (!Number.isInteger(params.priceMonthlyMinor) || params.priceMonthlyMinor < 0) {
      throw new BadRequestException('Monthly price must be a non-negative integer.');
    }
    if (!Number.isInteger(params.priceYearlyMinor) || params.priceYearlyMinor < 0) {
      throw new BadRequestException('Yearly price must be a non-negative integer.');
    }
    for (const [label, val] of [
      ['maxOutlets', params.maxOutlets],
      ['maxStaffUsers', params.maxStaffUsers],
      ['maxMenuItems', params.maxMenuItems],
    ] as const) {
      if (val !== null && (!Number.isInteger(val) || val <= 0)) {
        throw new BadRequestException(`${label} must be null or a positive integer.`);
      }
    }
  }

  private mapTenantRow(r: any): PlatformTenantDto {
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      status: r.status as TenantLifecycleStatus,
      locationCount: Number(r.location_count ?? 0),
      staffCount: Number(r.staff_count ?? 0),
      menuItemCount: Number(r.menu_item_count ?? 0),
      orderCount: Number(r.order_count ?? 0),
      ownerName: r.owner_name ?? null,
      ownerEmail: r.owner_email ?? null,
      subscription: r.sub_id
        ? {
            id: r.sub_id,
            planId: r.plan_id,
            planCode: r.plan_code,
            planName: r.plan_name,
            status: r.sub_status as SubscriptionStatus,
            billingCycle: (r.billing_cycle || 'MONTHLY') as BillingCycle,
            priceMonthlyMinor: Number(r.price_monthly_minor ?? 0),
            maxOutlets: r.max_outlets !== null ? Number(r.max_outlets) : null,
            maxStaffUsers: r.max_staff_users !== null ? Number(r.max_staff_users) : null,
            maxMenuItems: r.max_menu_items !== null ? Number(r.max_menu_items) : null,
            currentPeriodEnd: r.current_period_end
              ? new Date(r.current_period_end).toISOString()
              : null,
          }
        : null,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapPlanRow(r: any): SubscriptionPlanDto {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description ?? null,
      priceMonthlyMinor: Number(r.price_monthly_minor),
      priceYearlyMinor: Number(r.price_yearly_minor),
      currency: r.currency || 'INR',
      maxOutlets: r.max_outlets !== null ? Number(r.max_outlets) : null,
      maxStaffUsers: r.max_staff_users !== null ? Number(r.max_staff_users) : null,
      maxMenuItems: r.max_menu_items !== null ? Number(r.max_menu_items) : null,
      entitlements: this.normalizeEntitlements(r.entitlements),
      isActive: Boolean(r.is_active),
      sortOrder: Number(r.sort_order ?? 0),
      subscriberCount: Number(r.subscriber_count ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private async getTenantById(tenantId: string): Promise<PlatformTenantDto | null> {
    const res = await this.db.query(
      `SELECT
         t.id, t.slug, t.name, t.status, t.created_at, t.updated_at,
         (SELECT COUNT(*) FROM locations l WHERE l.tenant_id = t.id) AS location_count,
         (SELECT COUNT(*) FROM tenant_memberships tm WHERE tm.tenant_id = t.id AND tm.status = 'ACTIVE') AS staff_count,
         (SELECT COUNT(*) FROM menu_items mi WHERE mi.tenant_id = t.id) AS menu_item_count,
         (SELECT COUNT(*) FROM orders o WHERE o.tenant_id = t.id) AS order_count,
         owner_p.full_name AS owner_name,
         owner_p.email AS owner_email,
         ts.id AS sub_id, ts.plan_id, sp.code AS plan_code, sp.name AS plan_name,
         ts.status AS sub_status, ts.billing_cycle, ts.current_period_end,
         sp.price_monthly_minor, sp.max_outlets, sp.max_staff_users, sp.max_menu_items
       FROM tenants t
       LEFT JOIN tenant_subscriptions ts ON ts.tenant_id = t.id
       LEFT JOIN subscription_plans sp ON sp.id = ts.plan_id
       LEFT JOIN LATERAL (
         SELECT p.full_name, p.email
         FROM tenant_memberships tm
         JOIN membership_roles mr ON mr.membership_id = tm.id
         JOIN roles r ON r.id = mr.role_id
         JOIN profiles p ON p.id = tm.user_id
         WHERE tm.tenant_id = t.id AND r.code IN ('OWNER', 'RESTAURANT_OWNER')
         ORDER BY tm.created_at ASC
         LIMIT 1
       ) owner_p ON true
       WHERE t.id = $1`,
      [tenantId]
    );
    if (res.rows.length === 0) return null;
    return this.mapTenantRow(res.rows[0]);
  }

  private async getPlanById(planId: string): Promise<SubscriptionPlanDto | null> {
    const res = await this.db.query(
      `SELECT sp.*,
              COUNT(ts.id) FILTER (WHERE ts.status IN ('ACTIVE', 'TRIAL')) AS subscriber_count
       FROM subscription_plans sp
       LEFT JOIN tenant_subscriptions ts ON ts.plan_id = sp.id
       WHERE sp.id = $1
       GROUP BY sp.id`,
      [planId]
    );
    if (res.rows.length === 0) return null;
    return this.mapPlanRow(res.rows[0]);
  }

  async getDashboard(): Promise<PlatformDashboardDto> {
    const startMs = Date.now();
    await this.db.query(`SELECT 1`);
    const dbLatencyMs = Date.now() - startMs;

    const [
      tenantCountsRes,
      outletCountRes,
      userCountRes,
      subStatsRes,
      planDistRes,
      recentTenants,
      recentAuditLogs,
    ] = await Promise.all([
      this.db.query<{
        total: string;
        active: string;
        suspended: string;
      }>(
        `SELECT
           COUNT(*)::text AS total,
           COUNT(*) FILTER (WHERE status = 'ACTIVE')::text AS active,
           COUNT(*) FILTER (WHERE status = 'SUSPENDED')::text AS suspended
         FROM tenants`
      ),
      this.db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM locations`),
      this.db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM profiles`),
      this.db.query<{
        active_subs: string;
        trial_subs: string;
        mrr_minor: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE ts.status = 'ACTIVE')::text AS active_subs,
           COUNT(*) FILTER (WHERE ts.status = 'TRIAL')::text AS trial_subs,
           COALESCE(SUM(
             CASE
               WHEN ts.status = 'ACTIVE' AND ts.billing_cycle = 'YEARLY' THEN ROUND(sp.price_yearly_minor / 12.0)
               WHEN ts.status = 'ACTIVE' THEN sp.price_monthly_minor
               ELSE 0
             END
           ), 0)::text AS mrr_minor
         FROM tenant_subscriptions ts
         JOIN subscription_plans sp ON sp.id = ts.plan_id`
      ),
      this.db.query<{
        plan_code: string;
        plan_name: string;
        count: string;
      }>(
        `SELECT sp.code AS plan_code, sp.name AS plan_name, COUNT(ts.id)::text AS count
         FROM subscription_plans sp
         LEFT JOIN tenant_subscriptions ts ON ts.plan_id = sp.id AND ts.status IN ('ACTIVE', 'TRIAL')
         GROUP BY sp.id, sp.code, sp.name, sp.sort_order
         ORDER BY sp.sort_order ASC`
      ),
      this.listTenants({ limit: 5 }),
      this.listAuditLogs({ limit: 6 }),
    ]);

    const tCounts = tenantCountsRes.rows[0];
    const sCounts = subStatsRes.rows[0];
    const totalSubCount = planDistRes.rows.reduce((sum, r) => sum + Number(r.count), 0);

    return {
      kpis: {
        totalTenants: Number(tCounts?.total ?? 0),
        activeTenants: Number(tCounts?.active ?? 0),
        suspendedTenants: Number(tCounts?.suspended ?? 0),
        totalOutlets: Number(outletCountRes.rows[0]?.count ?? 0),
        totalUsers: Number(userCountRes.rows[0]?.count ?? 0),
        activeSubscriptions: Number(sCounts?.active_subs ?? 0),
        trialSubscriptions: Number(sCounts?.trial_subs ?? 0),
        mrrMinor: Number(sCounts?.mrr_minor ?? 0),
      },
      planDistribution: planDistRes.rows.map((r) => {
        const cnt = Number(r.count);
        return {
          planCode: r.plan_code,
          planName: r.plan_name,
          count: cnt,
          percent: totalSubCount > 0 ? Math.round((cnt / totalSubCount) * 1000) / 10 : 0,
        };
      }),
      systemHealth: [
        { service: 'API Gateway & NestJS Core', status: 'OPERATIONAL', latencyMs: 1 },
        { service: 'PostgreSQL & RLS Engine', status: 'OPERATIONAL', latencyMs: dbLatencyMs },
        { service: 'Supabase Auth & Sessions', status: 'OPERATIONAL' },
        { service: 'Customer QR & Order Pipeline', status: 'OPERATIONAL' },
      ],
      recentTenants,
      recentAuditLogs,
    };
  }

  async listTenants(filters?: {
    search?: string;
    status?: string;
    planCode?: string;
    limit?: number;
  }): Promise<PlatformTenantDto[]> {
    const params: any[] = [];
    const conditions: string[] = [];

    if (filters?.status && filters.status !== 'ALL') {
      params.push(filters.status);
      conditions.push(`t.status = $${params.length}`);
    }
    if (filters?.planCode && filters.planCode !== 'ALL') {
      params.push(filters.planCode);
      conditions.push(`sp.code = $${params.length}`);
    }
    if (filters?.search && filters.search.trim() !== '') {
      params.push(`%${filters.search.trim().toLowerCase()}%`);
      conditions.push(
        `(LOWER(t.name) LIKE $${params.length} OR LOWER(t.slug) LIKE $${params.length} OR LOWER(COALESCE(owner_p.email, '')) LIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let limitClause = '';
    if (filters?.limit !== undefined) {
      params.push(this.normalizeLimit(filters.limit, 50, 200));
      limitClause = `LIMIT $${params.length}`;
    }

    const res = await this.db.query(
      `SELECT
         t.id, t.slug, t.name, t.status, t.created_at, t.updated_at,
         (SELECT COUNT(*) FROM locations l WHERE l.tenant_id = t.id) AS location_count,
         (SELECT COUNT(*) FROM tenant_memberships tm WHERE tm.tenant_id = t.id AND tm.status = 'ACTIVE') AS staff_count,
         (SELECT COUNT(*) FROM menu_items mi WHERE mi.tenant_id = t.id) AS menu_item_count,
         (SELECT COUNT(*) FROM orders o WHERE o.tenant_id = t.id) AS order_count,
         owner_p.full_name AS owner_name,
         owner_p.email AS owner_email,
         ts.id AS sub_id, ts.plan_id, sp.code AS plan_code, sp.name AS plan_name,
         ts.status AS sub_status, ts.billing_cycle, ts.current_period_end,
         sp.price_monthly_minor, sp.max_outlets, sp.max_staff_users, sp.max_menu_items
       FROM tenants t
       LEFT JOIN tenant_subscriptions ts ON ts.tenant_id = t.id
       LEFT JOIN subscription_plans sp ON sp.id = ts.plan_id
       LEFT JOIN LATERAL (
         SELECT p.full_name, p.email
         FROM tenant_memberships tm
         JOIN membership_roles mr ON mr.membership_id = tm.id
         JOIN roles r ON r.id = mr.role_id
         JOIN profiles p ON p.id = tm.user_id
         WHERE tm.tenant_id = t.id AND r.code IN ('OWNER', 'RESTAURANT_OWNER')
         ORDER BY tm.created_at ASC
         LIMIT 1
       ) owner_p ON true
       ${whereClause}
       ORDER BY t.created_at DESC
       ${limitClause}`,
      params
    );

    return res.rows.map((r) => this.mapTenantRow(r));
  }

  async createTenant(
    actorId: string | null,
    dto: CreatePlatformTenantRequestDto
  ): Promise<PlatformTenantDto> {
    const name = dto.name?.trim();
    const slug = dto.slug?.trim().toLowerCase();
    const locName = dto.initialLocationName?.trim();
    const locCode = (dto.initialLocationCode?.trim() || 'MAIN').toUpperCase();

    if (!name || name.length > 255) {
      throw new BadRequestException('Restaurant name is required.');
    }
    if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 63) {
      throw new BadRequestException(
        'Slug must be lowercase alphanumeric with hyphens (e.g., spice-garden).'
      );
    }
    if (!locName) {
      throw new BadRequestException('Initial outlet/branch name is required.');
    }

    const planCode = (dto.planCode?.trim() || 'STARTER').toUpperCase();
    const subStatus: SubscriptionStatus = dto.subscriptionStatus || 'TRIAL';
    if (!VALID_SUB_STATUSES.includes(subStatus)) {
      throw new BadRequestException(`Invalid subscription status: ${subStatus}`);
    }

    const createdTenantId = await this.db.transaction(async (client) => {
      const dupSlug = await client.query<{ id: string }>(
        `SELECT id FROM tenants WHERE LOWER(slug) = LOWER($1)`,
        [slug]
      );
      if (dupSlug.rows.length > 0) {
        throw new ConflictException(`Tenant slug "${slug}" is already taken.`);
      }

      const planRes = await client.query<{ id: string }>(
        `SELECT id FROM subscription_plans WHERE UPPER(code) = $1 LIMIT 1`,
        [planCode]
      );
      if (planRes.rows.length === 0) {
        throw new BadRequestException(`Unknown subscription plan code: ${planCode}`);
      }

      const tenantInsert = await client.query<{ id: string }>(
        `INSERT INTO tenants (slug, name, status)
         VALUES ($1, $2, 'ACTIVE')
         RETURNING id`,
        [slug, name]
      );
      const tenantId = tenantInsert.rows[0].id;

      await client.query(
        `INSERT INTO locations (tenant_id, code, name, status)
         VALUES ($1, $2, $3, 'ACTIVE')`,
        [tenantId, locCode, locName]
      );

      const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await client.query(
        `INSERT INTO tenant_subscriptions (
           tenant_id, plan_id, status, billing_cycle, current_period_end
         ) VALUES ($1, $2, $3, 'MONTHLY', $4)`,
        [tenantId, planRes.rows[0].id, subStatus, periodEnd]
      );

      let linkedOwnerEmail: string | null = null;
      if (dto.ownerEmail && dto.ownerEmail.trim() !== '') {
        const profRes = await client.query<{ id: string; email: string }>(
          `SELECT id, email FROM profiles WHERE LOWER(email) = LOWER($1) LIMIT 1`,
          [dto.ownerEmail.trim()]
        );
        if (profRes.rows.length > 0) {
          linkedOwnerEmail = profRes.rows[0].email;
          const memInsert = await client.query<{ id: string }>(
            `INSERT INTO tenant_memberships (tenant_id, user_id, status)
             VALUES ($1, $2, 'ACTIVE')
             ON CONFLICT (tenant_id, user_id) DO NOTHING
             RETURNING id`,
            [tenantId, profRes.rows[0].id]
          );
          if (memInsert.rows.length > 0) {
            const ownerRole = await client.query<{ id: string }>(
              `SELECT id FROM roles WHERE code IN ('OWNER', 'RESTAURANT_OWNER') AND tenant_id IS NULL LIMIT 1`
            );
            if (ownerRole.rows.length > 0) {
              await client.query(
                `INSERT INTO membership_roles (membership_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [memInsert.rows[0].id, ownerRole.rows[0].id]
              );
            }
          }
        }
      }

      await client.query(
        `INSERT INTO audit_logs (
           tenant_id, actor_id, actor_type, action, resource_type, resource_id, details
         ) VALUES ($1, $2, 'PLATFORM_ADMIN', 'TENANT_CREATED', 'TENANT', $3, $4)`,
        [
          tenantId,
          actorId,
          tenantId,
          JSON.stringify({
            name,
            slug,
            initialLocationName: locName,
            planCode,
            subStatus,
            linkedOwnerEmail,
          }),
        ]
      );

      return tenantId;
    });

    const created = await this.getTenantById(createdTenantId);
    if (!created) {
      throw new NotFoundException('Created tenant could not be retrieved.');
    }
    return created;
  }

  async updateTenantStatus(
    actorId: string | null,
    tenantId: string,
    dto: UpdateTenantStatusRequestDto
  ): Promise<PlatformTenantDto> {
    this.assertValidUuid(tenantId, 'tenantId');
    if (!VALID_TENANT_STATUSES.includes(dto.status)) {
      throw new BadRequestException(`Invalid tenant status: ${dto.status}`);
    }

    await this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; status: string; name: string }>(
        `SELECT id, status, name FROM tenants WHERE id = $1 FOR UPDATE`,
        [tenantId]
      );
      if (existing.rows.length === 0) {
        throw new NotFoundException('Tenant not found.');
      }

      await client.query(
        `UPDATE tenants SET status = $1, updated_at = now() WHERE id = $2`,
        [dto.status, tenantId]
      );

      await client.query(
        `INSERT INTO audit_logs (
           tenant_id, actor_id, actor_type, action, resource_type, resource_id, details
         ) VALUES ($1, $2, 'PLATFORM_ADMIN', $3, 'TENANT', $4, $5)`,
        [
          tenantId,
          actorId,
          `TENANT_${dto.status}`,
          tenantId,
          JSON.stringify({
            previousStatus: existing.rows[0].status,
            newStatus: dto.status,
            reason: dto.reason?.trim() || null,
          }),
        ]
      );
    });

    const updated = await this.getTenantById(tenantId);
    if (!updated) throw new NotFoundException('Tenant not found after update.');
    return updated;
  }

  async assignTenantPlan(
    actorId: string | null,
    tenantId: string,
    dto: AssignTenantPlanRequestDto
  ): Promise<PlatformTenantDto> {
    this.assertValidUuid(tenantId, 'tenantId');
    this.assertValidUuid(dto.planId, 'planId');

    const status: SubscriptionStatus = dto.status || 'ACTIVE';
    const billingCycle: BillingCycle = dto.billingCycle || 'MONTHLY';
    if (!VALID_SUB_STATUSES.includes(status)) {
      throw new BadRequestException(`Invalid subscription status: ${status}`);
    }
    if (!VALID_BILLING_CYCLES.includes(billingCycle)) {
      throw new BadRequestException(`Invalid billing cycle: ${billingCycle}`);
    }

    await this.db.transaction(async (client) => {
      const tenantRes = await client.query<{ id: string }>(
        `SELECT id FROM tenants WHERE id = $1`,
        [tenantId]
      );
      if (tenantRes.rows.length === 0) {
        throw new NotFoundException('Tenant not found.');
      }

      const planRes = await client.query<{ id: string; code: string; name: string }>(
        `SELECT id, code, name FROM subscription_plans WHERE id = $1`,
        [dto.planId]
      );
      if (planRes.rows.length === 0) {
        throw new NotFoundException('Subscription plan not found.');
      }

      const periodDays = billingCycle === 'YEARLY' ? 365 : 30;
      const periodEnd = new Date(Date.now() + periodDays * 24 * 60 * 60 * 1000).toISOString();

      await client.query(
        `INSERT INTO tenant_subscriptions (
           tenant_id, plan_id, status, billing_cycle, current_period_start, current_period_end, cancelled_at, updated_at
         ) VALUES ($1, $2, $3, $4, now(), $5, NULL, now())
         ON CONFLICT (tenant_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           status = EXCLUDED.status,
           billing_cycle = EXCLUDED.billing_cycle,
           current_period_start = now(),
           current_period_end = EXCLUDED.current_period_end,
           cancelled_at = NULL,
           updated_at = now()`,
        [tenantId, dto.planId, status, billingCycle, periodEnd]
      );

      await client.query(
        `INSERT INTO audit_logs (
           tenant_id, actor_id, actor_type, action, resource_type, resource_id, details
         ) VALUES ($1, $2, 'PLATFORM_ADMIN', 'SUBSCRIPTION_UPDATED', 'TENANT_SUBSCRIPTION', $3, $4)`,
        [
          tenantId,
          actorId,
          tenantId,
          JSON.stringify({
            planId: dto.planId,
            planCode: planRes.rows[0].code,
            status,
            billingCycle,
          }),
        ]
      );
    });

    const updated = await this.getTenantById(tenantId);
    if (!updated) throw new NotFoundException('Tenant not found after subscription update.');

    if (this.notifications && updated.subscription) {
      this.notifications
        .notifyTenantUsers({
          tenantId,
          roleCodes: ['OWNER', 'RESTAURANT_OWNER'],
          category: 'SUBSCRIPTION',
          title: `Subscription updated to ${updated.subscription.planName}`,
          body: `Your restaurant plan is now ${updated.subscription.planName} (${updated.subscription.status}, ${updated.subscription.billingCycle.toLowerCase()}).`,
          actionUrl: '/owner/dashboard',
        })
        .catch(() => {});
    }

    return updated;
  }

  async listPlans(): Promise<SubscriptionPlanDto[]> {
    const res = await this.db.query(
      `SELECT sp.*,
              COUNT(ts.id) FILTER (WHERE ts.status IN ('ACTIVE', 'TRIAL')) AS subscriber_count
       FROM subscription_plans sp
       LEFT JOIN tenant_subscriptions ts ON ts.plan_id = sp.id
       GROUP BY sp.id
       ORDER BY sp.sort_order ASC, sp.price_monthly_minor ASC`
    );

    return res.rows.map((r) => this.mapPlanRow(r));
  }

  async createPlan(
    actorId: string | null,
    dto: CreatePlanRequestDto
  ): Promise<SubscriptionPlanDto> {
    const code = dto.code?.trim().toUpperCase();
    const name = dto.name?.trim();
    if (!code || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
      throw new BadRequestException('Plan code must be 2-32 uppercase alphanumeric characters.');
    }

    const maxOutlets = dto.maxOutlets ?? null;
    const maxStaffUsers = dto.maxStaffUsers ?? null;
    const maxMenuItems = dto.maxMenuItems ?? null;

    this.validatePlanFields({
      name: name || '',
      priceMonthlyMinor: Number(dto.priceMonthlyMinor),
      priceYearlyMinor: Number(dto.priceYearlyMinor),
      maxOutlets: maxOutlets !== null ? Number(maxOutlets) : null,
      maxStaffUsers: maxStaffUsers !== null ? Number(maxStaffUsers) : null,
      maxMenuItems: maxMenuItems !== null ? Number(maxMenuItems) : null,
    });

    const entitlements = this.normalizeEntitlements(dto.entitlements);

    const planId = await this.db.transaction(async (client) => {
      const dup = await client.query<{ id: string }>(
        `SELECT id FROM subscription_plans WHERE UPPER(code) = $1`,
        [code]
      );
      if (dup.rows.length > 0) {
        throw new ConflictException(`Plan code "${code}" already exists.`);
      }

      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO subscription_plans (
           code, name, description, price_monthly_minor, price_yearly_minor,
           max_outlets, max_staff_users, max_menu_items, entitlements, is_active
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          code,
          name,
          dto.description?.trim() || null,
          Number(dto.priceMonthlyMinor),
          Number(dto.priceYearlyMinor),
          maxOutlets,
          maxStaffUsers,
          maxMenuItems,
          JSON.stringify(entitlements),
          dto.isActive ?? true,
        ]
      );
      const newId = insertRes.rows[0].id;

      await client.query(
        `INSERT INTO audit_logs (
           tenant_id, actor_id, actor_type, action, resource_type, resource_id, details
         ) VALUES (NULL, $1, 'PLATFORM_ADMIN', 'PLAN_CREATED', 'SUBSCRIPTION_PLAN', $2, $3)`,
        [actorId, newId, JSON.stringify({ code, name })]
      );

      return newId;
    });

    const created = await this.getPlanById(planId);
    if (!created) throw new NotFoundException('Created plan not found.');
    return created;
  }

  async updatePlan(
    actorId: string | null,
    planId: string,
    dto: UpdatePlanRequestDto
  ): Promise<SubscriptionPlanDto> {
    this.assertValidUuid(planId, 'planId');

    await this.db.transaction(async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM subscription_plans WHERE id = $1 FOR UPDATE`,
        [planId]
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Subscription plan not found.');
      }
      const existing = existingRes.rows[0];

      const name = dto.name !== undefined ? dto.name.trim() : existing.name;
      const description =
        dto.description !== undefined ? dto.description?.trim() || null : existing.description;
      const priceMonthlyMinor =
        dto.priceMonthlyMinor !== undefined
          ? Number(dto.priceMonthlyMinor)
          : Number(existing.price_monthly_minor);
      const priceYearlyMinor =
        dto.priceYearlyMinor !== undefined
          ? Number(dto.priceYearlyMinor)
          : Number(existing.price_yearly_minor);
      const maxOutlets =
        dto.maxOutlets !== undefined
          ? dto.maxOutlets !== null
            ? Number(dto.maxOutlets)
            : null
          : existing.max_outlets !== null
          ? Number(existing.max_outlets)
          : null;
      const maxStaffUsers =
        dto.maxStaffUsers !== undefined
          ? dto.maxStaffUsers !== null
            ? Number(dto.maxStaffUsers)
            : null
          : existing.max_staff_users !== null
          ? Number(existing.max_staff_users)
          : null;
      const maxMenuItems =
        dto.maxMenuItems !== undefined
          ? dto.maxMenuItems !== null
            ? Number(dto.maxMenuItems)
            : null
          : existing.max_menu_items !== null
          ? Number(existing.max_menu_items)
          : null;

      this.validatePlanFields({
        name,
        priceMonthlyMinor,
        priceYearlyMinor,
        maxOutlets,
        maxStaffUsers,
        maxMenuItems,
      });

      const entitlements = dto.entitlements
        ? this.normalizeEntitlements({
            ...(existing.entitlements || {}),
            ...dto.entitlements,
          })
        : this.normalizeEntitlements(existing.entitlements);
      const isActive = dto.isActive !== undefined ? dto.isActive : existing.is_active;

      await client.query(
        `UPDATE subscription_plans
         SET name = $1,
             description = $2,
             price_monthly_minor = $3,
             price_yearly_minor = $4,
             max_outlets = $5,
             max_staff_users = $6,
             max_menu_items = $7,
             entitlements = $8,
             is_active = $9,
             updated_at = now()
         WHERE id = $10`,
        [
          name,
          description,
          priceMonthlyMinor,
          priceYearlyMinor,
          maxOutlets,
          maxStaffUsers,
          maxMenuItems,
          JSON.stringify(entitlements),
          isActive,
          planId,
        ]
      );

      await client.query(
        `INSERT INTO audit_logs (
           tenant_id, actor_id, actor_type, action, resource_type, resource_id, details
         ) VALUES (NULL, $1, 'PLATFORM_ADMIN', 'PLAN_UPDATED', 'SUBSCRIPTION_PLAN', $2, $3)`,
        [actorId, planId, JSON.stringify({ code: existing.code, name })]
      );
    });

    const updated = await this.getPlanById(planId);
    if (!updated) throw new NotFoundException('Plan not found after update.');
    return updated;
  }

  async listAuditLogs(filters?: {
    search?: string;
    action?: string;
    resourceType?: string;
    limit?: number;
  }): Promise<PlatformAuditLogDto[]> {
    const params: any[] = [];
    const conditions: string[] = [];

    if (filters?.action && filters.action !== 'ALL') {
      params.push(filters.action);
      conditions.push(`al.action = $${params.length}`);
    }
    if (filters?.resourceType && filters.resourceType !== 'ALL') {
      params.push(filters.resourceType);
      conditions.push(`al.resource_type = $${params.length}`);
    }
    if (filters?.search && filters.search.trim() !== '') {
      params.push(`%${filters.search.trim().toLowerCase()}%`);
      conditions.push(
        `(LOWER(al.action) LIKE $${params.length} OR LOWER(al.resource_type) LIKE $${params.length} OR LOWER(COALESCE(t.name, '')) LIKE $${params.length} OR LOWER(COALESCE(p.email, '')) LIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const safeLimit = this.normalizeLimit(filters?.limit, 50, 200);
    params.push(safeLimit);

    const res = await this.db.query(
      `SELECT al.id, al.tenant_id, t.name AS tenant_name, al.location_id,
              al.actor_id, p.email AS actor_email, al.actor_type,
              al.action, al.resource_type, al.resource_id, al.details, al.created_at
       FROM audit_logs al
       LEFT JOIN tenants t ON t.id = al.tenant_id
       LEFT JOIN profiles p ON p.id = al.actor_id
       ${whereClause}
       ORDER BY al.created_at DESC
       LIMIT $${params.length}`,
      params
    );

    return res.rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id ?? null,
      tenantName: r.tenant_name ?? null,
      locationId: r.location_id ?? null,
      actorId: r.actor_id ?? null,
      actorEmail: r.actor_email ?? null,
      actorType: r.actor_type,
      action: r.action,
      resourceType: r.resource_type,
      resourceId: r.resource_id ?? null,
      details: (r.details && typeof r.details === 'object' ? r.details : {}) as Record<
        string,
        unknown
      >,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }
}
