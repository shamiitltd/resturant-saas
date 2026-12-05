'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Flame,
  Clock,
  Check,
  ChevronDown,
  AlertCircle,
  UtensilsCrossed,
  Coffee,
  Layers,
} from 'lucide-react';
import type {
  MenuCategoryDto,
  MenuItemDto,
  CreateMenuItemDto,
  MenuItemType,
  FoodType,
  SpiceLevel,
} from '@restaurant-saas/contracts';

interface VariantDraft {
  label: string;
  quantityValue: string;
  unit: string;
  priceRupees: string;
  isDefault: boolean;
  isAvailable: boolean;
}

interface MealComponentDraft {
  componentName: string;
  quantityLabel: string;
  isOptional: boolean;
  allowCustomerChoice: boolean;
  choiceOptionsText: string;
  extraPriceRupees: string;
  isAvailable: boolean;
}

interface AddonDraft {
  name: string;
  priceRupees: string;
  isAvailable: boolean;
}

interface MenuItemEditorModalProps {
  categories: MenuCategoryDto[];
  initialItem?: MenuItemDto | null;
  defaultCategoryId?: string;
  onClose: () => void;
  onSave: (payload: CreateMenuItemDto, editItemId?: string) => Promise<void>;
}

const ITEM_TYPE_OPTIONS: Array<{ value: MenuItemType; label: string; hint: string }> = [
  { value: 'REGULAR_FOOD', label: 'Regular Food', hint: 'Plates, bowls, pieces' },
  { value: 'BEVERAGE', label: 'Beverage', hint: 'ml / litre volumes' },
  { value: 'THALI', label: 'Thali', hint: 'Multi-item platter' },
  { value: 'COMBO_MEAL', label: 'Combo Meal', hint: 'Bundled meal items' },
  { value: 'BREAKFAST_COMBO', label: 'Breakfast Combo', hint: 'Morning set' },
  { value: 'LUNCH_MEAL', label: 'Lunch Meal', hint: 'Midday meal' },
  { value: 'DINNER_MEAL', label: 'Dinner Meal', hint: 'Evening meal' },
  { value: 'FIXED_MEAL', label: 'Fixed Meal', hint: 'Set menu' },
  { value: 'CUSTOM_MEAL', label: 'Custom Meal', hint: 'Guest-customizable' },
];

const FOOD_TYPE_OPTIONS: Array<{ value: FoodType; label: string; dot: string }> = [
  { value: 'VEG', label: 'Vegetarian', dot: 'bg-[#16A34A]' },
  { value: 'NON_VEG', label: 'Non-Vegetarian', dot: 'bg-[#DC2626]' },
  { value: 'VEGAN', label: 'Vegan', dot: 'bg-[#15803D]' },
  { value: 'EGG', label: 'Egg', dot: 'bg-[#D97706]' },
];

const SPICE_OPTIONS: Array<{ value: SpiceLevel; label: string }> = [
  { value: 'NO_SPICE', label: 'No Spice' },
  { value: 'MILD', label: 'Mild' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'SPICY', label: 'Spicy' },
  { value: 'EXTRA_SPICY', label: 'Extra Spicy' },
  { value: 'CUSTOM', label: 'Custom' },
];

const BEVERAGE_SIZE_PRESETS = [
  { label: '100 ml', qty: '100', unit: 'ml' },
  { label: '200 ml', qty: '200', unit: 'ml' },
  { label: '250 ml', qty: '250', unit: 'ml' },
  { label: '300 ml', qty: '300', unit: 'ml' },
  { label: '500 ml', qty: '500', unit: 'ml' },
  { label: '750 ml', qty: '750', unit: 'ml' },
  { label: '1 litre', qty: '1', unit: 'litre' },
];

const FOOD_SIZE_PRESETS = [
  { label: 'Quarter Plate', qty: '0.25', unit: 'plate' },
  { label: 'Half Plate', qty: '0.5', unit: 'plate' },
  { label: 'Full Plate', qty: '1', unit: 'plate' },
  { label: 'Single Serving', qty: '1', unit: 'serving' },
  { label: 'Double Serving', qty: '2', unit: 'serving' },
  { label: 'Piece', qty: '1', unit: 'piece' },
  { label: 'Bowl', qty: '1', unit: 'bowl' },
];

