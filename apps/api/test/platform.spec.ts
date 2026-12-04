import { PlatformService } from '../src/modules/platform/platform.service.js';
import { PlatformController } from '../src/modules/platform/platform.controller.js';
import { RolesGuard } from '../src/modules/rbac/roles.guard.js';
import { Reflector } from '@nestjs/core';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('PlatformModule - Phase H Super Admin Console', () => {
  let service: PlatformService;
  let mockDb: any;

  const ADMIN_ID = 'admin-uuid-1';
  const TENANT_ID = '11111111-1111-1111-1111-111111111111';
  const PLAN_ID = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    mockDb = {
      query: jest.fn(),
      transaction: jest.fn(async (cb) => {
        const client = { query: jest.fn() };
        return cb(client);
      }),
    };
    service = new PlatformService(mockDb);
  });

  it('RolesGuard blocks non-PLATFORM_ADMIN users from PlatformController', () => {
    const guard = new RolesGuard(new Reflector());
    const createExecCtx = (tenantContext: any) =>
      ({
        getHandler: () => PlatformController.prototype.getDashboard,
        getClass: () => PlatformController,
        switchToHttp: () => ({
          getRequest: () => ({ tenantContext }),
        }),
      }) as any;

    expect(() =>
      guard.canActivate(
        createExecCtx({
          actorType: 'TENANT_USER',
          roleCodes: ['OWNER'],
        })
      )
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        createExecCtx({
          actorType: 'PLATFORM_ADMIN',
          roleCodes: ['PLATFORM_ADMIN'],
        })
      )
    ).toBe(true);
  });

  it('computes dashboard KPIs and plan distribution accurately', async () => {
    mockDb.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }) // SELECT 1 health check
      .mockResolvedValueOnce({ rows: [{ total: '4', active: '3', suspended: '1' }] })
      .mockResolvedValueOnce({ rows: [{ count: '7' }] })
      .mockResolvedValueOnce({ rows: [{ count: '25' }] })
      .mockResolvedValueOnce({
        rows: [{ active_subs: '3', trial_subs: '1', mrr_minor: '799800' }],
      })
      .mockResolvedValueOnce({
        rows: [
          { plan_code: 'PRO', plan_name: 'Pro', count: '2' },
          { plan_code: 'STARTER', plan_name: 'Starter', count: '2' },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // listTenants
      .mockResolvedValueOnce({ rows: [] }); // listAuditLogs

    const dash = await service.getDashboard();

    expect(dash.kpis.totalTenants).toBe(4);
    expect(dash.kpis.activeTenants).toBe(3);
    expect(dash.kpis.suspendedTenants).toBe(1);
    expect(dash.kpis.totalOutlets).toBe(7);
    expect(dash.kpis.mrrMinor).toBe(799800);
    expect(dash.planDistribution).toEqual([
      { planCode: 'PRO', planName: 'Pro', count: 2, percent: 50 },
      { planCode: 'STARTER', planName: 'Starter', count: 2, percent: 50 },
    ]);
    expect(dash.systemHealth[0].status).toBe('OPERATIONAL');
  });

  it('rejects invalid or duplicate tenant slugs and unknown planCode during onboarding', async () => {
    await expect(
      service.createTenant(ADMIN_ID, {
        name: 'Bad Slug',
        slug: 'Invalid Slug!',
        initialLocationName: 'Main',
      })
    ).rejects.toThrow(BadRequestException);

    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn().mockResolvedValueOnce({ rows: [{ id: 'existing-tenant' }] }),
      };
      return cb(client);
    });

    await expect(
      service.createTenant(ADMIN_ID, {
        name: 'Spice Garden',
        slug: 'spice-garden',
        initialLocationName: 'Main Branch',
      })
    ).rejects.toThrow(ConflictException);

    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rows: [] }) // no duplicate slug
          .mockResolvedValueOnce({ rows: [] }), // unknown planCode
      };
      return cb(client);
    });

    await expect(
      service.createTenant(ADMIN_ID, {
        name: 'Spice Garden',
        slug: 'spice-garden',
        initialLocationName: 'Main Branch',
        planCode: 'NONEXISTENT',
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('creates tenant, location, subscription, and audit log transactionally', async () => {
    const clientQueries: string[] = [];
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn(async (sql: string) => {
          clientQueries.push(sql);
          if (sql.includes('FROM tenants')) return { rows: [] };
          if (sql.includes('FROM subscription_plans')) return { rows: [{ id: PLAN_ID }] };
          if (sql.includes('INSERT INTO tenants')) return { rows: [{ id: TENANT_ID }] };
          return { rows: [] };
        }),
      };
      return cb(client);
    });

    mockDb.query.mockResolvedValueOnce({
      rows: [
        {
          id: TENANT_ID,
          slug: 'spice-garden',
          name: 'Spice Garden',
          status: 'ACTIVE',
          location_count: 1,
          staff_count: 0,
          menu_item_count: 0,
          order_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    });

    const created = await service.createTenant(ADMIN_ID, {
      name: 'Spice Garden',
      slug: 'spice-garden',
      initialLocationName: 'Main Branch',
      planCode: 'STARTER',
    });

    expect(created.id).toBe(TENANT_ID);
    expect(clientQueries.some((q) => q.includes('INSERT INTO locations'))).toBe(true);
    expect(clientQueries.some((q) => q.includes('INSERT INTO tenant_subscriptions'))).toBe(true);
    expect(clientQueries.some((q) => q.includes('INSERT INTO audit_logs'))).toBe(true);
  });

  it('updates tenant status atomically with audit log', async () => {
    const txQueries: Array<{ sql: string; params: any[] }> = [];
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn(async (sql: string, params: any[]) => {
          txQueries.push({ sql, params });
          if (sql.includes('FROM tenants')) {
            return { rows: [{ id: TENANT_ID, status: 'ACTIVE', name: 'Spice Garden' }] };
          }
          return { rows: [] };
        }),
      };
      return cb(client);
    });

    mockDb.query.mockResolvedValueOnce({
      rows: [
        {
          id: TENANT_ID,
          slug: 'spice-garden',
          name: 'Spice Garden',
          status: 'SUSPENDED',
          location_count: 1,
          staff_count: 3,
          menu_item_count: 12,
          order_count: 50,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    });

    const updated = await service.updateTenantStatus(ADMIN_ID, TENANT_ID, {
      status: 'SUSPENDED',
      reason: 'Payment overdue',
    });

    expect(updated.status).toBe('SUSPENDED');
    const auditCall = txQueries.find((q) => q.sql.includes('INSERT INTO audit_logs'));
    expect(auditCall).toBeDefined();
    expect(auditCall?.params).toEqual(
      expect.arrayContaining([TENANT_ID, ADMIN_ID, 'TENANT_SUSPENDED'])
    );
  });

  it('rejects invalid UUIDs on updateTenantStatus, assignTenantPlan, and updatePlan', async () => {
    await expect(
      service.updateTenantStatus(ADMIN_ID, 'not-a-uuid', { status: 'SUSPENDED' })
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.assignTenantPlan(ADMIN_ID, TENANT_ID, { planId: 'bad-plan-id' })
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updatePlan(ADMIN_ID, 'bad-plan-id', { name: 'Pro' })
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when assigning plan to nonexistent tenant', async () => {
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn().mockResolvedValueOnce({ rows: [] }),
      };
      return cb(client);
    });

    await expect(
      service.assignTenantPlan(ADMIN_ID, TENANT_ID, { planId: PLAN_ID })
    ).rejects.toThrow(NotFoundException);
  });

  it('validates updatePlan fields (rejects empty name or negative price)', async () => {
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn().mockResolvedValueOnce({
          rows: [
            {
              id: PLAN_ID,
              code: 'PRO',
              name: 'Pro',
              description: null,
              price_monthly_minor: 399900,
              price_yearly_minor: 3839000,
              max_outlets: 10,
              max_staff_users: 50,
              max_menu_items: 2000,
              entitlements: {},
              is_active: true,
            },
          ],
        }),
      };
      return cb(client);
    });

    await expect(
      service.updatePlan(ADMIN_ID, PLAN_ID, { priceMonthlyMinor: -100 })
    ).rejects.toThrow(BadRequestException);
  });

  it('sanitizes non-numeric limit in listAuditLogs instead of interpolating NaN', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [] });

    await service.listAuditLogs({ limit: Number('abc') });

    expect(mockDb.query).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT $1'),
      [50]
    );
  });
});
