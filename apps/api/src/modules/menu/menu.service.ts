import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type {
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateMenuItemDto,
  UpdateMenuItemDto,
  MenuCategoryDto,
  MenuItemDto,
  CreateModifierGroupDto,
  CreateModifierOptionDto,
  ModifierGroupDto,
  MenuItemModifierDto,
  MenuItemVariantDto,
  MenuItemMealComponentDto,
  MenuItemAddonInputDto,
} from '@restaurant-saas/contracts';

@Injectable()
export class MenuService {
  constructor(private readonly db: DatabaseService) {}

  // ---------------------------------------------------------------------------
  // Categories Management (FR-OWN-01)
  // ---------------------------------------------------------------------------

  async listCategories(tenantId: string): Promise<MenuCategoryDto[]> {
    const res = await this.db.query(
      `SELECT 
         c.id,
         c.name,
         c.slug,
         c.description,
         c.display_order,
         c.is_active,
         COUNT(i.id)::int AS items_count
       FROM menu_categories c
       LEFT JOIN menu_items i ON i.category_id = c.id
       WHERE c.tenant_id = $1
       GROUP BY c.id
       ORDER BY c.display_order ASC, c.name ASC`,
      [tenantId]
    );

    return res.rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || undefined,
      displayOrder: row.display_order,
      isActive: row.is_active,
      itemsCount: row.items_count,
      items: [],
    }));
  }

  async createCategory(
    tenantId: string,
    locationId: string | undefined,
    dto: CreateCategoryDto
  ): Promise<MenuCategoryDto> {
    const slug = dto.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const res = await this.db.query(
      `INSERT INTO menu_categories (tenant_id, location_id, name, slug, description, display_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id, name, slug, description, display_order, is_active`,
      [
        tenantId,
        locationId || null,
        dto.name.trim(),
        slug || 'category',
        dto.description || null,
        dto.displayOrder ?? 0,
      ]
    );

    const row = res.rows[0];
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || undefined,
      displayOrder: row.display_order,
      isActive: row.is_active,
      itemsCount: 0,
      items: [],
    };
  }

  async updateCategory(
    tenantId: string,
    id: string,
    dto: UpdateCategoryDto
  ): Promise<MenuCategoryDto> {
    const existing = await this.db.query(
      `SELECT id FROM menu_categories WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (existing.rows.length === 0) {
      throw new NotFoundException('Category not found');
    }

    const updates: string[] = [];
    const values: any[] = [id, tenantId];
    let idx = 3;

    if (dto.name !== undefined) {
      updates.push(`name = $${idx++}`);
      values.push(dto.name.trim());
      const slug = dto.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      updates.push(`slug = $${idx++}`);
      values.push(slug || 'category');
    }
    if (dto.description !== undefined) {
      updates.push(`description = $${idx++}`);
      values.push(dto.description);
    }
    if (dto.displayOrder !== undefined) {
      updates.push(`display_order = $${idx++}`);
      values.push(dto.displayOrder);
    }
    if (dto.isActive !== undefined) {
      updates.push(`is_active = $${idx++}`);
      values.push(dto.isActive);
    }

    if (updates.length === 0) {
      throw new BadRequestException('No fields to update');
    }

    updates.push(`updated_at = now()`);

    const query = `
      UPDATE menu_categories
      SET ${updates.join(', ')}
      WHERE id = $1 AND tenant_id = $2
      RETURNING id, name, slug, description, display_order, is_active
    `;

    const res = await this.db.query(query, values);
    const row = res.rows[0];
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || undefined,
      displayOrder: row.display_order,
      isActive: row.is_active,
      items: [],
    };
  }

  async deleteCategory(tenantId: string, id: string): Promise<{ success: boolean }> {
    const res = await this.db.query(
      `DELETE FROM menu_categories WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [id, tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Category not found');
    }
    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // Menu Items Management (FR-OWN-01, FR-ORD-03)
  // ---------------------------------------------------------------------------

  private async hydrateItemsDetails(
    tenantId: string,
    items: MenuItemDto[]
  ): Promise<MenuItemDto[]> {
    if (items.length === 0) return items;
    const itemIds = items.map((i) => i.id);

    const [variantsRes, componentsRes, modGroupsRes] = await Promise.all([
      this.db.query<any>(
        `SELECT * FROM menu_item_variants
         WHERE tenant_id = $1 AND item_id = ANY($2::uuid[])
         ORDER BY display_order ASC, created_at ASC`,
        [tenantId, itemIds]
      ),
      this.db.query<any>(
        `SELECT * FROM menu_item_meal_components
         WHERE tenant_id = $1 AND item_id = ANY($2::uuid[])
         ORDER BY display_order ASC, created_at ASC`,
        [tenantId, itemIds]
      ),
      this.db.query<any>(
        `SELECT img.item_id, mg.id AS group_id, mg.name AS group_name,
                mg.min_selection, mg.max_selection, mg.is_required,
                m.id AS mod_id, m.name AS mod_name, m.price_minor, m.is_available
         FROM item_modifier_groups img
         JOIN modifier_groups mg ON mg.id = img.group_id
         LEFT JOIN item_modifiers m ON m.group_id = mg.id
         WHERE mg.tenant_id = $1 AND img.item_id = ANY($2::uuid[])
         ORDER BY mg.created_at ASC, m.display_order ASC`,
        [tenantId, itemIds]
      ),
    ]);

    const variantsByItem = new Map<string, MenuItemVariantDto[]>();
    for (const v of variantsRes.rows) {
      const list = variantsByItem.get(v.item_id) || [];
      list.push({
        id: v.id,
        label: v.label,
        quantityValue: v.quantity_value !== null ? Number(v.quantity_value) : null,
        unit: v.unit || null,
        priceMinor: v.price_minor,
        isDefault: v.is_default,
        isAvailable: v.is_available,
        displayOrder: v.display_order,
      });
      variantsByItem.set(v.item_id, list);
    }

    const compsByItem = new Map<string, MenuItemMealComponentDto[]>();
    for (const c of componentsRes.rows) {
      const list = compsByItem.get(c.item_id) || [];
      list.push({
        id: c.id,
        componentName: c.component_name,
        quantityLabel: c.quantity_label,
        isOptional: c.is_optional,
        allowCustomerChoice: c.allow_customer_choice,
        choiceOptions: Array.isArray(c.choice_options) ? c.choice_options : [],
        extraPriceMinor: c.extra_price_minor,
        isAvailable: c.is_available,
        displayOrder: c.display_order,
      });
      compsByItem.set(c.item_id, list);
    }

    const groupsByItem = new Map<string, ModifierGroupDto[]>();
    for (const r of modGroupsRes.rows) {
      const groups = groupsByItem.get(r.item_id) || [];
      let grp = groups.find((g) => g.id === r.group_id);
      if (!grp) {
        grp = {
          id: r.group_id,
          name: r.group_name,
          minSelection: r.min_selection,
          maxSelection: r.max_selection,
          isRequired: r.is_required,
          modifiers: [],
        };
        groups.push(grp);
        groupsByItem.set(r.item_id, groups);
      }
      if (r.mod_id) {
        grp.modifiers.push({
          id: r.mod_id,
          name: r.mod_name,
          priceMinor: r.price_minor,
          isAvailable: r.is_available,
        });
      }
    }

    return items.map((item) => ({
      ...item,
      variants: variantsByItem.get(item.id) || [],
      mealComponents: compsByItem.get(item.id) || [],
      modifierGroups: groupsByItem.get(item.id) || [],
    }));
  }

  private async syncItemChildren(
    tenantId: string,
    itemId: string,
    variants?: CreateMenuItemDto['variants'],
    mealComponents?: CreateMenuItemDto['mealComponents'],
    addons?: MenuItemAddonInputDto[]
  ) {
    if (variants !== undefined) {
      const seenLabels = new Set<string>();
      for (const v of variants) {
        const lbl = v.label.trim().toLowerCase();
        if (!lbl) throw new BadRequestException('Variant label cannot be empty');
        if (seenLabels.has(lbl)) {
          throw new BadRequestException(`Duplicate serving size variant: ${v.label}`);
        }
        if (v.priceMinor < 0) {
          throw new BadRequestException(`Variant price must be >= 0 for ${v.label}`);
        }
        seenLabels.add(lbl);
      }

      await this.db.query(`DELETE FROM menu_item_variants WHERE item_id = $1 AND tenant_id = $2`, [
        itemId,
        tenantId,
      ]);
      for (let idx = 0; idx < variants.length; idx++) {
        const v = variants[idx];
        await this.db.query(
          `INSERT INTO menu_item_variants
             (tenant_id, item_id, label, quantity_value, unit, price_minor, is_default, is_available, display_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            tenantId,
            itemId,
            v.label.trim(),
            v.quantityValue ?? null,
            v.unit?.trim() || null,
            v.priceMinor,
            v.isDefault ?? idx === 0,
            v.isAvailable ?? true,
            idx,
          ]
        );
      }
    }

    if (mealComponents !== undefined) {
      for (const c of mealComponents) {
        if (!c.componentName.trim()) {
          throw new BadRequestException('Meal component name cannot be empty');
        }
        if ((c.extraPriceMinor ?? 0) < 0) {
          throw new BadRequestException('Meal component extra price must be >= 0');
        }
      }
      await this.db.query(
        `DELETE FROM menu_item_meal_components WHERE item_id = $1 AND tenant_id = $2`,
        [itemId, tenantId]
      );
      for (let idx = 0; idx < mealComponents.length; idx++) {
        const c = mealComponents[idx];
        await this.db.query(
          `INSERT INTO menu_item_meal_components
             (tenant_id, item_id, component_name, quantity_label, is_optional, allow_customer_choice, choice_options, extra_price_minor, is_available, display_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
          [
            tenantId,
            itemId,
            c.componentName.trim(),
            c.quantityLabel?.trim() || '1',
            Boolean(c.isOptional),
            Boolean(c.allowCustomerChoice),
            JSON.stringify(c.choiceOptions || []),
            c.extraPriceMinor ?? 0,
            c.isAvailable ?? true,
            idx,
          ]
        );
      }
    }

    if (addons !== undefined) {
      // Remove any existing item-specific "Add-ons" group links for this item
      const existingAddons = await this.db.query<{ group_id: string }>(
        `SELECT mg.id as group_id
         FROM item_modifier_groups img
         JOIN modifier_groups mg ON mg.id = img.group_id
         WHERE img.item_id = $1 AND mg.tenant_id = $2 AND mg.name = 'Add-ons'`,
        [itemId, tenantId]
      );
      for (const row of existingAddons.rows) {
        await this.db.query(`DELETE FROM item_modifier_groups WHERE item_id = $1 AND group_id = $2`, [
          itemId,
          row.group_id,
        ]);
      }

      const validAddons = addons.filter((a) => a.name && a.name.trim());
      if (validAddons.length > 0) {
        const grpRes = await this.db.query<{ id: string }>(
          `INSERT INTO modifier_groups (tenant_id, name, min_selection, max_selection, is_required)
           VALUES ($1, 'Add-ons', 0, $2, false)
           RETURNING id`,
          [tenantId, Math.max(10, validAddons.length)]
        );
        const groupId = grpRes.rows[0].id;
        for (let idx = 0; idx < validAddons.length; idx++) {
          const addon = validAddons[idx];
          if (addon.priceMinor < 0) {
            throw new BadRequestException(`Add-on price must be >= 0 for ${addon.name}`);
          }
          await this.db.query(
            `INSERT INTO item_modifiers (group_id, name, price_minor, is_available, display_order)
             VALUES ($1, $2, $3, $4, $5)`,
            [groupId, addon.name.trim(), addon.priceMinor, addon.isAvailable ?? true, idx]
          );
        }
        await this.db.query(
          `INSERT INTO item_modifier_groups (item_id, group_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [itemId, groupId]
        );
      }
    }
  }

  async listItems(tenantId: string, categoryId?: string): Promise<MenuItemDto[]> {
    let query = `
      SELECT 
        i.id,
        i.category_id,
        c.name AS category_name,
        i.name,
        i.description,
        i.base_price_minor,
        i.currency,
        i.image_url,
        i.is_available,
        i.is_vegetarian,
        i.preparation_time_minutes,
        i.display_order,
        i.item_type,
        i.food_type,
        i.spice_applicable,
        i.spice_level,
        i.custom_spice_label,
        i.available_days,
        i.availability_note
      FROM menu_items i
      JOIN menu_categories c ON c.id = i.category_id
      WHERE i.tenant_id = $1
    `;
    const params: any[] = [tenantId];

    if (categoryId) {
      query += ` AND i.category_id = $2`;
      params.push(categoryId);
    }

    query += ` ORDER BY c.display_order ASC, i.display_order ASC, i.name ASC`;

    const res = await this.db.query(query, params);

    const baseItems: MenuItemDto[] = res.rows.map((row: any) => ({
      id: row.id,
      categoryId: row.category_id,
      categoryName: row.category_name,
      name: row.name,
      description: row.description || undefined,
      basePriceMinor: row.base_price_minor,
      currency: row.currency || 'INR',
      imageUrl: row.image_url || undefined,
      isAvailable: row.is_available,
      isVegetarian: row.is_vegetarian,
      prepTimeMinutes: row.preparation_time_minutes,
      itemType: row.item_type || 'REGULAR_FOOD',
      foodType: row.food_type || (row.is_vegetarian ? 'VEG' : 'NON_VEG'),
      spiceApplicable: Boolean(row.spice_applicable),
      spiceLevel: row.spice_level || null,
      customSpiceLabel: row.custom_spice_label || null,
      availableDays: Array.isArray(row.available_days)
        ? row.available_days
        : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      availabilityNote: row.availability_note || null,
    }));

    return this.hydrateItemsDetails(tenantId, baseItems);
  }

  async createItem(
    tenantId: string,
    locationId: string | undefined,
    dto: CreateMenuItemDto
  ): Promise<MenuItemDto> {
    const effectiveBasePrice =
      dto.variants && dto.variants.length > 0 && (!dto.basePriceMinor || dto.basePriceMinor === 0)
        ? Math.min(...dto.variants.map((v) => v.priceMinor))
        : dto.basePriceMinor;

    if (effectiveBasePrice < 0) {
      throw new BadRequestException('Price must be greater than or equal to 0');
    }

    const catRes = await this.db.query(
      `SELECT name FROM menu_categories WHERE id = $1 AND tenant_id = $2`,
      [dto.categoryId, tenantId]
    );
    if (catRes.rows.length === 0) {
      throw new NotFoundException('Category not found');
    }
    const categoryName = catRes.rows[0].name;

    const foodType = dto.foodType || (dto.isVegetarian ? 'VEG' : 'NON_VEG');
    const isVeg = dto.isVegetarian ?? (foodType === 'VEG' || foodType === 'VEGAN');

    const res = await this.db.query(
      `INSERT INTO menu_items (
         tenant_id,
         location_id,
         category_id,
         name,
         description,
         base_price_minor,
         currency,
         is_available,
         is_vegetarian,
         preparation_time_minutes,
         image_url,
         item_type,
         food_type,
         spice_applicable,
         spice_level,
         custom_spice_label,
         available_days,
         availability_note
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'INR', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17)
       RETURNING *`,
      [
        tenantId,
        locationId || null,
        dto.categoryId,
        dto.name.trim(),
        dto.description || null,
        effectiveBasePrice,
        dto.isAvailable ?? true,
        isVeg,
        dto.prepTimeMinutes ?? 15,
        dto.imageUrl || null,
        dto.itemType || 'REGULAR_FOOD',
        foodType,
        Boolean(dto.spiceApplicable),
        dto.spiceApplicable ? dto.spiceLevel || 'MEDIUM' : null,
        dto.spiceApplicable && dto.spiceLevel === 'CUSTOM' ? dto.customSpiceLabel || null : null,
        JSON.stringify(dto.availableDays || ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']),
        dto.availabilityNote || null,
      ]
    );

    const row = res.rows[0];
    await this.syncItemChildren(tenantId, row.id, dto.variants, dto.mealComponents, dto.addons);

    const [hydrated] = await this.hydrateItemsDetails(tenantId, [
      {
        id: row.id,
        categoryId: row.category_id,
        categoryName,
        name: row.name,
        description: row.description || undefined,
        basePriceMinor: row.base_price_minor,
        currency: row.currency,
        isAvailable: row.is_available,
        isVegetarian: row.is_vegetarian,
        prepTimeMinutes: row.preparation_time_minutes,
        imageUrl: row.image_url || undefined,
        itemType: row.item_type,
        foodType: row.food_type,
        spiceApplicable: row.spice_applicable,
        spiceLevel: row.spice_level,
        customSpiceLabel: row.custom_spice_label,
        availableDays: row.available_days,
        availabilityNote: row.availability_note,
      },
    ]);
    return hydrated;
  }

  async updateItem(
    tenantId: string,
    id: string,
    dto: UpdateMenuItemDto
  ): Promise<MenuItemDto> {
    const existing = await this.db.query(
      `SELECT id, category_id FROM menu_items WHERE id = $1 AND tenant_id = $2`,
      [id, tenantId]
    );
    if (existing.rows.length === 0) {
      throw new NotFoundException('Menu item not found');
    }

    const updates: string[] = [];
    const values: any[] = [id, tenantId];
    let idx = 3;

    if (dto.categoryId !== undefined) {
      const catCheck = await this.db.query(
        `SELECT id FROM menu_categories WHERE id = $1 AND tenant_id = $2`,
        [dto.categoryId, tenantId]
      );
      if (catCheck.rows.length === 0) {
        throw new NotFoundException('Selected category not found');
      }
      updates.push(`category_id = $${idx++}`);
      values.push(dto.categoryId);
    }
    if (dto.name !== undefined) {
      updates.push(`name = $${idx++}`);
      values.push(dto.name.trim());
    }
    if (dto.description !== undefined) {
      updates.push(`description = $${idx++}`);
      values.push(dto.description);
    }
    if (dto.basePriceMinor !== undefined) {
      if (dto.basePriceMinor < 0) throw new BadRequestException('Price must be >= 0');
      updates.push(`base_price_minor = $${idx++}`);
      values.push(dto.basePriceMinor);
    }
    if (dto.isVegetarian !== undefined) {
      updates.push(`is_vegetarian = $${idx++}`);
      values.push(dto.isVegetarian);
    }
    if (dto.prepTimeMinutes !== undefined) {
      updates.push(`preparation_time_minutes = $${idx++}`);
      values.push(dto.prepTimeMinutes);
    }
    if (dto.imageUrl !== undefined) {
      updates.push(`image_url = $${idx++}`);
      values.push(dto.imageUrl);
    }
    if (dto.isAvailable !== undefined) {
      updates.push(`is_available = $${idx++}`);
      values.push(dto.isAvailable);
    }
    if (dto.itemType !== undefined) {
      updates.push(`item_type = $${idx++}`);
      values.push(dto.itemType);
    }
    if (dto.foodType !== undefined) {
      updates.push(`food_type = $${idx++}`);
      values.push(dto.foodType);
      if (dto.isVegetarian === undefined) {
        updates.push(`is_vegetarian = $${idx++}`);
        values.push(dto.foodType === 'VEG' || dto.foodType === 'VEGAN');
      }
    }
    if (dto.spiceApplicable !== undefined) {
      updates.push(`spice_applicable = $${idx++}`);
      values.push(dto.spiceApplicable);
    }
    if (dto.spiceLevel !== undefined) {
      updates.push(`spice_level = $${idx++}`);
      values.push(dto.spiceLevel);
    }
    if (dto.customSpiceLabel !== undefined) {
      updates.push(`custom_spice_label = $${idx++}`);
      values.push(dto.customSpiceLabel);
    }
    if (dto.availableDays !== undefined) {
      updates.push(`available_days = $${idx++}::jsonb`);
      values.push(JSON.stringify(dto.availableDays));
    }
    if (dto.availabilityNote !== undefined) {
      updates.push(`availability_note = $${idx++}`);
      values.push(dto.availabilityNote);
    }

    const hasChildrenUpdates =
      dto.variants !== undefined || dto.mealComponents !== undefined || dto.addons !== undefined;

    if (updates.length === 0 && !hasChildrenUpdates) {
      throw new BadRequestException('No fields to update');
    }

    updates.push(`updated_at = now()`);

    const query = `
      UPDATE menu_items
      SET ${updates.join(', ')}
      WHERE id = $1 AND tenant_id = $2
      RETURNING *
    `;

    const res = await this.db.query(query, values);
    const row = res.rows[0];

    await this.syncItemChildren(tenantId, id, dto.variants, dto.mealComponents, dto.addons);

    const catRes = await this.db.query(
      `SELECT name FROM menu_categories WHERE id = $1`,
      [row.category_id]
    );

    const [hydrated] = await this.hydrateItemsDetails(tenantId, [
      {
        id: row.id,
        categoryId: row.category_id,
        categoryName: catRes.rows[0]?.name || '',
        name: row.name,
        description: row.description || undefined,
        basePriceMinor: row.base_price_minor,
        currency: row.currency,
        isAvailable: row.is_available,
        isVegetarian: row.is_vegetarian,
        prepTimeMinutes: row.preparation_time_minutes,
        imageUrl: row.image_url || undefined,
        itemType: row.item_type,
        foodType: row.food_type,
        spiceApplicable: row.spice_applicable,
        spiceLevel: row.spice_level,
        customSpiceLabel: row.custom_spice_label,
        availableDays: row.available_days,
        availabilityNote: row.availability_note,
      },
    ]);
    return hydrated;
  }

  async toggleAvailability(
    tenantId: string,
    id: string,
    isAvailable: boolean
  ): Promise<{ id: string; isAvailable: boolean }> {
    const res = await this.db.query(
      `UPDATE menu_items
       SET is_available = $1, updated_at = now()
       WHERE id = $2 AND tenant_id = $3
       RETURNING id, is_available`,
      [isAvailable, id, tenantId]
    );

    if (res.rows.length === 0) {
      throw new NotFoundException('Menu item not found');
    }

    return {
      id: res.rows[0].id,
      isAvailable: res.rows[0].is_available,
    };
  }

  async deleteItem(tenantId: string, id: string): Promise<{ success: boolean }> {
    const res = await this.db.query(
      `DELETE FROM menu_items WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [id, tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Menu item not found');
    }
    return { success: true };
  }

  // ---------------------------------------------------------------------------
  // Modifiers & Variants Management (FR-ORD-03)
  // ---------------------------------------------------------------------------

  async listModifierGroups(tenantId: string): Promise<ModifierGroupDto[]> {
    const groupRes = await this.db.query(
      `SELECT id, name, min_selection, max_selection, is_required
       FROM modifier_groups
       WHERE tenant_id = $1
       ORDER BY name ASC`,
      [tenantId]
    );

    const groups: ModifierGroupDto[] = [];

    for (const g of groupRes.rows) {
      const itemsRes = await this.db.query(
        `SELECT id, name, price_minor, is_available
         FROM item_modifiers
         WHERE group_id = $1
         ORDER BY display_order ASC, name ASC`,
        [g.id]
      );

      groups.push({
        id: g.id,
        name: g.name,
        minSelection: g.min_selection,
        maxSelection: g.max_selection,
        isRequired: g.is_required,
        modifiers: itemsRes.rows.map((m: any) => ({
          id: m.id,
          name: m.name,
          priceMinor: m.price_minor,
          isAvailable: m.is_available,
        })),
      });
    }

    return groups;
  }

  async createModifierGroup(tenantId: string, dto: CreateModifierGroupDto): Promise<ModifierGroupDto> {
    const res = await this.db.query(
      `INSERT INTO modifier_groups (tenant_id, name, min_selection, max_selection, is_required)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, min_selection, max_selection, is_required`,
      [
        tenantId,
        dto.name.trim(),
        dto.minSelection ?? 0,
        dto.maxSelection ?? 1,
        dto.isRequired ?? false,
      ]
    );

    const row = res.rows[0];
    return {
      id: row.id,
      name: row.name,
      minSelection: row.min_selection,
      maxSelection: row.max_selection,
      isRequired: row.is_required,
      modifiers: [],
    };
  }

  async deleteModifierGroup(tenantId: string, id: string): Promise<{ success: boolean }> {
    const res = await this.db.query(
      `DELETE FROM modifier_groups WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [id, tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Modifier group not found');
    }
    return { success: true };
  }

  async createModifierOption(
    tenantId: string,
    groupId: string,
    dto: CreateModifierOptionDto
  ): Promise<MenuItemModifierDto> {
    const groupCheck = await this.db.query(
      `SELECT id FROM modifier_groups WHERE id = $1 AND tenant_id = $2`,
      [groupId, tenantId]
    );
    if (groupCheck.rows.length === 0) {
      throw new NotFoundException('Modifier group not found');
    }

    const res = await this.db.query(
      `INSERT INTO item_modifiers (group_id, name, price_minor, is_available, display_order)
       VALUES ($1, $2, $3, $4, 0)
       RETURNING id, name, price_minor, is_available`,
      [groupId, dto.name.trim(), dto.priceMinor, dto.isAvailable ?? true]
    );

    const row = res.rows[0];
    return {
      id: row.id,
      name: row.name,
      priceMinor: row.price_minor,
      isAvailable: row.is_available,
    };
  }

  async deleteModifierOption(tenantId: string, id: string): Promise<{ success: boolean }> {
    // Verify tenant ownership via modifier group
    const res = await this.db.query(
      `DELETE FROM item_modifiers
       WHERE id = $1 AND group_id IN (SELECT id FROM modifier_groups WHERE tenant_id = $2)
       RETURNING id`,
      [id, tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Modifier option not found');
    }
    return { success: true };
  }

  async toggleModifierOptionAvailability(
    tenantId: string,
    id: string,
    isAvailable: boolean
  ): Promise<{ id: string; isAvailable: boolean }> {
    const res = await this.db.query(
      `UPDATE item_modifiers
       SET is_available = $1
       WHERE id = $2 AND group_id IN (SELECT id FROM modifier_groups WHERE tenant_id = $3)
       RETURNING id, is_available`,
      [isAvailable, id, tenantId]
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Modifier option not found');
    }
    return { id: res.rows[0].id, isAvailable: res.rows[0].is_available };
  }

  async syncOutlets(tenantId: string): Promise<{ success: boolean; syncedAt: string; outletsCount: number }> {
    const locRes = await this.db.query(
      `SELECT count(*)::int as count FROM locations WHERE tenant_id = $1 AND status = 'ACTIVE'`,
      [tenantId]
    );
    return {
      success: true,
      syncedAt: new Date().toISOString(),
      outletsCount: locRes.rows[0]?.count || 0,
    };
  }
}
