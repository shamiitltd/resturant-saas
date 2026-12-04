import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../database/database.service.js';
import type {
  TenantContextDto,
  OwnerTableDto,
  OwnerTablesListResponseDto,
  CreateOwnerTableRequestDto,
  UpdateOwnerTableRequestDto,
  RotateTableQrResponseDto,
  TableStatus,
  TableType,
  TableQrTokenDto,
} from '@restaurant-saas/contracts';

const VALID_TABLE_STATUSES: TableStatus[] = [
  'AVAILABLE',
  'OCCUPIED',
  'RESERVED',
  'OUT_OF_SERVICE',
  'INACTIVE',
];

const VALID_TABLE_TYPES: TableType[] = [
  'STANDARD',
  'BOOTH',
  'HIGH_TOP',
  'OUTDOOR',
  'PRIVATE',
];

interface TableRow {
  id: string;
  tenant_id: string;
  location_id: string;
  location_name: string | null;
  table_code: string;
  label: string;
  section: string;
  table_type: string;
  capacity: number;
  min_capacity: number;
  status: string;
  notes: string | null;
  allow_qr_ordering: boolean;
  active_session_id: string | null;
  qr_id: string | null;
  qr_raw_token: string | null;
  qr_status: string | null;
  qr_rotated_at: Date | null;
  qr_created_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class TablesService {
  constructor(private readonly db: DatabaseService) {}

  private generateQrTokenPair(): { rawToken: string; tokenHash: string } {
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');
    return { rawToken, tokenHash };
  }

  private async resolveAuthorizedLocationId(
    tenantContext: TenantContextDto,
    requestedLocationId?: string
  ): Promise<string> {
    const targetId = requestedLocationId?.trim() || tenantContext.locationId;

    if (targetId) {
      const locRes = await this.db.query<{ id: string }>(
        `SELECT id FROM locations WHERE id = $1 AND tenant_id = $2`,
        [targetId, tenantContext.tenantId]
      );
      if (locRes.rows.length === 0) {
        throw new ForbiddenException(
          'Location does not belong to your restaurant tenant.'
        );
      }

      const isTenantWide =
        tenantContext.actorType === 'PLATFORM_ADMIN' ||
        tenantContext.roleCodes.some((r) =>
          ['OWNER', 'RESTAURANT_OWNER'].includes(r)
        );

      if (
        !isTenantWide &&
        tenantContext.locationId &&
        tenantContext.locationId !== targetId
      ) {
        throw new ForbiddenException(
          'You are not authorized to manage tables for this branch.'
        );
      }

      return targetId;
    }

    // Fallback: pick first location for tenant
    const fallbackRes = await this.db.query<{ id: string }>(
      `SELECT id FROM locations WHERE tenant_id = $1 ORDER BY created_at ASC LIMIT 1`,
      [tenantContext.tenantId]
    );
    if (fallbackRes.rows.length === 0) {
      throw new BadRequestException(
        'No restaurant location found for this tenant.'
      );
    }
    return fallbackRes.rows[0].id;
  }

  private mapRowToDto(row: TableRow): OwnerTableDto {
    const activeQrToken: TableQrTokenDto | null =
      row.qr_id && row.qr_raw_token && row.qr_status
        ? {
            id: row.qr_id,
            rawToken: row.qr_raw_token,
            status: row.qr_status as TableQrTokenDto['status'],
            rotatedAt: row.qr_rotated_at
              ? new Date(row.qr_rotated_at).toISOString()
              : null,
            createdAt: row.qr_created_at
              ? new Date(row.qr_created_at).toISOString()
              : new Date().toISOString(),
          }
        : null;

    return {
      id: row.id,
      tenantId: row.tenant_id,
      locationId: row.location_id,
      locationName: row.location_name ?? undefined,
      tableCode: row.table_code,
      label: row.label,
      section: row.section || 'Main Dining',
      tableType: (row.table_type as TableType) || 'STANDARD',
      capacity: Number(row.capacity),
      minCapacity: Number(row.min_capacity ?? 1),
      status: row.status as TableStatus,
      notes: row.notes ?? null,
      allowQrOrdering: row.allow_qr_ordering ?? true,
      activeSessionId: row.active_session_id ?? null,
      activeQrToken,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private async fetchTableById(
    tenantId: string,
    tableId: string
  ): Promise<OwnerTableDto | null> {
    const res = await this.db.query<TableRow>(
      `SELECT rt.id, rt.tenant_id, rt.location_id, l.name AS location_name,
              rt.table_code, rt.label, rt.section, rt.table_type,
              rt.capacity, rt.min_capacity, rt.status, rt.notes, rt.allow_qr_ordering,
              rt.created_at, rt.updated_at,
              ts.id AS active_session_id,
              qt.id AS qr_id, qt.raw_token AS qr_raw_token, qt.status AS qr_status,
              qt.rotated_at AS qr_rotated_at, qt.created_at AS qr_created_at
       FROM restaurant_tables rt
       JOIN locations l ON l.id = rt.location_id
       LEFT JOIN LATERAL (
         SELECT id FROM table_sessions
         WHERE table_id = rt.id AND status IN ('OPEN', 'CLOSING')
         ORDER BY opened_at DESC LIMIT 1
       ) ts ON true
       LEFT JOIN LATERAL (
         SELECT id, raw_token, status, rotated_at, created_at
         FROM qr_tokens
         WHERE table_id = rt.id AND status = 'ACTIVE'
         ORDER BY created_at DESC LIMIT 1
       ) qt ON true
       WHERE rt.id = $1 AND rt.tenant_id = $2`,
      [tableId, tenantId]
    );

    if (res.rows.length === 0) return null;
    return this.mapRowToDto(res.rows[0]);
  }

  async listTables(
    tenantContext: TenantContextDto,
    requestedLocationId?: string
  ): Promise<OwnerTablesListResponseDto> {
    const locationId = await this.resolveAuthorizedLocationId(
      tenantContext,
      requestedLocationId
    );

    const res = await this.db.query<TableRow>(
      `SELECT rt.id, rt.tenant_id, rt.location_id, l.name AS location_name,
              rt.table_code, rt.label, rt.section, rt.table_type,
              rt.capacity, rt.min_capacity, rt.status, rt.notes, rt.allow_qr_ordering,
              rt.created_at, rt.updated_at,
              ts.id AS active_session_id,
              qt.id AS qr_id, qt.raw_token AS qr_raw_token, qt.status AS qr_status,
              qt.rotated_at AS qr_rotated_at, qt.created_at AS qr_created_at
       FROM restaurant_tables rt
       JOIN locations l ON l.id = rt.location_id
       LEFT JOIN LATERAL (
         SELECT id FROM table_sessions
         WHERE table_id = rt.id AND status IN ('OPEN', 'CLOSING')
         ORDER BY opened_at DESC LIMIT 1
       ) ts ON true
       LEFT JOIN LATERAL (
         SELECT id, raw_token, status, rotated_at, created_at
         FROM qr_tokens
         WHERE table_id = rt.id AND status = 'ACTIVE'
         ORDER BY created_at DESC LIMIT 1
       ) qt ON true
       WHERE rt.tenant_id = $1 AND rt.location_id = $2
       ORDER BY rt.section ASC, rt.table_code ASC`,
      [tenantContext.tenantId, locationId]
    );

    const tables = res.rows.map((r) => this.mapRowToDto(r));
    const sectionSet = new Set<string>();

    let availableCount = 0;
    let occupiedCount = 0;
    let reservedCount = 0;
    let outOfServiceCount = 0;
    let inactiveCount = 0;
    let totalSeats = 0;

    for (const t of tables) {
      sectionSet.add(t.section);
      totalSeats += t.capacity;
      if (t.status === 'AVAILABLE') availableCount++;
      else if (t.status === 'OCCUPIED') occupiedCount++;
      else if (t.status === 'RESERVED') reservedCount++;
      else if (t.status === 'OUT_OF_SERVICE') outOfServiceCount++;
      else if (t.status === 'INACTIVE') inactiveCount++;
    }

    return {
      tables,
      metrics: {
        totalTables: tables.length,
        availableCount,
        occupiedCount,
        reservedCount,
        outOfServiceCount,
        inactiveCount,
        totalSeats,
      },
      sections: Array.from(sectionSet).sort(),
    };
  }

  async createTable(
    tenantContext: TenantContextDto,
    dto: CreateOwnerTableRequestDto
  ): Promise<OwnerTableDto> {
    const locationId = await this.resolveAuthorizedLocationId(
      tenantContext,
      dto.locationId
    );

    const tableCode = dto.tableCode?.trim();
    const label = dto.label?.trim();
    const section = dto.section?.trim() || 'Main Dining';
    const tableType = dto.tableType ?? 'STANDARD';
    const status = dto.status ?? 'AVAILABLE';
    const capacity = Number(dto.capacity);
    const minCapacity = dto.minCapacity !== undefined ? Number(dto.minCapacity) : 1;
    const notes = dto.notes?.trim() || null;
    const allowQrOrdering = dto.allowQrOrdering ?? true;

    if (!tableCode || tableCode.length > 32) {
      throw new BadRequestException(
        'Table code is required and must be at most 32 characters.'
      );
    }
    if (!label || label.length > 64) {
      throw new BadRequestException(
        'Table label is required and must be at most 64 characters.'
      );
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) {
      throw new BadRequestException(
        'Seating capacity must be an integer between 1 and 50.'
      );
    }
    if (!Number.isInteger(minCapacity) || minCapacity < 1 || minCapacity > capacity) {
      throw new BadRequestException(
        'Minimum party size must be between 1 and seating capacity.'
      );
    }
    if (!VALID_TABLE_STATUSES.includes(status)) {
      throw new BadRequestException(`Invalid table status: ${status}`);
    }
    if (!VALID_TABLE_TYPES.includes(tableType)) {
      throw new BadRequestException(`Invalid table type: ${tableType}`);
    }

    const createdTableId = await this.db.transaction(async (client) => {
      const dupCheck = await client.query<{ id: string }>(
        `SELECT id FROM restaurant_tables
         WHERE tenant_id = $1 AND location_id = $2 AND LOWER(table_code) = LOWER($3)`,
        [tenantContext.tenantId, locationId, tableCode]
      );
      if (dupCheck.rows.length > 0) {
        throw new ConflictException(
          `Table code "${tableCode}" already exists in this branch.`
        );
      }

      const tableInsert = await client.query<{ id: string }>(
        `INSERT INTO restaurant_tables (
           tenant_id, location_id, table_code, label, section, table_type,
           capacity, min_capacity, status, notes, allow_qr_ordering
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          tenantContext.tenantId,
          locationId,
          tableCode,
          label,
          section,
          tableType,
          capacity,
          minCapacity,
          status,
          notes,
          allowQrOrdering,
        ]
      );

      const newTableId = tableInsert.rows[0].id;
      const { rawToken, tokenHash } = this.generateQrTokenPair();

      await client.query(
        `INSERT INTO qr_tokens (
           tenant_id, location_id, table_id, token_hash, raw_token, status
         )
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE')`,
        [tenantContext.tenantId, locationId, newTableId, tokenHash, rawToken]
      );

      return newTableId;
    });

    const created = await this.fetchTableById(tenantContext.tenantId, createdTableId);
    if (!created) {
      throw new NotFoundException('Newly created table could not be retrieved.');
    }
    return created;
  }

  async updateTable(
    tenantContext: TenantContextDto,
    tableId: string,
    dto: UpdateOwnerTableRequestDto
  ): Promise<OwnerTableDto> {
    const existing = await this.fetchTableById(tenantContext.tenantId, tableId);
    if (!existing) {
      throw new NotFoundException('Table not found.');
    }

    // Enforce branch scope if non-owner
    await this.resolveAuthorizedLocationId(tenantContext, existing.locationId);

    const tableCode =
      dto.tableCode !== undefined ? dto.tableCode.trim() : existing.tableCode;
    const label = dto.label !== undefined ? dto.label.trim() : existing.label;
    const section =
      dto.section !== undefined ? dto.section.trim() || 'Main Dining' : existing.section;
    const tableType = dto.tableType ?? existing.tableType;
    const status = dto.status ?? existing.status;
    const capacity =
      dto.capacity !== undefined ? Number(dto.capacity) : existing.capacity;
    const minCapacity =
      dto.minCapacity !== undefined ? Number(dto.minCapacity) : existing.minCapacity;
    const notes =
      dto.notes !== undefined ? dto.notes?.trim() || null : existing.notes;
    const allowQrOrdering =
      dto.allowQrOrdering !== undefined
        ? dto.allowQrOrdering
        : existing.allowQrOrdering;

    if (!tableCode || tableCode.length > 32) {
      throw new BadRequestException(
        'Table code is required and must be at most 32 characters.'
      );
    }
    if (!label || label.length > 64) {
      throw new BadRequestException(
        'Table label is required and must be at most 64 characters.'
      );
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) {
      throw new BadRequestException(
        'Seating capacity must be an integer between 1 and 50.'
      );
    }
    if (!Number.isInteger(minCapacity) || minCapacity < 1 || minCapacity > capacity) {
      throw new BadRequestException(
        'Minimum party size must be between 1 and seating capacity.'
      );
    }
    if (!VALID_TABLE_STATUSES.includes(status)) {
      throw new BadRequestException(`Invalid table status: ${status}`);
    }
    if (!VALID_TABLE_TYPES.includes(tableType)) {
      throw new BadRequestException(`Invalid table type: ${tableType}`);
    }

    if (tableCode.toLowerCase() !== existing.tableCode.toLowerCase()) {
      const dupCheck = await this.db.query<{ id: string }>(
        `SELECT id FROM restaurant_tables
         WHERE tenant_id = $1 AND location_id = $2
           AND LOWER(table_code) = LOWER($3) AND id <> $4`,
        [tenantContext.tenantId, existing.locationId, tableCode, tableId]
      );
      if (dupCheck.rows.length > 0) {
        throw new ConflictException(
          `Table code "${tableCode}" already exists in this branch.`
        );
      }
    }

    await this.db.query(
      `UPDATE restaurant_tables
       SET table_code = $1,
           label = $2,
           section = $3,
           table_type = $4,
           capacity = $5,
           min_capacity = $6,
           status = $7,
           notes = $8,
           allow_qr_ordering = $9,
           updated_at = now()
       WHERE id = $10 AND tenant_id = $11`,
      [
        tableCode,
        label,
        section,
        tableType,
        capacity,
        minCapacity,
        status,
        notes,
        allowQrOrdering,
        tableId,
        tenantContext.tenantId,
      ]
    );

    const updated = await this.fetchTableById(tenantContext.tenantId, tableId);
    if (!updated) {
      throw new NotFoundException('Table not found after update.');
    }
    return updated;
  }

  async deleteTable(
    tenantContext: TenantContextDto,
    tableId: string
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.fetchTableById(tenantContext.tenantId, tableId);
    if (!existing) {
      throw new NotFoundException('Table not found.');
    }

    await this.resolveAuthorizedLocationId(tenantContext, existing.locationId);

    if (existing.activeSessionId) {
      throw new BadRequestException(
        'Cannot delete a table with an active dining session. Close the session or settle the bill first.'
      );
    }

    await this.db.query(
      `DELETE FROM restaurant_tables WHERE id = $1 AND tenant_id = $2`,
      [tableId, tenantContext.tenantId]
    );

    return { deleted: true, id: tableId };
  }

  async rotateQrToken(
    tenantContext: TenantContextDto,
    tableId: string
  ): Promise<RotateTableQrResponseDto> {
    const existing = await this.fetchTableById(tenantContext.tenantId, tableId);
    if (!existing) {
      throw new NotFoundException('Table not found.');
    }

    await this.resolveAuthorizedLocationId(tenantContext, existing.locationId);

    const result = await this.db.transaction(async (client) => {
      const revokeRes = await client.query<{ id: string }>(
        `UPDATE qr_tokens
         SET status = 'REVOKED', rotated_at = now()
         WHERE table_id = $1 AND tenant_id = $2 AND status = 'ACTIVE'
         RETURNING id`,
        [tableId, tenantContext.tenantId]
      );

      const { rawToken, tokenHash } = this.generateQrTokenPair();

      const insertRes = await client.query<{
        id: string;
        raw_token: string;
        status: string;
        rotated_at: Date | null;
        created_at: Date;
      }>(
        `INSERT INTO qr_tokens (
           tenant_id, location_id, table_id, token_hash, raw_token, status
         )
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
         RETURNING id, raw_token, status, rotated_at, created_at`,
        [
          tenantContext.tenantId,
          existing.locationId,
          tableId,
          tokenHash,
          rawToken,
        ]
      );

      const row = insertRes.rows[0];
      return {
        tableId,
        revokedPreviousCount: revokeRes.rows.length,
        newToken: {
          id: row.id,
          rawToken: row.raw_token,
          status: row.status as TableQrTokenDto['status'],
          rotatedAt: row.rotated_at
            ? new Date(row.rotated_at).toISOString()
            : null,
          createdAt: new Date(row.created_at).toISOString(),
        },
      };
    });

    return result;
  }
}
