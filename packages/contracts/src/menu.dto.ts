export type MenuItemType =
  | 'REGULAR_FOOD'
  | 'BEVERAGE'
  | 'THALI'
  | 'COMBO_MEAL'
  | 'BREAKFAST_COMBO'
  | 'LUNCH_MEAL'
  | 'DINNER_MEAL'
  | 'FIXED_MEAL'
  | 'CUSTOM_MEAL';

export type FoodType = 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';

export type SpiceLevel =
  | 'NO_SPICE'
  | 'MILD'
  | 'MEDIUM'
  | 'SPICY'
  | 'EXTRA_SPICY'
  | 'CUSTOM';

export interface MenuItemModifierDto {
  id: string;
  name: string;
  priceMinor: number;
  isAvailable: boolean;
}

export type ItemModifierDto = MenuItemModifierDto;

export interface ModifierGroupDto {
  id: string;
  name: string;
  minSelection: number;
  maxSelection: number;
  isRequired: boolean;
  modifiers: MenuItemModifierDto[];
}

export interface MenuItemVariantDto {
  id: string;
  label: string;
  quantityValue?: number | null;
  unit?: string | null;
  priceMinor: number;
  isDefault: boolean;
  isAvailable: boolean;
  displayOrder?: number;
}

export interface MenuItemMealComponentDto {
  id: string;
  componentName: string;
  quantityLabel: string;
  isOptional: boolean;
  allowCustomerChoice: boolean;
  choiceOptions: string[];
  extraPriceMinor: number;
  isAvailable: boolean;
  displayOrder?: number;
}

export interface MenuItemAddonInputDto {
  id?: string;
  name: string;
  priceMinor: number;
  isAvailable?: boolean;
}

export interface MenuItemDto {
  id: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  description?: string;
  basePriceMinor: number;
  currency: string;
  imageUrl?: string;
  isAvailable: boolean;
  isVegetarian: boolean;
  prepTimeMinutes: number;
  itemType?: MenuItemType;
  foodType?: FoodType;
  spiceApplicable?: boolean;
  spiceLevel?: SpiceLevel | null;
  customSpiceLabel?: string | null;
  availableDays?: string[];
  availabilityNote?: string | null;
  variants?: MenuItemVariantDto[];
  mealComponents?: MenuItemMealComponentDto[];
  modifierGroups?: ModifierGroupDto[];
}

export interface MenuCategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
  itemsCount?: number;
  items: MenuItemDto[];
}

export interface PublicMenuResponseDto {
  tenantName: string;
  tenantSlug: string;
  locationName: string;
  currency: string;
  taxRatePercent: number | null;
  categories: MenuCategoryDto[];
}

// ==========================================
// Owner Menu Management DTOs (FR-OWN-01)
// ==========================================
export interface CreateCategoryDto {
  name: string;
  description?: string;
  displayOrder?: number;
}

export interface UpdateCategoryDto {
  name?: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface CreateMenuItemDto {
  categoryId: string;
  name: string;
  description?: string;
  basePriceMinor: number;
  isVegetarian?: boolean;
  prepTimeMinutes?: number;
  imageUrl?: string;
  isAvailable?: boolean;
  itemType?: MenuItemType;
  foodType?: FoodType;
  spiceApplicable?: boolean;
  spiceLevel?: SpiceLevel | null;
  customSpiceLabel?: string | null;
  availableDays?: string[];
  availabilityNote?: string | null;
  variants?: Array<Omit<MenuItemVariantDto, 'id'> & { id?: string }>;
  mealComponents?: Array<Omit<MenuItemMealComponentDto, 'id'> & { id?: string }>;
  addons?: MenuItemAddonInputDto[];
}

export interface UpdateMenuItemDto {
  categoryId?: string;
  name?: string;
  description?: string;
  basePriceMinor?: number;
  isVegetarian?: boolean;
  prepTimeMinutes?: number;
  imageUrl?: string;
  isAvailable?: boolean;
  itemType?: MenuItemType;
  foodType?: FoodType;
  spiceApplicable?: boolean;
  spiceLevel?: SpiceLevel | null;
  customSpiceLabel?: string | null;
  availableDays?: string[];
  availabilityNote?: string | null;
  variants?: Array<Omit<MenuItemVariantDto, 'id'> & { id?: string }>;
  mealComponents?: Array<Omit<MenuItemMealComponentDto, 'id'> & { id?: string }>;
  addons?: MenuItemAddonInputDto[];
}

export interface ToggleMenuItemAvailabilityDto {
  isAvailable: boolean;
}

export interface CreateModifierGroupDto {
  name: string;
  minSelection?: number;
  maxSelection?: number;
  isRequired?: boolean;
}

export interface CreateModifierOptionDto {
  name: string;
  priceMinor: number;
  isAvailable?: boolean;
}
