import { BadRequestException } from '@nestjs/common';
import { MenuService } from '../src/modules/menu/menu.service.js';
import { CustomerService } from '../src/modules/customer/customer.service.js';
import { DatabaseService } from '../src/database/database.service.js';

describe('Phase L: Rich Menu Items, Serving Variants, Meal Components & Ordering', () => {
  let menuService: MenuService;
  let customerService: CustomerService;
  let mockDbService: any;
  let mockClient: any;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
    };
    mockDbService = {
      query: jest.fn(),
      transaction: jest.fn(async (cb) => cb(mockClient)),
    };
    menuService = new MenuService(mockDbService as unknown as DatabaseService);
    customerService = new CustomerService(mockDbService as unknown as DatabaseService);
  });

  describe('MenuService validation & persistence', () => {
    it('rejects duplicate serving size variant labels on createItem', async () => {
      // Category ownership check passes
      mockDbService.query.mockResolvedValueOnce({
        rows: [{ id: 'cat-1', name: 'Beverages' }],
        rowCount: 1,
      });
      // Insert menu_items returns new id
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'item-1',
          category_id: 'cat-1',
          name: 'Cold Coffee',
          base_price_minor: 8000,
          currency: 'INR',
          is_available: true,
          is_vegetarian: true,
          item_type: 'BEVERAGE',
          food_type: 'VEG',
          spice_applicable: false,
          spice_level: null,
          custom_spice_label: null,
          available_days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          availability_note: null,
        }],
        rowCount: 1,
      });

      await expect(
        menuService.createItem('tenant-1', undefined, {
          categoryId: 'cat-1',
          name: 'Cold Coffee',
          basePriceMinor: 8000,
          itemType: 'BEVERAGE',
          variants: [
            { label: '250 ml', priceMinor: 8000 },
            { label: '250 ML', priceMinor: 9000 },
          ],
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects negative variant price on createItem', async () => {
      mockDbService.query.mockResolvedValueOnce({
        rows: [{ id: 'cat-1', name: 'Beverages' }],
        rowCount: 1,
      });
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'item-1',
          category_id: 'cat-1',
          name: 'Fresh Juice',
          base_price_minor: 6000,
          currency: 'INR',
          is_available: true,
          is_vegetarian: true,
          item_type: 'BEVERAGE',
          food_type: 'VEG',
          spice_applicable: false,
          spice_level: null,
          custom_spice_label: null,
          available_days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          availability_note: null,
        }],
        rowCount: 1,
      });

      await expect(
        menuService.createItem('tenant-1', undefined, {
          categoryId: 'cat-1',
          name: 'Fresh Juice',
          basePriceMinor: 6000,
          itemType: 'BEVERAGE',
          variants: [{ label: '200 ml', priceMinor: -100 }],
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('creates a Thali with meal components, spice level, and hydrates children', async () => {
      // 1. Category check
      mockDbService.query.mockResolvedValueOnce({
        rows: [{ id: 'cat-thali', name: 'Thalis' }],
        rowCount: 1,
      });
      // 2. Insert menu_items
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'item-thali-1',
          category_id: 'cat-thali',
          name: 'North Indian Special Thali',
          description: 'Complete meal',
          base_price_minor: 28000,
          currency: 'INR',
          is_available: true,
          is_vegetarian: true,
          preparation_time_minutes: 20,
          item_type: 'THALI',
          food_type: 'VEG',
          spice_applicable: true,
          spice_level: 'MEDIUM',
          custom_spice_label: null,
          available_days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          availability_note: null,
        }],
        rowCount: 1,
      });
      // 3. Delete existing meal components & insert 2 components
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      // 4. hydrateItemsDetails: variants, components, modifier groups
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      mockDbService.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'mc-1',
            item_id: 'item-thali-1',
            component_name: 'Roti',
            quantity_label: '2 pcs',
            is_optional: false,
            allow_customer_choice: false,
            choice_options: [],
            extra_price_minor: 0,
            is_available: true,
            display_order: 0,
          },
          {
            id: 'mc-2',
            item_id: 'item-thali-1',
            component_name: 'Raita',
            quantity_label: '1 bowl',
            is_optional: true,
            allow_customer_choice: false,
            choice_options: [],
            extra_price_minor: 2500,
            is_available: true,
            display_order: 1,
          },
        ],
        rowCount: 2,
      });
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const result = await menuService.createItem('tenant-1', undefined, {
        categoryId: 'cat-thali',
        name: 'North Indian Special Thali',
        basePriceMinor: 28000,
        itemType: 'THALI',
        foodType: 'VEG',
        spiceApplicable: true,
        spiceLevel: 'MEDIUM',
        mealComponents: [
          {
            componentName: 'Roti',
            quantityLabel: '2 pcs',
            isOptional: false,
            allowCustomerChoice: false,
            choiceOptions: [],
            extraPriceMinor: 0,
          },
          {
            componentName: 'Raita',
            quantityLabel: '1 bowl',
            isOptional: true,
            allowCustomerChoice: false,
            choiceOptions: [],
            extraPriceMinor: 2500,
          },
        ],
      });

      expect(result.itemType).toBe('THALI');
      expect(result.spiceApplicable).toBe(true);
      expect(result.spiceLevel).toBe('MEDIUM');
      expect(result.mealComponents).toHaveLength(2);
      expect(result.mealComponents?.[1].extraPriceMinor).toBe(2500);
    });
  });

  describe('CustomerService.createCustomerOrder server-side variant & meal pricing', () => {
    it('computes authoritative subtotal from variant priceMinor and optional meal component extraPriceMinor', async () => {
      // 1. Session lookup (this.db.query)
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'sess-1',
          tenant_id: 'tenant-1',
          location_id: 'loc-1',
          table_id: 'table-1',
          table_code: 'T4',
          table_label: 'Table 4',
          session_status: 'OPEN',
          tax_rate_percent: 5,
        }],
        rowCount: 1,
      });
      // 2. Idempotency check (this.db.query)
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      // 3. Menu item lookup (this.db.query)
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'item-coffee',
          name: 'Cold Coffee',
          base_price_minor: 8000,
          is_available: true,
          tenant_id: 'tenant-1',
        }],
        rowCount: 1,
      });
      // 4. Modifier groups lookup (this.db.query)
      mockDbService.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
      // 5. Variant lookup (500 ml = ₹140 = 14000 minor)
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'var-500ml',
          label: '500 ml',
          price_minor: 14000,
          is_available: true,
        }],
        rowCount: 1,
      });
      // 6. Meal component extra lookup (+₹25 = 2500 minor)
      mockDbService.query.mockResolvedValueOnce({
        rows: [{
          id: 'mc-extra',
          component_name: 'Ice Cream Scoop',
          extra_price_minor: 2500,
          is_optional: true,
          is_available: true,
        }],
        rowCount: 1,
      });

      // Transaction queries (mockClient.query):
      // 7. Insert order
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 'order-1' }],
        rowCount: 1,
      });
      // 8. Insert order_item
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 'oi-1' }],
        rowCount: 1,
      });
      // 9. Insert order_status_events
      mockClient.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
      // 10. Insert notification_outbox
      mockClient.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });

      const getOrderSpy = jest
        .spyOn(customerService as any, 'getOrderByIdInternal')
        .mockResolvedValueOnce({
          orderId: 'order-1',
          orderNumber: 'ORD-1001',
          orderStatus: 'PLACED',
          subtotalMinor: 33000,
          taxMinor: 1650,
          discountMinor: 0,
          totalMinor: 34650,
          items: [],
        });

      const res = await customerService.createCustomerOrder({
        sessionToken: 'tok-1',
        idempotencyKey: 'idem-1',
        items: [
          {
            itemId: 'item-coffee',
            variantId: 'var-500ml',
            selectedMealComponentIds: ['mc-extra'],
            quantity: 2,
            modifierIds: [],
          },
        ],
      });

      // Verify authoritative server-side calculation passed to INSERT INTO orders:
      // Unit = 14000 + 2500 = 16500; qty 2 => subtotal = 33000; tax 5% = 1650; total = 34650
      const orderInsertArgs = mockClient.query.mock.calls[0][1];
      expect(orderInsertArgs).toContain(33000);
      expect(orderInsertArgs).toContain(1650);
      expect(orderInsertArgs).toContain(34650);
      expect(getOrderSpy).toHaveBeenCalledWith('order-1');
      expect(res.totalMinor).toBe(34650);
    });
  });
});
