import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type {
  TenantContextDto,
  OfferType,
  OfferLifecycleStatus,
  OwnerOfferDto,
  OwnerOffersListResponseDto,
  CreateOwnerOfferRequestDto,
  UpdateOwnerOfferRequestDto,
  PublicOfferDto,
  ValidateOfferRequestDto,
  ValidateOfferResponseDto,
} from '@restaurant-saas/contracts';

export interface OfferDbRow {
  id: string;
  tenant_id: string;
  location_id: string | null;
  location_name?: string | null;
  name: string;
  description: string | null;
  code: string | null;
  offer_type: string;
  discount_value: number;
  max_discount_minor: number | null;
  min_order_minor: number;
  usage_limit: number | null;
  usage_count: number;
  starts_at: Date;
  ends_at: Date | null;
  is_active: boolean;
  total_discount_given_minor?: string | number | null;
  created_at: Date;
  updated_at: Date;
}

const VALID_OFFER_TYPES: OfferType[] = ['PERCENTAGE', 'FLAT'];

export function evaluateOfferEligibilityAndDiscount(
  offer: OfferDbRow,
  locationId: string,
  subtotalMinor: number,
  now: Date = new Date()
): { valid: boolean; discountMinor: number; reason?: string } {
  if (!offer.is_active) {
    return { valid: false, discountMinor: 0, reason: 'This offer is currently inactive.' };
  }
  const startsAt = new Date(offer.starts_at);
  if (now < startsAt) {
    return { valid: false, discountMinor: 0, reason: 'This offer has not started yet.' };
  }
  if (offer.ends_at && now > new Date(offer.ends_at)) {
    return { valid: false, discountMinor: 0, reason: 'This offer has expired.' };
  }
  if (offer.location_id && offer.location_id !== locationId) {
    return {
      valid: false,
      discountMinor: 0,
      reason: 'This offer is not valid at this restaurant branch.',
    };
  }
  if (offer.usage_limit !== null && Number(offer.usage_count) >= Number(offer.usage_limit)) {
    return {
      valid: false,
      discountMinor: 0,
      reason: 'This offer has reached its maximum redemption limit.',
    };
  }
  const minOrderMinor = Number(offer.min_order_minor || 0);
  if (subtotalMinor < minOrderMinor) {
    return {
      valid: false,
      discountMinor: 0,
      reason: `Minimum order of ₹${(minOrderMinor / 100).toFixed(2)} required for this offer.`,
    };
  }

  let discountMinor = 0;
  if (offer.offer_type === 'PERCENTAGE') {
    discountMinor = Math.round(subtotalMinor * (Number(offer.discount_value) / 100));
    if (offer.max_discount_minor !== null && offer.max_discount_minor !== undefined) {
      discountMinor = Math.min(discountMinor, Number(offer.max_discount_minor));
    }
  } else {
    discountMinor = Number(offer.discount_value);
  }

  discountMinor = Math.max(0, Math.min(discountMinor, subtotalMinor));
  return { valid: true, discountMinor };
}

@Injectable()
export class OffersService {
  constructor(private readonly db: DatabaseService) {}

  private computeLifecycleStatus(row: OfferDbRow, now: Date = new Date()): OfferLifecycleStatus {
    if (!row.is_active) return 'INACTIVE';
    if (now < new Date(row.starts_at)) return 'SCHEDULED';
    if (row.ends_at && now > new Date(row.ends_at)) return 'EXPIRED';
    return 'ACTIVE';
  }

