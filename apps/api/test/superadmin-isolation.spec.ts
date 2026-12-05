import { ForbiddenException, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { resolveTenantContextFromRequest } from '../src/modules/tenant/tenant-context.middleware.js';
import { PermissionsGuard } from '../src/modules/rbac/permissions.guard.js';
import { RolesGuard } from '../src/modules/rbac/roles.guard.js';
import type { DatabaseService } from '../src/database/database.service.js';

describe('Super Admin Tenant Isolation Security', () => {
  it('blocks PLATFORM_ADMIN from resolving TenantContext for any restaurant x-tenant-id', async () => {
    const mockDb = {
      query: jest.fn().mockResolvedValueOnce({ rows: [] }), // not a member of restaurant-a
    } as unknown as DatabaseService;

    const req: any = {
      user: { userId: 'super-admin-1' },
      headers: {
        'x-tenant-id': '11111111-1111-1111-1111-111111111111',
      },
    };

    await expect(resolveTenantContextFromRequest(mockDb, req)).rejects.toThrow(
      ForbiddenException
    );
  });

  it('PermissionsGuard blocks PLATFORM_ADMIN from all restaurant operational endpoints', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([]),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          tenantContext: {
            actorType: 'PLATFORM_ADMIN',
            roleCodes: ['PLATFORM_ADMIN'],
            permissions: ['platform.manage_tenants'],
          },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('RolesGuard blocks PLATFORM_ADMIN from OWNER/MANAGER endpoints while allowing PLATFORM_ADMIN endpoints', () => {
    const reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const makeCtx = () =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            tenantContext: {
              actorType: 'PLATFORM_ADMIN',
              roleCodes: ['PLATFORM_ADMIN'],
            },
          }),
        }),
      } as unknown as ExecutionContext);

    (reflector.getAllAndOverride as jest.Mock).mockReturnValueOnce(['OWNER', 'MANAGER']);
    expect(() => guard.canActivate(makeCtx())).toThrow(ForbiddenException);

    (reflector.getAllAndOverride as jest.Mock).mockReturnValueOnce(['PLATFORM_ADMIN']);
    expect(guard.canActivate(makeCtx())).toBe(true);
  });
});
