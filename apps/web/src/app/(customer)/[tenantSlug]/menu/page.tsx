'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { publicFetch } from '@/lib/api';
import { CustomerCartProvider, useCustomerCart, CartModifier, CartAddOptions } from '@/lib/customer-cart';
import FoodDetailsModal from '../../components/FoodDetailsModal';
import {
  ContentBlockRenderer,
  THEME_PRESET_STYLES,
} from '@/components/ContentBlockRenderer';
import { getTenantThemeStyleVars, isDarkThemePreset } from '@/lib/tenant-theme';
import {
  cacheTenantTheme,
  getCachedTenantTheme,
  getContrastTextColor,
  hexToSoftTint,
  normalizeAccentColor,
} from '@/components/storefront/theme';
import {
  Search,
  SlidersHorizontal,
  Plus,
  ShoppingBag,
  ArrowRight,
  Loader2,
  AlertCircle,
  UtensilsCrossed,
  Check,
} from 'lucide-react';
import type {
  PublicMenuResponseDto,
  MenuItemDto,
  MenuCategoryDto,
  PublicSiteResponseDto,
} from '@restaurant-saas/contracts';

function CustomerMenuContent() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;

  const { session, setSession, addItem, totalItemCount, totalMinor, items: cartItems } = useCustomerCart();

  const [menu, setMenu] = useState<PublicMenuResponseDto | null>(null);
  const [siteContent, setSiteContent] = useState<PublicSiteResponseDto | null>(null);
  const cachedTheme = useMemo(() => getCachedTenantTheme(tenantSlug), [tenantSlug]);
  const effectiveAccent = normalizeAccentColor(siteContent?.accentColor || cachedTheme?.accentColor);
  const accentTextColor = getContrastTextColor(effectiveAccent);
  const accentSoftBg = hexToSoftTint(effectiveAccent, 0.1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  // Active item for modal customization
  const [activeItemForModal, setActiveItemForModal] = useState<MenuItemDto | null>(null);

  // Fetch menu from live NestJS API
  useEffect(() => {
    if (!tenantSlug) return;

    let isMounted = true;
    async function loadMenu() {
      try {
        setLoading(true);
        setError(null);
        const [data, siteRes] = await Promise.all([
          publicFetch<PublicMenuResponseDto>(`/v1/public/menu/${tenantSlug}`),
          publicFetch<PublicSiteResponseDto>(`/v1/public/site/${tenantSlug}`).catch(() => null),
        ]);
        if (!isMounted) return;
        setMenu(data);
        setSiteContent(siteRes);
        if (siteRes) {
          cacheTenantTheme(tenantSlug, siteRes.themePreset, siteRes.accentColor);
        }
        if (session && session.taxRatePercent !== data.taxRatePercent) {
          setSession({ ...session, taxRatePercent: data.taxRatePercent });
        }
      } catch (err: any) {
        if (!isMounted) return;
        setError(err.message || 'Unable to load menu. Please ask staff for assistance.');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadMenu();

    return () => {
      isMounted = false;
    };
  }, [tenantSlug]);

  // Filtered categories and items
  const filteredCategories = useMemo(() => {
    if (!menu) return [];

    return menu.categories
      .map((cat) => {
        const matchingItems = cat.items.filter((item) => {
          if (vegOnly && !item.isVegetarian) return false;
          if (
            searchQuery.trim() !== '' &&
            !item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
            !(item.description || '').toLowerCase().includes(searchQuery.toLowerCase())
          ) {
            return false;
          }
          return true;
        });

        return {
          ...cat,
          items: matchingItems,
        };
      })
      .filter((cat) => {
        if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
          return false;
        }
        return cat.items.length > 0;
      });
  }, [menu, selectedCategory, searchQuery, vegOnly]);

  const handleItemAddClick = (item: MenuItemDto) => {
    const hasCustomizations =
      (item.modifierGroups && item.modifierGroups.length > 0) ||
      (item.variants && item.variants.length > 0) ||
      (item.mealComponents && item.mealComponents.length > 0);

    // If item has variants, meal components, or modifiers, open customization modal
    if (hasCustomizations) {
      setActiveItemForModal(item);
    } else {
      // Direct add to cart
      addItem(
        {
          id: item.id,
          name: item.name,
          isVegetarian: item.isVegetarian,
          basePriceMinor: item.basePriceMinor,
        },
        1,
        []
      );
    }
  };

  const handleModalAddToCart = (
    item: MenuItemDto,
    quantity: number,
    selectedModifiers: CartModifier[],
    notes?: string,
    options?: CartAddOptions
  ) => {
    addItem(
      {
        id: item.id,
        name: item.name,
        isVegetarian: item.isVegetarian,
        basePriceMinor: item.basePriceMinor,
      },
      quantity,
      selectedModifiers,
      notes,
      options
    );
  };

  if (loading) {
    const loadingBg = cachedTheme
      ? THEME_PRESET_STYLES[cachedTheme.themePreset]?.pageBg
      : undefined;
    const loadingText = cachedTheme
      ? THEME_PRESET_STYLES[cachedTheme.themePreset]?.textPrimary
      : undefined;
    return (
      <div
        style={{ backgroundColor: loadingBg, color: loadingText }}
        className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center"
      >
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: effectiveAccent }} />
        <h3 className="mt-4 font-bold text-lg">Loading Menu...</h3>
        <p className="mt-1 text-sm opacity-70">Retrieving culinary selections</p>
      </div>
    );
  }

  if (error || !menu) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="mt-3 font-bold text-slate-900 text-lg">Unable to Load Menu</h3>
        <p className="mt-1 text-sm text-slate-600">{error || 'Restaurant not found'}</p>
        <button
          onClick={() => window.location.reload()}
          style={{ backgroundColor: effectiveAccent, color: accentTextColor }}
          className="mt-4 rounded-xl px-4 py-2 font-semibold text-sm transition-opacity hover:opacity-90"
        >
          Try Again
        </button>
      </div>
    );
  }

  const activeTheme = siteContent
    ? THEME_PRESET_STYLES[siteContent.themePreset] || THEME_PRESET_STYLES.WARM_LINEN
    : null;

  return (
    <div
      data-tenant-themed="true"
      data-theme-mode={
        siteContent && isDarkThemePreset(siteContent.themePreset) ? 'dark' : 'light'
      }
      style={
        siteContent
          ? getTenantThemeStyleVars(siteContent.themePreset, siteContent.accentColor)
          : undefined
      }
      className="min-h-screen transition-colors"
    >
      <div className="mx-auto max-w-5xl px-4 py-4 pb-28">
        {siteContent && siteContent.blocks.length > 0 && (
          <div className="mb-6">
            <ContentBlockRenderer
              themePreset={siteContent.themePreset}
              accentColor={siteContent.accentColor}
              blocks={siteContent.blocks}
              activeOffers={siteContent.activeOffers}
            />
          </div>
        )}

      {/* Restaurant & Table Header */}
      <header
        id="menu-catalog"
        style={
          activeTheme
            ? {
                backgroundColor: activeTheme.cardBg,
                borderColor: activeTheme.border,
                color: activeTheme.textPrimary,
              }
            : undefined
        }
        className="rounded-xl border border-orange-100 bg-white p-5 shadow-xs mb-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                style={{ backgroundColor: siteContent?.accentColor || '#C84B1F' }}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
              >
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <h1
                style={activeTheme ? { color: activeTheme.textPrimary } : undefined}
                className="font-semibold text-slate-900 text-xl tracking-tight"
              >
                {menu.tenantName}
              </h1>
            </div>
            <p
              style={activeTheme ? { color: activeTheme.textMuted } : undefined}
              className="text-xs text-slate-500 mt-1"
            >
              {siteContent?.tagline || 'Freshly prepared to order • Contactless Table Service'}
            </p>
          </div>

          {/* Table Badge */}
          {session ? (
            <div
              style={{ borderColor: effectiveAccent, backgroundColor: accentSoftBg }}
              className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 self-start sm:self-auto"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <div className="text-left">
                <span
                  style={{ color: activeTheme?.textPrimary || '#161513' }}
                  className="block font-bold text-xs"
                >
                  {session.tableLabel} ({session.tableCode})
                </span>
                <span
                  style={{ color: effectiveAccent }}
                  className="block text-[10px] font-medium"
                >
                  Active Dine-in
                </span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  const data = await publicFetch<any>('/v1/public/table/resolve-qr', {
                    method: 'POST',
                    body: JSON.stringify({ qrToken: 'demo-table-4' }),
                  });
                  setSession(data);
                } catch {}
              }}
              style={{ borderColor: effectiveAccent, backgroundColor: accentSoftBg }}
              className="inline-flex items-center gap-2 rounded-xl border border-dashed px-3.5 py-1.5 self-start sm:self-auto transition-opacity hover:opacity-85"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: effectiveAccent }} />
              <div className="text-left">
                <span
                  style={{ color: activeTheme?.textPrimary || '#161513' }}
                  className="block font-bold text-xs"
                >
                  Connect to Table 4
                </span>
                <span
                  style={{ color: effectiveAccent }}
                  className="block text-[10px] font-medium"
                >
                  Click to set table
                </span>
              </div>
            </button>
          )}
        </div>

        {/* Search & Veg Filter */}
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, starters, desserts..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-hidden"
            />
          </div>

          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
              vegOnly
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700 shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-xs border border-emerald-600 p-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            </span>
            <span>Veg Only</span>
          </button>
        </div>
      </header>

      {/* Category Navigation Pills */}
      <nav
        style={activeTheme ? { backgroundColor: activeTheme.pageBg } : undefined}
        className="sticky top-2 z-20 -mx-4 px-4 py-2 bg-slate-50/90 backdrop-blur-md overflow-x-auto scrollbar-none flex gap-2"
      >
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          style={
            selectedCategory === 'all'
              ? { backgroundColor: siteContent?.accentColor || '#161513', color: '#FFFFFF' }
              : activeTheme
              ? {
                  backgroundColor: activeTheme.cardBg,
                  borderColor: activeTheme.border,
                  color: activeTheme.textSecondary,
                }
              : undefined
          }
          className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
            selectedCategory === 'all'
              ? 'text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          }`}
        >
          All Items
        </button>
        {menu.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            style={
              selectedCategory === cat.id
                ? { backgroundColor: siteContent?.accentColor || '#C84B1F', color: '#FFFFFF' }
                : activeTheme
                ? {
                    backgroundColor: activeTheme.cardBg,
                    borderColor: activeTheme.border,
                    color: activeTheme.textSecondary,
                  }
                : undefined
            }
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
              selectedCategory === cat.id
                ? 'text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {cat.name} ({cat.items.length})
          </button>
        ))}
      </nav>

      {/* Categories & Dish Cards */}
      <main className="mt-4 space-y-8">
        {filteredCategories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
            <p className="font-medium text-slate-600 text-sm">No dishes found matching your search</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setVegOnly(false);
                setSelectedCategory('all');
              }}
              style={{ color: effectiveAccent }}
              className="mt-3 text-xs font-bold hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <section key={cat.id} className="scroll-mt-20" id={`cat-${cat.id}`}>
              <div className="flex items-baseline justify-between mb-3 border-b border-slate-200/60 pb-2">
                <h2 className="font-semibold text-slate-900 text-lg tracking-tight">
                  {cat.name}
                </h2>
                <span className="text-xs font-medium text-slate-500">
                  {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cat.items.map((item) => {
                  const hasVariants = Boolean(item.variants && item.variants.length > 0);
                  const hasMealComponents = Boolean(item.mealComponents && item.mealComponents.length > 0);
                  const hasModifiers = Boolean(item.modifierGroups && item.modifierGroups.length > 0);
                  const hasOptions = hasVariants || hasMealComponents || hasModifiers;
                  const activeVariants = (item.variants || []).filter((v) => v.isAvailable !== false);
                  const minVariantPrice = activeVariants.length > 0
                    ? Math.min(...activeVariants.map((v) => v.priceMinor))
                    : item.basePriceMinor;
                  const maxVariantPrice = activeVariants.length > 0
                    ? Math.max(...activeVariants.map((v) => v.priceMinor))
                    : item.basePriceMinor;
                  const priceLabel = activeVariants.length > 0 && minVariantPrice !== maxVariantPrice
                    ? `₹${(minVariantPrice / 100).toFixed(2)} – ₹${(maxVariantPrice / 100).toFixed(2)}`
                    : `₹${(minVariantPrice / 100).toFixed(2)}`;
                  const itemInCartCount = cartItems
                    .filter((ci) => ci.itemId === item.id)
                    .reduce((sum, ci) => sum + ci.quantity, 0);

                  return (
                    <div
                      key={item.id}
                      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-orange-200 hover:shadow-md"
                    >
                      <div>
                        {/* Veg / Non-Veg Indicator */}
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-xs border p-0.5 ${
                                item.isVegetarian ? 'border-emerald-600' : 'border-red-600'
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  item.isVegetarian ? 'bg-emerald-600' : 'bg-red-600'
                                }`}
                              />
                            </span>
                            {hasMealComponents && (
                              <span className="rounded bg-[#FAF8F4] border border-[#E5E1D8] px-1.5 py-0.5 text-[10px] font-medium text-[#6B655D]">
                                {item.itemType === 'THALI' ? 'Thali' : 'Meal'}
                              </span>
                            )}
                            {item.spiceApplicable && item.spiceLevel && item.spiceLevel !== 'NO_SPICE' && (
                              <span className="rounded bg-[#FAF8F4] border border-[#E5E1D8] px-1.5 py-0.5 text-[10px] font-medium text-[#6B655D]">
                                {item.spiceLevel === 'CUSTOM'
                                  ? item.customSpiceLabel || 'Custom Spice'
                                  : item.spiceLevel.replace('_', ' ')}
                              </span>
                            )}
                          </div>

                          {item.prepTimeMinutes && (
                            <span className="text-[11px] font-medium text-slate-400">
                              ~{item.prepTimeMinutes} mins
                            </span>
                          )}
                        </div>

                        {/* Dish Details */}
                        <h3 className="font-bold text-slate-900 text-base group-hover:text-orange-950">
                          {item.name}
                        </h3>

                        <div className="mt-1 font-semibold tabular-nums text-slate-900 text-sm">
                          {priceLabel}
                          {hasVariants && (
                            <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                              ({activeVariants.length} sizes)
                            </span>
                          )}
                        </div>

                        {item.description && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {/* Action Button */}
                      <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-100">
                        {itemInCartCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                            <Check className="h-3.5 w-3.5" />
                            {itemInCartCount} in cart
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            {hasVariants ? 'Select Size' : hasOptions ? 'Customizable' : 'Standard'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleItemAddClick(item)}
                          style={
                            hasOptions
                              ? {
                                  borderColor: siteContent?.accentColor || '#C84B1F',
                                  color: siteContent?.accentColor || '#C84B1F',
                                }
                              : {
                                  backgroundColor: siteContent?.accentColor || '#C84B1F',
                                  color: '#FFFFFF',
                                }
                          }
                          className={`flex items-center gap-1 rounded-xl px-3.5 py-1.5 font-bold text-xs transition ${
                            hasOptions
                              ? 'bg-white border hover:opacity-90'
                              : 'text-white shadow-xs hover:opacity-90'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                          <span>{hasOptions ? 'Customize' : 'Add'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* Floating Bottom Cart Bar */}
      {totalItemCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl">
          <button
            type="button"
            onClick={() => router.push(`/${tenantSlug}/cart`)}
            style={{ backgroundColor: effectiveAccent, color: accentTextColor }}
            className="flex w-full items-center justify-between rounded-xl px-5 py-3.5 shadow-sm transition-opacity hover:opacity-95 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/15">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div className="text-left">
                <span className="block font-semibold text-sm leading-tight">
                  {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
                </span>
                <span className="block text-xs font-medium leading-tight opacity-85">
                  ₹{(totalMinor / 100).toFixed(2)} (incl. taxes)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 font-bold text-sm">
              <span>View Cart</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        </div>
      )}

      {/* Customization Modal */}
      {activeItemForModal && (
        <FoodDetailsModal
          item={activeItemForModal}
          accentColor={effectiveAccent}
          themePreset={siteContent?.themePreset}
          onClose={() => setActiveItemForModal(null)}
          onAddToCart={handleModalAddToCart}
        />
      )}
      </div>
    </div>
  );
}

export default function CustomerMenuPage() {
  const params = useParams();
  const tenantSlug = params.tenantSlug as string;

  return (
    <CustomerCartProvider tenantSlug={tenantSlug}>
      <CustomerMenuContent />
    </CustomerCartProvider>
  );
}