  private mapRowToOwnerDto(row: OfferDbRow): OwnerOfferDto {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      locationId: row.location_id ?? null,
      locationName: row.location_name ?? null,
      name: row.name,
      description: row.description ?? null,
      code: row.code ?? null,
      offerType: row.offer_type as OfferType,
      discountValue: Number(row.discount_value),
      maxDiscountMinor:
        row.max_discount_minor !== null && row.max_discount_minor !== undefined
          ? Number(row.max_discount_minor)
          : null,
      minOrderMinor: Number(row.min_order_minor ?? 0),
      usageLimit:
        row.usage_limit !== null && row.usage_limit !== undefined
          ? Number(row.usage_limit)
          : null,
      usageCount: Number(row.usage_count ?? 0),
      startsAt: new Date(row.starts_at).toISOString(),
      endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
      isActive: Boolean(row.is_active),
      lifecycleStatus: this.computeLifecycleStatus(row),
      totalDiscountGivenMinor: Number(row.total_discount_given_minor ?? 0),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapRowToPublicDto(row: OfferDbRow): PublicOfferDto {
    return {
      id: row.id,
      name: row.name,
      description: row.description ?? null,
      code: row.code ?? null,
      offerType: row.offer_type as OfferType,
      discountValue: Number(row.discount_value),
      maxDiscountMinor:
        row.max_discount_minor !== null && row.max_discount_minor !== undefined
          ? Number(row.max_discount_minor)
          : null,
      minOrderMinor: Number(row.min_order_minor ?? 0),
      endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
    };
  }

  private async validateAuthorizedLocation(
    tenantContext: TenantContextDto,
    locationId?: string | null
  ): Promise<string | null> {
    const isTenantWide =
      tenantContext.actorType === 'PLATFORM_ADMIN' ||
      tenantContext.roleCodes.some((r) => ['OWNER', 'RESTAURANT_OWNER'].includes(r));

    if (!locationId) {
      if (!isTenantWide && tenantContext.locationId) {
        return tenantContext.locationId;
      }
      return null;
    }

    const locRes = await this.db.query<{ id: string }>(
      `SELECT id FROM locations WHERE id = $1 AND tenant_id = $2`,
      [locationId, tenantContext.tenantId]
    );
    if (locRes.rows.length === 0) {
      throw new ForbiddenException('Location does not belong to your restaurant tenant.');
    }

    if (!isTenantWide && tenantContext.locationId && tenantContext.locationId !== locationId) {
      throw new ForbiddenException('You are not authorized to manage offers for this branch.');
    }

    return locationId;
  }

  private normalizeOfferCode(rawCode?: string | null): string | null {
    if (!rawCode) return null;
    const trimmed = rawCode.trim().toUpperCase();
    if (!trimmed) return null;
    if (trimmed.length > 40 || !/^[A-Z0-9_-]+$/.test(trimmed)) {
      throw new BadRequestException(
        'Offer code must be at most 40 characters and contain only letters, numbers, hyphens, or underscores.'
      );
    }
    return trimmed;
  }

  private validateOfferFields(params: {
    name: string;
    offerType: OfferType;
    discountValue: number;
    maxDiscountMinor: number | null;
    minOrderMinor: number;
    usageLimit: number | null;
    startsAt: Date;
    endsAt: Date | null;
  }) {
    if (!params.name || params.name.trim().length === 0 || params.name.trim().length > 100) {
      throw new BadRequestException('Offer name is required and must be at most 100 characters.');
    }
    if (!VALID_OFFER_TYPES.includes(params.offerType)) {
      throw new BadRequestException(`Invalid offer type: ${params.offerType}`);
    }
    if (!Number.isInteger(params.discountValue) || params.discountValue <= 0) {
      throw new BadRequestException('Discount value must be a positive integer.');
    }
    if (params.offerType === 'PERCENTAGE' && params.discountValue > 100) {
      throw new BadRequestException('Percentage discount must be between 1 and 100.');
    }
    if (
      params.maxDiscountMinor !== null &&
      (!Number.isInteger(params.maxDiscountMinor) || params.maxDiscountMinor < 0)
    ) {
      throw new BadRequestException('Maximum discount must be a non-negative integer.');
    }
    if (!Number.isInteger(params.minOrderMinor) || params.minOrderMinor < 0) {
      throw new BadRequestException('Minimum order value must be non-negative.');
    }
    if (
      params.usageLimit !== null &&
      (!Number.isInteger(params.usageLimit) || params.usageLimit <= 0)
    ) {
      throw new BadRequestException('Usage limit must be a positive integer.');
    }
    if (Number.isNaN(params.startsAt.getTime())) {
      throw new BadRequestException('Invalid start date.');
    }
    if (params.endsAt && (Number.isNaN(params.endsAt.getTime()) || params.endsAt < params.startsAt)) {
      throw new BadRequestException('End date must be on or after the start date.');
    }
  }

  private async fetchOfferById(tenantId: string, id: string): Promise<OwnerOfferDto | null> {
    const res = await this.db.query<OfferDbRow>(
      `SELECT o.*, l.name AS location_name,
              COALESCE((SELECT SUM(r.discount_minor) FROM offer_redemptions r WHERE r.offer_id = o.id), 0) AS total_discount_given_minor
       FROM offers o
       LEFT JOIN locations l ON l.id = o.location_id
       WHERE o.id = $1 AND o.tenant_id = $2`,
      [id, tenantId]
    );
    if (res.rows.length === 0) return null;
    return this.mapRowToOwnerDto(res.rows[0]);
  }

  async listOffers(
    tenantContext: TenantContextDto,
    locationId?: string
  ): Promise<OwnerOffersListResponseDto> {
    const params: any[] = [tenantContext.tenantId];
    let locationFilterSql = '';

    if (locationId && locationId !== 'ALL') {
      await this.validateAuthorizedLocation(tenantContext, locationId);
      params.push(locationId);
      locationFilterSql = `AND (o.location_id IS NULL OR o.location_id = $2)`;
    }

    const res = await this.db.query<OfferDbRow>(
      `SELECT o.*, l.name AS location_name,
              COALESCE((SELECT SUM(r.discount_minor) FROM offer_redemptions r WHERE r.offer_id = o.id), 0) AS total_discount_given_minor
       FROM offers o
       LEFT JOIN locations l ON l.id = o.location_id
       WHERE o.tenant_id = $1 ${locationFilterSql}
       ORDER BY o.created_at DESC`,
      params
    );

    const offers = res.rows.map((r) => this.mapRowToOwnerDto(r));
    let activeCount = 0;
    let scheduledCount = 0;
    let couponCodesCount = 0;
    let totalRedemptions = 0;
    let totalDiscountGivenMinor = 0;

    for (const o of offers) {
      if (o.lifecycleStatus === 'ACTIVE') activeCount++;
      else if (o.lifecycleStatus === 'SCHEDULED') scheduledCount++;
      if (o.code) couponCodesCount++;
      totalRedemptions += o.usageCount;
      totalDiscountGivenMinor += o.totalDiscountGivenMinor;
    }

    return {
      offers,
      metrics: {
        totalOffers: offers.length,
        activeCount,
        scheduledCount,
        couponCodesCount,
        totalRedemptions,
        totalDiscountGivenMinor,
      },
    };
  }

  async createOffer(
    tenantContext: TenantContextDto,
    dto: CreateOwnerOfferRequestDto
  ): Promise<OwnerOfferDto> {
    const locationId = await this.validateAuthorizedLocation(tenantContext, dto.locationId);
    const code = this.normalizeOfferCode(dto.code);
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    const maxDiscountMinor =
      dto.maxDiscountMinor !== undefined && dto.maxDiscountMinor !== null
        ? Number(dto.maxDiscountMinor)
        : null;
    const minOrderMinor = dto.minOrderMinor !== undefined ? Number(dto.minOrderMinor) : 0;
    const usageLimit =
      dto.usageLimit !== undefined && dto.usageLimit !== null ? Number(dto.usageLimit) : null;

    this.validateOfferFields({
      name: dto.name,
      offerType: dto.offerType,
      discountValue: Number(dto.discountValue),
      maxDiscountMinor,
      minOrderMinor,
      usageLimit,
      startsAt,
      endsAt,
    });

    if (code) {
      const dup = await this.db.query<{ id: string }>(
        `SELECT id FROM offers WHERE tenant_id = $1 AND LOWER(code) = LOWER($2)`,
        [tenantContext.tenantId, code]
      );
      if (dup.rows.length > 0) {
        throw new ConflictException(`Promo code "${code}" already exists.`);
      }
    }

    const insertRes = await this.db.query<{ id: string }>(
      `INSERT INTO offers (
         tenant_id, location_id, name, description, code, offer_type,
         discount_value, max_discount_minor, min_order_minor, usage_limit,
         starts_at, ends_at, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        tenantContext.tenantId,
        locationId,
        dto.name.trim(),
        dto.description?.trim() || null,
        code,
        dto.offerType,
        Number(dto.discountValue),
        maxDiscountMinor,
        minOrderMinor,
        usageLimit,
        startsAt.toISOString(),
        endsAt ? endsAt.toISOString() : null,
        dto.isActive ?? true,
      ]
    );

    const created = await this.fetchOfferById(tenantContext.tenantId, insertRes.rows[0].id);
    if (!created) {
      throw new NotFoundException('Created offer could not be retrieved.');
    }
    return created;
  }

  async updateOffer(
    tenantContext: TenantContextDto,
    id: string,
    dto: UpdateOwnerOfferRequestDto
  ): Promise<OwnerOfferDto> {
    const existing = await this.fetchOfferById(tenantContext.tenantId, id);
    if (!existing) {
      throw new NotFoundException('Offer not found.');
    }

    const locationId =
      dto.locationId !== undefined
        ? await this.validateAuthorizedLocation(tenantContext, dto.locationId)
        : existing.locationId;

    const name = dto.name !== undefined ? dto.name.trim() : existing.name;
    const description =
      dto.description !== undefined ? dto.description?.trim() || null : existing.description;
    const code = dto.code !== undefined ? this.normalizeOfferCode(dto.code) : existing.code;
    const offerType = dto.offerType ?? existing.offerType;
    const discountValue =
      dto.discountValue !== undefined ? Number(dto.discountValue) : existing.discountValue;
    const maxDiscountMinor =
      dto.maxDiscountMinor !== undefined
        ? dto.maxDiscountMinor !== null
          ? Number(dto.maxDiscountMinor)
          : null
        : existing.maxDiscountMinor;
    const minOrderMinor =
      dto.minOrderMinor !== undefined ? Number(dto.minOrderMinor) : existing.minOrderMinor;
    const usageLimit =
      dto.usageLimit !== undefined
        ? dto.usageLimit !== null
          ? Number(dto.usageLimit)
          : null
        : existing.usageLimit;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date(existing.startsAt);
    const endsAt =
      dto.endsAt !== undefined
        ? dto.endsAt
          ? new Date(dto.endsAt)
          : null
        : existing.endsAt
        ? new Date(existing.endsAt)
        : null;
    const isActive = dto.isActive !== undefined ? dto.isActive : existing.isActive;

    this.validateOfferFields({
      name,
      offerType,
      discountValue,
      maxDiscountMinor,
      minOrderMinor,
      usageLimit,
      startsAt,
      endsAt,
    });

    if (usageLimit !== null && existing.usageCount > usageLimit) {
      throw new BadRequestException(
        `Usage limit cannot be lower than current redemptions (${existing.usageCount}).`
      );
    }

    if (code && code.toLowerCase() !== (existing.code || '').toLowerCase()) {
      const dup = await this.db.query<{ id: string }>(
        `SELECT id FROM offers WHERE tenant_id = $1 AND LOWER(code) = LOWER($2) AND id <> $3`,
        [tenantContext.tenantId, code, id]
      );
      if (dup.rows.length > 0) {
        throw new ConflictException(`Promo code "${code}" already exists.`);
      }
    }

    await this.db.query(
      `UPDATE offers
       SET location_id = $1,
           name = $2,
           description = $3,
           code = $4,
           offer_type = $5,
           discount_value = $6,
           max_discount_minor = $7,
           min_order_minor = $8,
           usage_limit = $9,
           starts_at = $10,
           ends_at = $11,
           is_active = $12,
           updated_at = now()
       WHERE id = $13 AND tenant_id = $14`,
      [
        locationId,
        name,
        description,
        code,
        offerType,
        discountValue,
        maxDiscountMinor,
        minOrderMinor,
        usageLimit,
        startsAt.toISOString(),
        endsAt ? endsAt.toISOString() : null,
        isActive,
        id,
        tenantContext.tenantId,
      ]
    );

    const updated = await this.fetchOfferById(tenantContext.tenantId, id);
    if (!updated) {
      throw new NotFoundException('Offer not found after update.');
    }
    return updated;
  }

  async deleteOffer(
    tenantContext: TenantContextDto,
    id: string
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.fetchOfferById(tenantContext.tenantId, id);
    if (!existing) {
      throw new NotFoundException('Offer not found.');
    }

    await this.validateAuthorizedLocation(tenantContext, existing.locationId);

    await this.db.query(`DELETE FROM offers WHERE id = $1 AND tenant_id = $2`, [
      id,
      tenantContext.tenantId,
    ]);

    return { deleted: true, id };
  }

  // ---------------------------------------------------------------------------
  // Public / Customer Endpoints
  // ---------------------------------------------------------------------------

  async getPublicActiveOffers(
    tenantSlug: string,
    locationId?: string
  ): Promise<PublicOfferDto[]> {
    const tenantRes = await this.db.query<{ id: string }>(
      `SELECT id FROM tenants WHERE slug = $1 AND status = 'ACTIVE'`,
      [tenantSlug.trim()]
    );
    if (tenantRes.rows.length === 0) {
      throw new NotFoundException('Restaurant not found.');
    }
    const tenantId = tenantRes.rows[0].id;

    const params: any[] = [tenantId];
    let locationClause = '';
    if (locationId) {
      params.push(locationId);
      locationClause = `AND (location_id IS NULL OR location_id = $2)`;
    }

    const res = await this.db.query<OfferDbRow>(
      `SELECT *
       FROM offers
       WHERE tenant_id = $1
         AND is_active = true
         AND starts_at <= now()
         AND (ends_at IS NULL OR ends_at >= now())
         AND (usage_limit IS NULL OR usage_count < usage_limit)
         ${locationClause}
       ORDER BY min_order_minor ASC, created_at DESC`,
      params
    );

    return res.rows.map((r) => this.mapRowToPublicDto(r));
  }

  async validateOfferForSession(
    dto: ValidateOfferRequestDto
  ): Promise<ValidateOfferResponseDto> {
    if (!dto.sessionToken || dto.sessionToken.trim() === '') {
      throw new BadRequestException('Session token is required.');
    }
    if (!dto.offerCode && !dto.offerId) {
      throw new BadRequestException('Either offerCode or offerId is required.');
    }

    const sessionRes = await this.db.query<{
      tenant_id: string;
      location_id: string;
      status: string;
    }>(
      `SELECT tenant_id, location_id, status FROM table_sessions WHERE session_token = $1`,
      [dto.sessionToken.trim()]
    );

    if (sessionRes.rows.length === 0) {
      throw new NotFoundException('Invalid or expired table session.');
    }
    const session = sessionRes.rows[0];
    if (session.status !== 'OPEN') {
      return {
        valid: false,
        offer: null,
        discountMinor: 0,
        reason: `Table session is ${session.status.toLowerCase()}.`,
      };
    }

    let offerRes;
    if (dto.offerId) {
      offerRes = await this.db.query<OfferDbRow>(
        `SELECT * FROM offers WHERE tenant_id = $1 AND id = $2`,
        [session.tenant_id, dto.offerId]
      );
    } else {
      offerRes = await this.db.query<OfferDbRow>(
        `SELECT * FROM offers WHERE tenant_id = $1 AND LOWER(code) = LOWER($2)`,
        [session.tenant_id, (dto.offerCode || '').trim()]
      );
    }

    if (offerRes.rows.length === 0) {
      return {
        valid: false,
        offer: null,
        discountMinor: 0,
        reason: 'Offer or promo code not found.',
      };
    }

    const offerRow = offerRes.rows[0];
    const evalResult = evaluateOfferEligibilityAndDiscount(
      offerRow,
      session.location_id,
      Math.max(0, Number(dto.subtotalMinor || 0))
    );

    return {
      valid: evalResult.valid,
      offer: evalResult.valid ? this.mapRowToPublicDto(offerRow) : null,
      discountMinor: evalResult.discountMinor,
      reason: evalResult.reason,
    };
  }
}