const ADDON_PRESETS = [
  { name: 'Extra Cheese', price: '40' },
  { name: 'Extra Toppings', price: '35' },
  { name: 'Additional Roti', price: '25' },
  { name: 'Extra Gravy', price: '50' },
];

const WEEK_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function isMealItemType(t: MenuItemType): boolean {
  return t !== 'REGULAR_FOOD' && t !== 'BEVERAGE';
}

export function MenuItemEditorModal({
  categories,
  initialItem,
  defaultCategoryId,
  onClose,
  onSave,
}: MenuItemEditorModalProps) {
  const isEditing = Boolean(initialItem);

  // 1. Basic Info
  const [name, setName] = useState(initialItem?.name || '');
  const [description, setDescription] = useState(initialItem?.description || '');
  const [categoryId, setCategoryId] = useState(
    initialItem?.categoryId || defaultCategoryId || categories[0]?.id || ''
  );
  const [foodType, setFoodType] = useState<FoodType>(
    initialItem?.foodType || (initialItem?.isVegetarian === false ? 'NON_VEG' : 'VEG')
  );
  const [imageUrl, setImageUrl] = useState(initialItem?.imageUrl || '');

  // 2. Configuration
  const [itemType, setItemType] = useState<MenuItemType>(
    initialItem?.itemType || 'REGULAR_FOOD'
  );
  const [useVariants, setUseVariants] = useState(
    Boolean(initialItem?.variants && initialItem.variants.length > 0)
  );
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    initialItem?.variants?.length
      ? initialItem.variants.map((v) => ({
          label: v.label,
          quantityValue: v.quantityValue !== null && v.quantityValue !== undefined ? String(v.quantityValue) : '',
          unit: v.unit || '',
          priceRupees: String(Math.round(v.priceMinor / 100)),
          isDefault: v.isDefault,
          isAvailable: v.isAvailable,
        }))
      : []
  );
  const [mealComponents, setMealComponents] = useState<MealComponentDraft[]>(() =>
    initialItem?.mealComponents?.length
      ? initialItem.mealComponents.map((c) => ({
          componentName: c.componentName,
          quantityLabel: c.quantityLabel,
          isOptional: c.isOptional,
          allowCustomerChoice: c.allowCustomerChoice,
          choiceOptionsText: (c.choiceOptions || []).join(', '),
          extraPriceRupees: String(Math.round((c.extraPriceMinor || 0) / 100)),
          isAvailable: c.isAvailable,
        }))
      : []
  );

  const [spiceApplicable, setSpiceApplicable] = useState(
    initialItem?.spiceApplicable ?? false
  );
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>(
    initialItem?.spiceLevel || 'MEDIUM'
  );
  const [customSpiceLabel, setCustomSpiceLabel] = useState(
    initialItem?.customSpiceLabel || ''
  );
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(
    String(initialItem?.prepTimeMinutes ?? 15)
  );
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!categoryDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(e.target as Node)
      ) {
        setCategoryDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoryDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryDropdownOpen]);

  // 3. Pricing
  const [basePriceRupees, setBasePriceRupees] = useState(
    initialItem ? String(Math.round(initialItem.basePriceMinor / 100)) : ''
  );

  // 4. Add-ons
  const [addons, setAddons] = useState<AddonDraft[]>(() => {
    const addonGroup = initialItem?.modifierGroups?.find((g) => g.name === 'Add-ons');
    if (!addonGroup) return [];
    return addonGroup.modifiers.map((m) => ({
      name: m.name,
      priceRupees: String(Math.round(m.priceMinor / 100)),
      isAvailable: m.isAvailable,
    }));
  });

  // 5. Availability
  const [isAvailable, setIsAvailable] = useState(initialItem?.isAvailable ?? true);
  const [availableDays, setAvailableDays] = useState<string[]>(
    initialItem?.availableDays?.length ? initialItem.availableDays : WEEK_DAYS
  );
  const [availabilityNote, setAvailabilityNote] = useState(
    initialItem?.availabilityNote || ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMeal = isMealItemType(itemType);
  const sizePresets = itemType === 'BEVERAGE' ? BEVERAGE_SIZE_PRESETS : FOOD_SIZE_PRESETS;

  const handleItemTypeChange = (nextType: MenuItemType) => {
    setItemType(nextType);
    if (nextType === 'BEVERAGE') {
      setSpiceApplicable(false);
    }
  };

  const addVariantPreset = (preset: { label: string; qty: string; unit: string }) => {
    setUseVariants(true);
    if (variants.some((v) => v.label.toLowerCase() === preset.label.toLowerCase())) return;
    setVariants((prev) => [
      ...prev,
      {
        label: preset.label,
        quantityValue: preset.qty,
        unit: preset.unit,
        priceRupees: basePriceRupees || '100',
        isDefault: prev.length === 0,
        isAvailable: true,
      },
    ]);
  };

  const addCustomVariant = () => {
    setUseVariants(true);
    setVariants((prev) => [
      ...prev,
      {
        label: '',
        quantityValue: '',
        unit: itemType === 'BEVERAGE' ? 'ml' : 'plate',
        priceRupees: basePriceRupees || '100',
        isDefault: prev.length === 0,
        isAvailable: true,
      },
    ]);
  };

  const addMealComponent = (preset?: Partial<MealComponentDraft>) => {
    setMealComponents((prev) => [
      ...prev,
      {
        componentName: preset?.componentName || '',
        quantityLabel: preset?.quantityLabel || '1',
        isOptional: preset?.isOptional ?? false,
        allowCustomerChoice: preset?.allowCustomerChoice ?? false,
        choiceOptionsText: preset?.choiceOptionsText || '',
        extraPriceRupees: preset?.extraPriceRupees || '0',
        isAvailable: true,
      },
    ]);
  };

  const loadSampleThali = () => {
    setMealComponents([
      { componentName: 'Roti', quantityLabel: '2 pcs', isOptional: false, allowCustomerChoice: true, choiceOptionsText: 'Tandoori Roti, Butter Naan', extraPriceRupees: '0', isAvailable: true },
      { componentName: 'Dal Tadka', quantityLabel: '1 bowl', isOptional: false, allowCustomerChoice: false, choiceOptionsText: '', extraPriceRupees: '0', isAvailable: true },
      { componentName: 'Paneer Sabzi', quantityLabel: '1 bowl', isOptional: false, allowCustomerChoice: false, choiceOptionsText: '', extraPriceRupees: '0', isAvailable: true },
      { componentName: 'Steamed Rice', quantityLabel: '1 portion', isOptional: false, allowCustomerChoice: false, choiceOptionsText: '', extraPriceRupees: '0', isAvailable: true },
      { componentName: 'Salad, Pickle & Raita', quantityLabel: '1 set', isOptional: false, allowCustomerChoice: false, choiceOptionsText: '', extraPriceRupees: '0', isAvailable: true },
      { componentName: 'Gulab Jamun (Extra)', quantityLabel: '1 pc', isOptional: true, allowCustomerChoice: false, choiceOptionsText: '', extraPriceRupees: '35', isAvailable: true },
    ]);
  };

  const addAddon = (nameVal = '', priceVal = '30') => {
    if (nameVal && addons.some((a) => a.name.toLowerCase() === nameVal.toLowerCase())) return;
    setAddons((prev) => [...prev, { name: nameVal, priceRupees: priceVal, isAvailable: true }]);
  };

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const previewPriceDisplay = useMemo(() => {
    if (useVariants && variants.length > 0) {
      const nums = variants.map((v) => Number(v.priceRupees) || 0).filter((n) => n >= 0);
      if (nums.length > 0) {
        const min = Math.min(...nums);
        const max = Math.max(...nums);
        return min === max ? `₹${min}` : `₹${min} – ₹${max}`;
      }
    }
    const base = Number(basePriceRupees) || 0;
    return `₹${base}`;
  }, [useVariants, variants, basePriceRupees]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Item name is required');
      return;
    }
    if (!categoryId) {
      setError('Please select a category');
      return;
    }

    if (useVariants) {
      if (variants.length === 0) {
        setError('Add at least one serving size or switch to single price');
        return;
      }
      for (const v of variants) {
        if (!v.label.trim()) {
          setError('Each serving size needs a label');
          return;
        }
        if (Number(v.priceRupees) < 0 || Number.isNaN(Number(v.priceRupees))) {
          setError(`Invalid price for ${v.label}`);
          return;
        }
      }
    } else if (!basePriceRupees || Number(basePriceRupees) < 0) {
      setError('Enter a valid price');
      return;
    }

    if (isMeal && mealComponents.some((c) => !c.componentName.trim())) {
      setError('Every meal component needs a name');
      return;
    }

    const basePriceMinor = useVariants && variants.length > 0
      ? Math.round(Math.min(...variants.map((v) => Number(v.priceRupees) || 0)) * 100)
      : Math.round((Number(basePriceRupees) || 0) * 100);

    const payload: CreateMenuItemDto = {
      categoryId,
      name: name.trim(),
      description: description.trim() || undefined,
      basePriceMinor,
      foodType,
      isVegetarian: foodType === 'VEG' || foodType === 'VEGAN',
      prepTimeMinutes: Number(prepTimeMinutes) || 15,
      imageUrl: imageUrl.trim() || undefined,
      isAvailable,
      itemType,
      spiceApplicable,
      spiceLevel: spiceApplicable ? spiceLevel : null,
      customSpiceLabel: spiceApplicable && spiceLevel === 'CUSTOM' ? customSpiceLabel.trim() : null,
      availableDays,
      availabilityNote: availabilityNote.trim() || null,
      variants: useVariants
        ? variants.map((v, idx) => ({
            label: v.label.trim(),
            quantityValue: v.quantityValue ? Number(v.quantityValue) : null,
            unit: v.unit.trim() || null,
            priceMinor: Math.round((Number(v.priceRupees) || 0) * 100),
            isDefault: v.isDefault || idx === 0,
            isAvailable: v.isAvailable,
          }))
        : [],
      mealComponents: isMeal
        ? mealComponents.map((c) => ({
            componentName: c.componentName.trim(),
            quantityLabel: c.quantityLabel.trim() || '1',
            isOptional: c.isOptional,
            allowCustomerChoice: c.allowCustomerChoice,
            choiceOptions: c.choiceOptionsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            extraPriceMinor: Math.round((Number(c.extraPriceRupees) || 0) * 100),
            isAvailable: c.isAvailable,
          }))
        : [],
      addons: addons
        .filter((a) => a.name.trim())
        .map((a) => ({
          name: a.name.trim(),
          priceMinor: Math.round((Number(a.priceRupees) || 0) * 100),
          isAvailable: a.isAvailable,
        })),
    };

    try {
      setSubmitting(true);
      await onSave(payload, initialItem?.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save menu item');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161513]/45 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-item-editor-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E5E1D8] bg-[#F7F6F2]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-white px-6 py-4">
          <div>
            <h2 id="menu-item-editor-title" className="text-base font-medium text-[#161513]">
              {isEditing ? `Edit ${initialItem?.name}` : 'Add menu item'}
            </h2>
            <p className="mt-0.5 text-xs text-[#7A756D]">
              Configure item type, serving sizes, meal components, and add-ons
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7A756D] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body: Form + Live Customer Preview */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
            {/* Left 8 Cols: 5 Structured Sections */}
            <div className="space-y-5 lg:col-span-8">
              {error && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  <span>{error}</span>
                </div>
              )}

              {/* Section 1: Basic Information */}
              <section className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">1. Basic information</h3>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Item name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Paneer Tikka or Special Thali"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                    />
                  </div>

                  <div ref={categoryDropdownRef} className="relative">
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Category *
                    </label>
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={categoryDropdownOpen}
                      onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                      className={`flex h-9 w-full items-center justify-between rounded-lg border px-3 text-left text-sm transition-colors focus:outline-none ${
                        categoryDropdownOpen
                          ? 'border-[#C84B1F] bg-[#FFFFFF] text-[#161513]'
                          : 'border-[#E5E1D8] bg-[#F7F6F2] text-[#161513] hover:border-[#D5CFC4]'
                      }`}
                    >
                      <span className="truncate">
                        {categories.find((c) => c.id === categoryId)?.name || 'Select category'}
                      </span>
                      <ChevronDown
                        className={`ml-2 h-4 w-4 shrink-0 text-[#6B655D] transition-transform duration-150 ${
                          categoryDropdownOpen ? 'rotate-180 text-[#C84B1F]' : ''
                        }`}
                      />
                    </button>

                    {categoryDropdownOpen && (
                      <ul
                        role="listbox"
                        aria-label="Menu category"
                        className="absolute left-0 right-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-lg border border-[#E5E1D8] bg-[#FFFFFF] p-1 shadow-md"
                      >
                        {categories.length === 0 ? (
                          <li className="px-3 py-2 text-xs text-[#6B655D]">
                            No categories available
                          </li>
                        ) : (
                          categories.map((c) => {
                            const isSelected = c.id === categoryId;
                            return (
                              <li key={c.id} role="option" aria-selected={isSelected}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCategoryId(c.id);
                                    setCategoryDropdownOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                                    isSelected
                                      ? 'bg-[#EFECE6] font-medium text-[#161513]'
                                      : 'text-[#524F49] hover:bg-[#F7F6F2] hover:text-[#161513]'
                                  }`}
                                >
                                  <span className="truncate">{c.name}</span>
                                  {isSelected && (
                                    <Check className="ml-2 h-3.5 w-3.5 shrink-0 text-[#C84B1F]" />
                                  )}
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Key ingredients, preparation style, or serving notes"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Food type
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FOOD_TYPE_OPTIONS.map((ft) => (
                        <button
                          key={ft.value}
                          type="button"
                          onClick={() => setFoodType(ft.value)}
                          className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                            foodType === ft.value
                              ? 'border-[#C84B1F] bg-[#EFECE6] text-[#161513]'
                              : 'border-[#E5E1D8] bg-[#F7F6F2] text-[#524F49] hover:bg-[#EFECE6]'
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${ft.dot}`} />
                          {ft.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Image URL (optional)
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Item Configuration */}
              <section className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">2. Item configuration</h3>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Item type
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ITEM_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleItemTypeChange(opt.value)}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          itemType === opt.value
                            ? 'border-[#C84B1F] bg-[#EFECE6]'
                            : 'border-[#E5E1D8] bg-[#F7F6F2] hover:bg-[#EFECE6]'
                        }`}
                      >
                        <div className="text-xs font-medium text-[#161513]">{opt.label}</div>
                        <div className="text-[11px] text-[#7A756D]">{opt.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Serving Sizes & Units */}
                <div className="space-y-3 border-t border-[#E5E1D8] pt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-medium text-[#161513]">
                        Serving sizes &amp; quantities
                      </div>
                      <div className="text-[11px] text-[#7A756D]">
                        Offer multiple sizes with independent prices (e.g. 250 ml / 500 ml, Half / Full Plate)
                      </div>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#161513]">
                      <input
                        type="checkbox"
                        checked={useVariants}
                        onChange={(e) => {
                          setUseVariants(e.target.checked);
                          if (e.target.checked && variants.length === 0) {
                            addVariantPreset(sizePresets[0]);
                          }
                        }}
                        className="h-4 w-4 rounded accent-[#C84B1F]"
                      />
                      Multiple sizes
                    </label>
                  </div>

                  {useVariants && (
                    <div className="space-y-3 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {sizePresets.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => addVariantPreset(p)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E5E1D8] bg-white px-2.5 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                          >
                            <Plus className="h-3 w-3 text-[#7A756D]" strokeWidth={1.5} />
                            {p.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={addCustomVariant}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-[#C84B1F] bg-white px-2.5 text-xs font-medium text-[#C84B1F]"
                        >
                          <Plus className="h-3 w-3" strokeWidth={1.5} />
                          Custom size
                        </button>
                      </div>

                      <div className="space-y-2">
                        {variants.map((v, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E5E1D8] bg-white p-2.5"
                          >
                            <input
                              type="text"
                              placeholder="Label (e.g. Half Plate)"
                              value={v.label}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, label: e.target.value } : row
                                  )
                                )
                              }
                              className="col-span-5 h-8 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs text-[#161513]"
                            />
                            <input
                              type="text"
                              placeholder="Unit (ml/plate)"
                              value={v.unit}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, unit: e.target.value } : row
                                  )
                                )
                              }
                              className="col-span-2 h-8 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 text-xs text-[#161513]"
                            />
                            <div className="col-span-3 flex items-center gap-1">
                              <span className="text-xs text-[#7A756D]">₹</span>
                              <input
                                type="number"
                                min={0}
                                placeholder="Price"
                                value={v.priceRupees}
                                onChange={(e) =>
                                  setVariants((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, priceRupees: e.target.value } : row
                                    )
                                  )
                                }
                                className="h-8 w-full rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 text-xs tabular-nums text-[#161513]"
                              />
                            </div>
                            <div className="col-span-2 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setVariants((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove serving size"
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[#7A756D] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Meal / Thali Components (shown when itemType is a Meal / Thali / Combo) */}
                {isMeal && (
                  <div className="space-y-3 border-t border-[#E5E1D8] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-[#161513]">
                          Included meal &amp; thali components
                        </div>
                        <div className="text-[11px] text-[#7A756D]">
                          Manage included items, quantities, mandatory/optional rules, and customer choices
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {mealComponents.length === 0 && (
                          <button
                            type="button"
                            onClick={loadSampleThali}
                            className="h-7 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs font-medium text-[#524F49] hover:bg-[#EFECE6]"
                          >
                            Load sample thali
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addMealComponent()}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-[#C84B1F] px-2.5 text-xs font-medium text-white"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Add component
                        </button>
                      </div>
                    </div>

                    {mealComponents.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#E5E1D8] bg-[#F7F6F2] p-4 text-center text-xs text-[#7A756D]">
                        No meal components added yet. Add components like 2 Roti, 1 Dal, Rice, or Sweet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {mealComponents.map((comp, idx) => (
                          <div
                            key={idx}
                            className="space-y-2 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3"
                          >
                            <div className="grid grid-cols-12 gap-2">
                              <input
                                type="text"
                                placeholder="Component (e.g. Roti)"
                                value={comp.componentName}
                                onChange={(e) =>
                                  setMealComponents((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, componentName: e.target.value } : r
                                    )
                                  )
                                }
                                className="col-span-5 h-8 rounded-md border border-[#E5E1D8] bg-white px-2.5 text-xs text-[#161513]"
                              />
                              <input
                                type="text"
                                placeholder="Qty (e.g. 2 pcs)"
                                value={comp.quantityLabel}
                                onChange={(e) =>
                                  setMealComponents((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, quantityLabel: e.target.value } : r
                                    )
                                  )
                                }
                                className="col-span-3 h-8 rounded-md border border-[#E5E1D8] bg-white px-2 text-xs text-[#161513]"
                              />
                              <div className="col-span-3 flex items-center gap-1">
                                <span className="text-[11px] text-[#7A756D]">+₹</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={comp.extraPriceRupees}
                                  onChange={(e) =>
                                    setMealComponents((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, extraPriceRupees: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="h-8 w-full rounded-md border border-[#E5E1D8] bg-white px-2 text-xs tabular-nums text-[#161513]"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setMealComponents((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="col-span-1 flex h-8 items-center justify-center rounded-md text-[#7A756D] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#524F49]">
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={comp.isOptional}
                                  onChange={(e) =>
                                    setMealComponents((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, isOptional: e.target.checked } : r
                                      )
                                    )
                                  }
                                  className="h-3.5 w-3.5 accent-[#C84B1F]"
                                />
                                Optional / Extra
                              </label>
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={comp.allowCustomerChoice}
                                  onChange={(e) =>
                                    setMealComponents((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, allowCustomerChoice: e.target.checked }
                                          : r
                                      )
                                    )
                                  }
                                  className="h-3.5 w-3.5 accent-[#C84B1F]"
                                />
                                Allow choice
                              </label>
                              {comp.allowCustomerChoice && (
                                <input
                                  type="text"
                                  placeholder="Choices (comma separated)"
                                  value={comp.choiceOptionsText}
                                  onChange={(e) =>
                                    setMealComponents((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, choiceOptionsText: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="h-7 flex-1 rounded-md border border-[#E5E1D8] bg-white px-2 text-xs text-[#161513]"
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Spice Level (only when relevant) */}
                {itemType !== 'BEVERAGE' && (
                  <div className="space-y-3 border-t border-[#E5E1D8] pt-4">
                    <label className="flex cursor-pointer items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-[#161513]">
                          Spice level applicable
                        </div>
                        <div className="text-[11px] text-[#7A756D]">
                          Enable only for dishes where spice level helps guests choose
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={spiceApplicable}
                        onChange={(e) => setSpiceApplicable(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#C84B1F]"
                      />
                    </label>

                    {spiceApplicable && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {SPICE_OPTIONS.map((sp) => (
                            <button
                              key={sp.value}
                              type="button"
                              onClick={() => setSpiceLevel(sp.value)}
                              className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors ${
                                spiceLevel === sp.value
                                  ? 'border-[#C84B1F] bg-[#EFECE6] text-[#161513]'
                                  : 'border-[#E5E1D8] bg-[#F7F6F2] text-[#524F49]'
                              }`}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                        {spiceLevel === 'CUSTOM' && (
                          <input
                            type="text"
                            placeholder="Custom spice note (e.g. Chef's Naga Chilli)"
                            value={customSpiceLabel}
                            onChange={(e) => setCustomSpiceLabel(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs text-[#161513]"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Section 3: Pricing */}
              <section className="space-y-3 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">3. Pricing</h3>
                </div>

                {useVariants ? (
                  <div className="flex items-center justify-between rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-4 py-3 text-xs">
                    <span className="text-[#524F49]">
                      Variant-based pricing ({variants.length} serving sizes configured)
                    </span>
                    <span className="font-mono-code font-medium tabular-nums text-[#161513]">
                      {previewPriceDisplay}
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                        {isMeal ? 'Fixed meal price (₹) *' : 'Base price (₹) *'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        required={!useVariants}
                        placeholder="220"
                        value={basePriceRupees}
                        onChange={(e) => setBasePriceRupees(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                        Prep time (minutes)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={prepTimeMinutes}
                        onChange={(e) => setPrepTimeMinutes(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Section 4: Customizations & Add-ons */}
              <section className="space-y-3 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">
                    4. Customizations &amp; add-ons
                  </h3>
                  <button
                    type="button"
                    onClick={() => addAddon('', '30')}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs font-medium text-[#161513] hover:bg-[#EFECE6]"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Custom add-on
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ADDON_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addAddon(preset.name, preset.price)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs text-[#524F49] hover:bg-[#EFECE6] hover:text-[#161513]"
                    >
                      <Plus className="h-3 w-3" strokeWidth={1.5} />
                      {preset.name} (+₹{preset.price})
                    </button>
                  ))}
                </div>

                {addons.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {addons.map((a, idx) => (
                      <div key={idx} className="grid grid-cols-12 items-center gap-2">
                        <input
                          type="text"
                          placeholder="Add-on name"
                          value={a.name}
                          onChange={(e) =>
                            setAddons((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, name: e.target.value } : row
                              )
                            )
                          }
                          className="col-span-7 h-8 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs text-[#161513]"
                        />
                        <div className="col-span-4 flex items-center gap-1">
                          <span className="text-xs text-[#7A756D]">+₹</span>
                          <input
                            type="number"
                            min={0}
                            value={a.priceRupees}
                            onChange={(e) =>
                              setAddons((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, priceRupees: e.target.value } : row
                                )
                              )
                            }
                            className="h-8 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2 text-xs tabular-nums text-[#161513]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setAddons((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 flex h-8 items-center justify-center rounded-md text-[#7A756D] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Section 5: Availability */}
              <section className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">5. Availability</h3>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-medium text-[#161513]">
                      Item available for ordering
                    </div>
                    <div className="text-[11px] text-[#7A756D]">
                      Turn off to mark out of stock without deleting
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#C84B1F]"
                  />
                </label>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-[#524F49]">Available days</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEK_DAYS.map((d) => {
                      const active = availableDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay(d)}
                          className={`h-8 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#C84B1F] bg-[#EFECE6] text-[#161513]'
                              : 'border-[#E5E1D8] bg-white text-[#7A756D]'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Availability note (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Served 12 PM – 3 PM"
                    value={availabilityNote}
                    onChange={(e) => setAvailabilityNote(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs text-[#161513]"
                  />
                </div>
              </section>
            </div>

            {/* Right 4 Cols: Section 6 — Live Customer Menu Preview */}
            <div className="lg:col-span-4">
              <div className="sticky top-0 space-y-3 rounded-xl border border-[#E5E1D8] bg-white p-5">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">6. Customer preview</h3>
                  <p className="text-[11px] text-[#7A756D]">
                    How guests see this item on the QR menu
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E1D8] bg-[#F7F6F2] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            FOOD_TYPE_OPTIONS.find((f) => f.value === foodType)?.dot || 'bg-[#16A34A]'
                          }`}
                        />
                        <span className="text-sm font-medium text-[#161513]">
                          {name.trim() || 'Menu item name'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#524F49]">
                        {description.trim() || 'Item description will appear here'}
                      </p>
                    </div>
                    <span className="font-mono-code text-sm font-medium tabular-nums text-[#161513]">
                      {previewPriceDisplay}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E1D8] bg-white px-2 py-0.5 text-[#524F49]">
                      <Clock className="h-3 w-3" strokeWidth={1.5} />
                      {prepTimeMinutes || 15}m
                    </span>
                    {spiceApplicable && itemType !== 'BEVERAGE' && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E1D8] bg-white px-2 py-0.5 text-[#9A3412]">
                        <Flame className="h-3 w-3" strokeWidth={1.5} />
                        {spiceLevel === 'CUSTOM'
                          ? customSpiceLabel || 'Custom spice'
                          : SPICE_OPTIONS.find((s) => s.value === spiceLevel)?.label}
                      </span>
                    )}
                    {!isAvailable && (
                      <span className="rounded-md bg-[#FEF2F2] px-2 py-0.5 text-[#991B1B]">
                        Out of stock
                      </span>
                    )}
                  </div>

                  {useVariants && variants.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#E5E1D8] pt-2.5">
                      <div className="text-[11px] font-medium text-[#524F49]">Serving sizes</div>
                      <div className="flex flex-wrap gap-1.5">
                        {variants.map((v, i) => (
                          <span
                            key={i}
                            className="rounded-md border border-[#E5E1D8] bg-white px-2 py-1 text-[11px] text-[#161513]"
                          >
                            {v.label || 'Size'} · ₹{v.priceRupees || 0}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {isMeal && mealComponents.length > 0 && (
                    <div className="space-y-1 border-t border-[#E5E1D8] pt-2.5">
                      <div className="text-[11px] font-medium text-[#524F49]">Included in meal</div>
                      <ul className="space-y-0.5 text-[11px] text-[#524F49]">
                        {mealComponents.map((c, i) => (
                          <li key={i}>
                            • {c.quantityLabel} {c.componentName}
                            {c.isOptional ? ` (Optional${Number(c.extraPriceRupees) > 0 ? ` +₹${c.extraPriceRupees}` : ''})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {addons.length > 0 && (
                    <div className="space-y-1 border-t border-[#E5E1D8] pt-2.5">
                      <div className="text-[11px] font-medium text-[#524F49]">Add-ons</div>
                      <div className="flex flex-wrap gap-1">
                        {addons.map((a, i) => (
                          <span
                            key={i}
                            className="rounded-md border border-[#E5E1D8] bg-white px-2 py-0.5 text-[11px] text-[#524F49]"
                          >
                            {a.name || 'Add-on'} +₹{a.priceRupees || 0}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[#E5E1D8] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-[#E5E1D8] bg-white px-4 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#EFECE6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-5 text-xs font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
            >
              <Check className="h-4 w-4" strokeWidth={1.5} />
              {submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create menu item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
