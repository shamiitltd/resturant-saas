import {
  OffersService,
  evaluateOfferEligibilityAndDiscount,
  type OfferDbRow,
} from '../src/modules/offers/offers.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { TenantContextDto } from '@restaurant-saas/contracts';

describe('OffersService - Phase G Offers, Coupons & Promotions', () => {
  let service: OffersService;
  let mockDb: any;

  const TENANT_A = '11111111-1111-1111-1111-111111111111';
  const TENANT_B = '99999999-9999-9999-9999-999999999999';
  const LOC_A1 = '22222222-2222-2222-2222-222222222222';
  const LOC_A2 = '33333333-3333-3333-3333-333333333333';
  const OFFER_1 = '44444444-4444-4444-4444-444444444444';

  const ownerCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A1,
    actorType: 'TENANT_USER',
    actorId: 'owner-1',
    membershipId: 'mem-owner',
    roleCodes: ['OWNER'],
    permissions: ['*'],
    requestId: 'req-1',
  };

  const branchManagerCtx: TenantContextDto = {
    tenantId: TENANT_A,
    locationId: LOC_A1,
    actorType: 'TENANT_USER',
    actorId: 'mgr-1',
    membershipId: 'mem-mgr',
    roleCodes: ['MANAGER'],
    permissions: ['offers.manage'],
    requestId: 'req-2',
  };

  const makeOfferRow = (overrides: Partial<OfferDbRow> = {}): OfferDbRow => ({
    id: OFFER_1,
    tenant_id: TENANT_A,
    location_id: null,
    location_name: null,
    name: 'Flat 20% Off',
    description: '20% off orders above ₹500',
    code: 'FLAT20',
    offer_type: 'PERCENTAGE',
    discount_value: 20,
    max_discount_minor: 20000, // ₹200 cap
    min_order_minor: 50000, // ₹500 min
    usage_limit: 100,
    usage_count: 10,
    starts_at: new Date('2026-11-01T00:00:00Z'),
    ends_at: new Date('2026-12-31T23:59:59Z'),
    is_active: true,
    total_discount_given_minor: '150000',
    created_at: new Date('2026-11-01T00:00:00Z'),
    updated_at: new Date('2026-11-01T00:00:00Z'),
    ...overrides,
  });

  beforeEach(() => {
    mockDb = {
      query: jest.fn(),
      transaction: jest.fn(async (cb) => cb({ query: jest.fn() })),
    };
    service = new OffersService(mockDb);
  });

  describe('evaluateOfferEligibilityAndDiscount', () => {
    const now = new Date('2026-11-29T12:00:00Z');

    it('calculates percentage discount with max cap', () => {
      const offer = makeOfferRow();
      // 20% of ₹1500 (150000 minor) = ₹300 (30000), capped at ₹200 (20000)
      const res = evaluateOfferEligibilityAndDiscount(offer, LOC_A1, 150000, now);
      expect(res).toEqual({ valid: true, discountMinor: 20000 });
    });

    it('calculates flat discount and caps at subtotalMinor', () => {
      const offer = makeOfferRow({
        offer_type: 'FLAT',
        discount_value: 10000, // ₹100
        min_order_minor: 0,
      });
      expect(evaluateOfferEligibilityAndDiscount(offer, LOC_A1, 8000, now)).toEqual({
        valid: true,
        discountMinor: 8000,
      });
    });

    it('rejects inactive, scheduled, expired, wrong-branch, below-min, and quota-exhausted offers', () => {
      expect(
        evaluateOfferEligibilityAndDiscount(makeOfferRow({ is_active: false }), LOC_A1, 100000, now).valid
      ).toBe(false);

      expect(
        evaluateOfferEligibilityAndDiscount(
          makeOfferRow({ starts_at: new Date('2026-12-05T00:00:00Z') }),
          LOC_A1,
          100000,
          now
        ).valid
      ).toBe(false);

      expect(
        evaluateOfferEligibilityAndDiscount(
          makeOfferRow({ ends_at: new Date('2026-11-15T00:00:00Z') }),
          LOC_A1,
          100000,
          now
        ).valid
      ).toBe(false);

      expect(
        evaluateOfferEligibilityAndDiscount(makeOfferRow({ location_id: LOC_A2 }), LOC_A1, 100000, now).valid
      ).toBe(false);

      expect(
        evaluateOfferEligibilityAndDiscount(makeOfferRow({ min_order_minor: 50000 }), LOC_A1, 40000, now).valid
      ).toBe(false);

      expect(
        evaluateOfferEligibilityAndDiscount(
          makeOfferRow({ usage_limit: 10, usage_count: 10 }),
          LOC_A1,
          100000,
          now
        ).valid
      ).toBe(false);
    });
  });

  it('lists offers and computes summary metrics', async () => {
    mockDb.query.mockResolvedValueOnce({
      rows: [
        makeOfferRow({ id: 'o1', code: 'FLAT20', usage_count: 5, total_discount_given_minor: 25000 }),
        makeOfferRow({
          id: 'o2',
          code: null,
          starts_at: new Date('2099-01-01T00:00:00Z'),
          ends_at: null,
          usage_count: 0,
          total_discount_given_minor: 0,
        }),
      ],
    });

    const result = await service.listOffers(ownerCtx);
    expect(result.offers).toHaveLength(2);
    expect(result.metrics).toEqual({
      totalOffers: 2,
      activeCount: 1,
      scheduledCount: 1,
      couponCodesCount: 1,
      totalRedemptions: 5,
      totalDiscountGivenMinor: 25000,
    });
  });

  it('rejects duplicate promo code per tenant', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [{ id: 'existing-offer' }] });

    await expect(
      service.createOffer(ownerCtx, {
        name: 'Duplicate Code',
        code: 'flat20',
        offerType: 'PERCENTAGE',
        discountValue: 15,
      })
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invalid percentage > 100 or end date before start date', async () => {
    await expect(
      service.createOffer(ownerCtx, {
        name: 'Too Big',
        offerType: 'PERCENTAGE',
        discountValue: 120,
      })
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createOffer(ownerCtx, {
        name: 'Bad Dates',
        offerType: 'FLAT',
        discountValue: 5000,
        startsAt: '2026-12-10T00:00:00Z',
        endsAt: '2026-12-01T00:00:00Z',
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces tenant and branch isolation', async () => {
    mockDb.query.mockResolvedValueOnce({ rows: [] });
    await expect(
      service.updateOffer({ ...ownerCtx, tenantId: TENANT_B }, OFFER_1, { name: 'Hacked' })
    ).rejects.toThrow(NotFoundException);

    mockDb.query.mockResolvedValueOnce({ rows: [{ id: LOC_A2 }] });
    await expect(service.listOffers(branchManagerCtx, LOC_A2)).rejects.toThrow(
      ForbiddenException
    );
  });

  it('validates promo code for an active customer table session', async () => {
    mockDb.query
      .mockResolvedValueOnce({
        rows: [{ tenant_id: TENANT_A, location_id: LOC_A1, status: 'OPEN' }],
      })
      .mockResolvedValueOnce({
        rows: [makeOfferRow({ code: 'FLAT20', offer_type: 'PERCENTAGE', discount_value: 20, max_discount_minor: 20000, min_order_minor: 50000 })],
      });

    const res = await service.validateOfferForSession({
      sessionToken: 'sess-123',
      offerCode: 'flat20',
      subtotalMinor: 80000,
    });

    expect(res.valid).toBe(true);
    expect(res.discountMinor).toBe(16000);
    expect(res.offer?.code).toBe('FLAT20');
  });
});
