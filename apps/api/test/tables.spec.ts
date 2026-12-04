import { TablesService } from '../src/modules/tables/tables.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { TenantContextDto } from '@restaurant-saas/contracts';

describe('TablesService - Phase F Owner Table & QR Management', () => {
  let service: TablesService;
  let mockDb: any;

  const TENANT_A = '11111111-1111-1111-1111-111111111111';
  const TENANT_B = '99999999-9999-9999-9999-999999999999';
  const LOC_A1 = '22222222-2222-2222-2222-222222222222';
  const LOC_A2 = '33333333-3333-3333-3333-333333333333';
  const TABLE_1 = '44444444-4444-4444-4444-444444444444';

  const ownerCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A1,
    actorType: 'TENANT_USER',
    actorId: 'owner-user',
    membershipId: 'mem-owner',
    roleCodes: ['OWNER'],
    permissions: ['*'],
    requestId: 'req-1',
  };

  const branchManagerCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A1,
    actorType: 'TENANT_USER',
    actorId: 'mgr-user',
    membershipId: 'mem-mgr',
    roleCodes: ['MANAGER'],
    permissions: ['tables.manage'],
    requestId: 'req-2',
  };

  const makeTableRow = (overrides: Record<string, any> = {}) => ({
    id: TABLE_1,
    tenant_id: TENANT_A,
    location_id: LOC_A1,
    location_name: 'Rohini Main',
    table_code: 'T1',
    label: 'Table 1',
    section: 'Main Dining',
    table_type: 'STANDARD',
    capacity: 4,
    min_capacity: 1,
    status: 'AVAILABLE',
    notes: null,
    allow_qr_ordering: true,
    active_session_id: null,
    qr_id: 'qr-1',
    qr_raw_token: 'abc123token',
    qr_status: 'ACTIVE',
    qr_rotated_at: null,
    qr_created_at: new Date('2026-11-29T10:00:00Z'),
    created_at: new Date('2026-11-29T10:00:00Z'),
    updated_at: new Date('2026-11-29T10:00:00Z'),
    ...overrides,
  });

  beforeEach(() => {
    mockDb = {
      query: jest.fn(),
      transaction: jest.fn(async (cb) => {
        const client = { query: jest.fn() };
        return cb(client);
      }),
    };
    service = new TablesService(mockDb);
  });

  it('lists tables and calculates metrics and sections accurately', async () => {
    mockDb.query
      .mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] }) // location check
      .mockResolvedValueOnce({
        rows: [
          makeTableRow({ id: 't1', table_code: 'T1', status: 'AVAILABLE', capacity: 4, section: 'Main Dining' }),
          makeTableRow({ id: 't2', table_code: 'T2', status: 'OCCUPIED', capacity: 6, section: 'Rooftop' }),
          makeTableRow({ id: 't3', table_code: 'T3', status: 'RESERVED', capacity: 2, section: 'Main Dining' }),
          makeTableRow({ id: 't4', table_code: 'T4', status: 'OUT_OF_SERVICE', capacity: 4, section: 'Rooftop' }),
        ],
      });

    const result = await service.listTables(ownerCtx, LOC_A1);

    expect(result.tables).toHaveLength(4);
    expect(result.metrics).toEqual({
      totalTables: 4,
      availableCount: 1,
      occupiedCount: 1,
      reservedCount: 1,
      outOfServiceCount: 1,
      inactiveCount: 0,
      totalSeats: 16,
    });
    expect(result.sections).toEqual(['Main Dining', 'Rooftop']);
  });

  it('creates a table and generates an ACTIVE QR token with SHA-256 hash', async () => {
    mockDb.query
      .mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] }) // location check
      .mockResolvedValueOnce({ rows: [makeTableRow({ table_code: 'T10', label: 'Table 10' })] }); // fetchTableById

    let capturedQrInsertParams: any[] = [];
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rows: [] }) // duplicate check
          .mockResolvedValueOnce({ rows: [{ id: TABLE_1 }] }) // insert table
          .mockImplementationOnce(async (_sql: string, params: any[]) => {
            capturedQrInsertParams = params;
            return { rows: [] };
          }),
      };
      return cb(client);
    });

    const created = await service.createTable(ownerCtx, {
      locationId: LOC_A1,
      tableCode: 'T10',
      label: 'Table 10',
      section: 'Main Dining',
      capacity: 4,
      minCapacity: 1,
    });

    expect(created.tableCode).toBe('T10');
    expect(capturedQrInsertParams).toHaveLength(5);
    const [tId, lId, tblId, tokenHash, rawToken] = capturedQrInsertParams;
    expect(tId).toBe(TENANT_A);
    expect(lId).toBe(LOC_A1);
    expect(tblId).toBe(TABLE_1);
    expect(typeof rawToken).toBe('string');
    expect(rawToken.length).toBeGreaterThanOrEqual(24);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects duplicate table code within the same location', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] });
    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest.fn().mockResolvedValueOnce({ rows: [{ id: 'existing-id' }] }),
      };
      return cb(client);
    });

    await expect(
      service.createTable(ownerCtx, {
        locationId: LOC_A1,
        tableCode: 'T1',
        label: 'Table 1',
        capacity: 4,
      })
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invalid capacity or minCapacity > capacity', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] });

    await expect(
      service.createTable(ownerCtx, {
        locationId: LOC_A1,
        tableCode: 'T99',
        label: 'Bad Cap',
        capacity: 2,
        minCapacity: 5,
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('rotates QR token by revoking old tokens and issuing a new ACTIVE token', async () => {
    mockDb.query
      .mockResolvedValueOnce({ rows: [makeTableRow()] }) // fetchTableById
      .mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] }); // location check

    mockDb.transaction.mockImplementationOnce(async (cb: any) => {
      const client = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rows: [{ id: 'old-qr-1' }] }) // revoke previous
          .mockResolvedValueOnce({
            rows: [
              {
                id: 'new-qr-2',
                raw_token: 'freshRandomTokenXYZ',
                status: 'ACTIVE',
                rotated_at: null,
                created_at: new Date('2026-11-29T12:00:00Z'),
              },
            ],
          }),
      };
      return cb(client);
    });

    const rotated = await service.rotateQrToken(ownerCtx, TABLE_1);

    expect(rotated.tableId).toBe(TABLE_1);
    expect(rotated.revokedPreviousCount).toBe(1);
    expect(rotated.newToken.id).toBe('new-qr-2');
    expect(rotated.newToken.rawToken).toBe('freshRandomTokenXYZ');
    expect(rotated.newToken.status).toBe('ACTIVE');
  });

  it('prevents deleting a table that has an active dining session', async () => {
    mockDb.query
      .mockResolvedValueOnce({
        rows: [makeTableRow({ active_session_id: 'session-open-1' })],
      })
      .mockResolvedValueOnce({ rows: [{ id: LOC_A1 }] });

    await expect(service.deleteTable(ownerCtx, TABLE_1)).rejects.toThrow(
      BadRequestException
    );
  });

  it('enforces cross-tenant isolation and branch scope for managers', async () => {
    // Location belongs to another tenant -> empty rows for tenant_id = TENANT_A
    mockDb.query.mockResolvedValueOnce({ rows: [] });
    await expect(service.listTables(ownerCtx, 'foreign-loc')).rejects.toThrow(
      ForbiddenException
    );

    // Branch manager trying to access LOC_A2 while scoped to LOC_A1
    mockDb.query.mockResolvedValueOnce({ rows: [{ id: LOC_A2 }] });
    await expect(
      service.listTables(branchManagerCtx, LOC_A2)
    ).rejects.toThrow(ForbiddenException);

    // Trying to update a table in Tenant B returns NotFoundException
    mockDb.query.mockResolvedValueOnce({ rows: [] });
    await expect(
      service.updateTable({ ...ownerCtx, tenantId: TENANT_B }, TABLE_1, {
        label: 'Hacked',
      })
    ).rejects.toThrow(NotFoundException);
  });
});
