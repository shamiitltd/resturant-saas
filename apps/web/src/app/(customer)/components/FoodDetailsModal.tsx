'use client';

import React, { useState, useMemo } from 'react';
import { X, Plus, Minus, Check } from 'lucide-react';
import type {
  MenuItemDto,
  ModifierGroupDto,
  MenuItemModifierDto,
  ThemePresetCode,
} from '@restaurant-saas/contracts';
import type { CartModifier, CartAddOptions } from '@/lib/customer-cart';
import {
  getContrastTextColor,
  hexToSoftTint,
  normalizeAccentColor,
} from '@/components/storefront/theme';

interface FoodDetailsModalProps {
  item: MenuItemDto;
  accentColor?: string;
  themePreset?: ThemePresetCode;
  onClose: () => void;
  onAddToCart: (
    item: MenuItemDto,
    quantity: number,
    selectedModifiers: CartModifier[],
    notes?: string,
    options?: CartAddOptions
  ) => void;
}

const SPICE_LABELS: Record<string, string> = {
  NO_SPICE: 'No Spice',
  MILD: 'Mild',
  MEDIUM: 'Medium',
  SPICY: 'Spicy',
  EXTRA_SPICY: 'Extra Spicy',
};

export default function FoodDetailsModal({
  item,
  accentColor: rawAccentColor,
  themePreset,
  onClose,
  onAddToCart,
}: FoodDetailsModalProps) {
  const accentColor = normalizeAccentColor(rawAccentColor);
  const accentTextColor = getContrastTextColor(accentColor);
  const accentSoftBg = hexToSoftTint(accentColor, 0.1);
  const availableVariants = useMemo(
    () => (item.variants || []).filter((v) => v.isAvailable !== false),
    [item.variants]
  );
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    availableVariants[0]?.id
  );
  const [selectedMealComponentIds, setSelectedMealComponentIds] = useState<string[]>(() =>
    (item.mealComponents || [])
      .filter((c) => !c.isOptional && c.id)
      .map((c) => c.id as string)
  );
  const [selectedModifiers, setSelectedModifiers] = useState<Record<string, string[]>>({});
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Initialize required single-select groups with their first available option
  React.useEffect(() => {
    setSelectedVariantId(availableVariants[0]?.id);
    setSelectedMealComponentIds(
      (item.mealComponents || [])
        .filter((c) => !c.isOptional && c.id)
        .map((c) => c.id as string)
    );
    const initialSelections: Record<string, string[]> = {};
    for (const group of item.modifierGroups || []) {
      if (group.isRequired && group.minSelection === 1 && group.maxSelection === 1 && group.modifiers.length > 0) {
        initialSelections[group.id] = [group.modifiers[0].id];
      }
    }
    setSelectedModifiers(initialSelections);
  }, [item, availableVariants]);

  // Handle modifier selection change
  const handleModifierToggle = (group: ModifierGroupDto, mod: MenuItemModifierDto) => {
    setValidationError(null);
    const currentSelected = selectedModifiers[group.id] || [];

    if (group.maxSelection === 1) {
      // Radio behavior
      setSelectedModifiers((prev) => ({
        ...prev,
        [group.id]: [mod.id],
      }));
      return;
    }

    // Checkbox behavior
    if (currentSelected.includes(mod.id)) {
      setSelectedModifiers((prev) => ({
        ...prev,
        [group.id]: currentSelected.filter((id) => id !== mod.id),
      }));
    } else {
      if (group.maxSelection && currentSelected.length >= group.maxSelection) {
        setValidationError(`Maximum ${group.maxSelection} selections allowed for ${group.name}`);
        return;
      }
      setSelectedModifiers((prev) => ({
        ...prev,
        [group.id]: [...currentSelected, mod.id],
      }));
    }
  };

  const selectedVariant = useMemo(
    () => availableVariants.find((v) => v.id === selectedVariantId) ?? availableVariants[0],
    [availableVariants, selectedVariantId]
  );

  const toggleOptionalMealComponent = (compId: string) => {
    setSelectedMealComponentIds((prev) =>
      prev.includes(compId) ? prev.filter((id) => id !== compId) : [...prev, compId]
    );
  };

  // Calculate live item price including variant, meal component extras, and modifiers
  const { totalUnitMinor, selectedModsList, effectiveBasePriceMinor, mealExtraPriceMinor, mealComponentNames } = useMemo(() => {
    let modsSum = 0;
    const modsList: CartModifier[] = [];

    for (const group of item.modifierGroups || []) {
      const selectedIds = selectedModifiers[group.id] || [];
      for (const modId of selectedIds) {
        const mod = group.modifiers.find((m) => m.id === modId);
        if (mod) {
          modsSum += mod.priceMinor;
          modsList.push({
            id: mod.id,
            name: mod.name,
            priceMinor: mod.priceMinor,
          });
        }
      }
    }

    const base = selectedVariant ? selectedVariant.priceMinor : item.basePriceMinor;
    let mealExtra = 0;
    const compNames: string[] = [];
    for (const comp of item.mealComponents || []) {
      if (comp.id && selectedMealComponentIds.includes(comp.id)) {
        if (comp.isOptional && comp.extraPriceMinor > 0) {
          mealExtra += comp.extraPriceMinor;
        }
        compNames.push(comp.quantityLabel ? `${comp.quantityLabel} ${comp.componentName}` : comp.componentName);
      }
    }

    return {
      totalUnitMinor: base + mealExtra + modsSum,
      selectedModsList: modsList,
      effectiveBasePriceMinor: base,
      mealExtraPriceMinor: mealExtra,
      mealComponentNames: compNames,
    };
  }, [item, selectedModifiers, selectedVariant, selectedMealComponentIds]);

  const handleSubmit = () => {
    if (availableVariants.length > 0 && !selectedVariant) {
      setValidationError('Please select a serving size.');
      return;
    }

    // Validate required groups
    for (const group of item.modifierGroups || []) {
      const count = (selectedModifiers[group.id] || []).length;
      if (group.isRequired && count < group.minSelection) {
        setValidationError(`Please select at least ${group.minSelection} option(s) for ${group.name}`);
        return;
      }
    }

    const addOptions: CartAddOptions | undefined =
      selectedVariant || selectedMealComponentIds.length > 0
        ? {
            variantId: selectedVariant?.id,
            variantLabel: selectedVariant?.label,
            variantPriceMinor: selectedVariant?.priceMinor,
            selectedMealComponentIds: selectedMealComponentIds.length > 0 ? selectedMealComponentIds : undefined,
            mealComponentNames: mealComponentNames.length > 0 ? mealComponentNames : undefined,
            mealExtraPriceMinor: mealExtraPriceMinor > 0 ? mealExtraPriceMinor : undefined,
          }
        : undefined;

    onAddToCart(item, quantity, selectedModsList, specialInstructions.trim() || undefined, addOptions);
    onClose();
  };

  const formattedBasePrice = (effectiveBasePriceMinor / 100).toFixed(2);
  const formattedTotalPrice = ((totalUnitMinor * quantity) / 100).toFixed(2);

  const spiceText = item.spiceApplicable
    ? item.spiceLevel === 'CUSTOM'
      ? item.customSpiceLabel || 'Custom Spice'
      : item.spiceLevel
        ? SPICE_LABELS[item.spiceLevel] || item.spiceLevel
        : null
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden">
        {/* Header / Close */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            {/* Veg / Non-Veg Indicator */}
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-xs border p-0.5 ${
                item.isVegetarian
                  ? 'border-emerald-600'
                  : 'border-red-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  item.isVegetarian ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              />
            </span>
            <span className="font-bold text-slate-900 text-lg">{item.name}</span>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Item details */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold tabular-nums text-slate-900 text-xl">₹{formattedBasePrice}</span>
              <div className="flex items-center gap-2">
                {spiceText && (
                  <span className="rounded-md border border-[#E5E1D8] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#6B655D]">
                    Spice: {spiceText}
                  </span>
                )}
                {item.prepTimeMinutes && (
                  <span className="text-xs text-slate-500 font-medium">⏱ ~{item.prepTimeMinutes} mins</span>
                )}
              </div>
            </div>
            {item.description && (
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.description}</p>
            )}
          </div>

          {validationError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {validationError}
            </div>
          )}

          {/* Serving Sizes / Variants */}
          {availableVariants.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Serving Size</h4>
                  <p className="text-xs text-slate-500">Select 1 (Required)</p>
                </div>
                <span
                  style={{ backgroundColor: accentSoftBg, color: accentColor }}
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                >
                  REQUIRED
                </span>
              </div>
              <div className="space-y-2">
                {availableVariants.map((variant) => {
                  const isSelected = selectedVariant?.id === variant.id;
                  return (
                    <button
                      key={variant.id || variant.label}
                      type="button"
                      onClick={() => {
                        setValidationError(null);
                        setSelectedVariantId(variant.id);
                      }}
                      style={
                        isSelected
                          ? { borderColor: accentColor, backgroundColor: accentSoftBg }
                          : undefined
                      }
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                        isSelected
                          ? 'shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          style={
                            isSelected
                              ? { borderColor: accentColor, backgroundColor: accentColor, color: accentTextColor }
                              : undefined
                          }
                          className={`flex h-4 w-4 items-center justify-center rounded-full border transition ${
                            isSelected
                              ? ''
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                        <span className={`text-sm ${isSelected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                          {variant.label}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-slate-900">
                        ₹{(variant.priceMinor / 100).toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Meal / Thali Included Components */}
          {item.mealComponents && item.mealComponents.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="mb-3">
                <h4 className="font-bold text-slate-900 text-sm">What&apos;s Included</h4>
                <p className="text-xs text-slate-500">Included items and optional extras for this meal</p>
              </div>
              <div className="space-y-2">
                {item.mealComponents.map((comp) => {
                  const compId = comp.id || comp.componentName;
                  const isSelected = comp.id ? selectedMealComponentIds.includes(comp.id) : !comp.isOptional;
                  if (!comp.isOptional) {
                    return (
                      <div
                        key={compId}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-sm text-slate-800 font-medium">
                            {comp.quantityLabel ? `${comp.quantityLabel} ` : ''}{comp.componentName}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">Included</span>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={compId}
                      type="button"
                      onClick={() => comp.id && toggleOptionalMealComponent(comp.id)}
                      style={
                        isSelected
                          ? { borderColor: accentColor, backgroundColor: accentSoftBg }
                          : undefined
                      }
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                        isSelected
                          ? 'shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          style={
                            isSelected
                              ? { borderColor: accentColor, backgroundColor: accentColor, color: accentTextColor }
                              : undefined
                          }
                          className={`flex h-4 w-4 items-center justify-center rounded-sm border transition ${
                            isSelected
                              ? ''
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                        <span className={`text-sm ${isSelected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                          {comp.quantityLabel ? `${comp.quantityLabel} ` : ''}{comp.componentName}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-slate-900">
                        {comp.extraPriceMinor > 0 ? `+₹${(comp.extraPriceMinor / 100).toFixed(2)}` : 'Optional'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Modifier Groups */}
          {item.modifierGroups && item.modifierGroups.map((group) => {
            const isSingle = group.maxSelection === 1;
            const currentSelected = selectedModifiers[group.id] || [];

            return (
              <div key={group.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{group.name}</h4>
                    <p className="text-xs text-slate-500">
                      {isSingle
                        ? group.isRequired
                          ? 'Select 1 (Required)'
                          : 'Select 1 (Optional)'
                        : `Choose up to ${group.maxSelection || 'any'}`}
                    </p>
                  </div>
                  {group.isRequired && (
                    <span
                      style={{ backgroundColor: accentSoftBg, color: accentColor }}
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    >
                      REQUIRED
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {group.modifiers.map((mod) => {
                    const isSelected = currentSelected.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => handleModifierToggle(group, mod)}
                        style={
                          isSelected
                            ? { borderColor: accentColor, backgroundColor: accentSoftBg }
                            : undefined
                        }
                        className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                          isSelected
                            ? 'shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            style={
                              isSelected
                                ? { borderColor: accentColor, backgroundColor: accentColor, color: accentTextColor }
                                : undefined
                            }
                            className={`flex h-4 w-4 items-center justify-center ${
                              isSingle ? 'rounded-full' : 'rounded-sm'
                            } border transition ${
                              isSelected
                                ? ''
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                          </div>
                          <span className={`text-sm ${isSelected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                            {mod.name}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-slate-900">
                          {mod.priceMinor > 0 ? `+₹${(mod.priceMinor / 100).toFixed(2)}` : 'Free'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Special Instructions */}
          <div>
            <label className="block font-bold text-slate-900 text-sm mb-1.5">
              Special Instructions
            </label>
            <textarea
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g. Extra spicy, no onions, dressing on the side..."
              rows={2}
              style={{ '--tw-ring-color': accentColor } as React.CSSProperties}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-1"
            />
          </div>
        </div>

        {/* Footer with Quantity & Add to Cart */}
        <div className="border-t border-slate-100 bg-white p-4">
          <div className="flex items-center gap-3">
            {/* Quantity Stepper */}
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs hover:bg-slate-100"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-9 text-center font-bold text-slate-900 text-sm">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* Add Button */}
            <button
              type="button"
              onClick={handleSubmit}
              style={{ backgroundColor: accentColor, color: accentTextColor }}
              className="flex-1 rounded-xl py-3 px-4 font-semibold transition-opacity hover:opacity-90 active:scale-[0.99]"
            >
              Add to Cart • ₹{formattedTotalPrice}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
