'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { publicFetch } from '@/lib/api';
import { CustomerCartProvider, useCustomerCart } from '@/lib/customer-cart';
import {
  cacheTenantTheme,
  getCachedTenantTheme,
  getContrastTextColor,
  hexToSoftTint,
  normalizeAccentColor,
  resolveStorefrontTheme,
} from '@/components/storefront/theme';
import {
  ArrowLeft,
  Trash2,
  Plus,
  Minus,
  UtensilsCrossed,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Tag,
  X,
} from 'lucide-react';
import type {
  CustomerOrderResponseDto,
  PublicOfferDto,
  PublicSiteResponseDto,
  ValidateOfferResponseDto,
} from '@restaurant-saas/contracts';

function CartCheckoutContent() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;

  const {
    session,
    setSession,
    items,
    updateQuantity,
    removeItem,
    clearCart,
    subtotalMinor,
    taxMinor,
    totalMinor,
    taxRatePercent,
  } = useCustomerCart();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [redirectingOrderId, setRedirectingOrderId] = useState<string | null>(null);
  const [connectingTable, setConnectingTable] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const cachedTheme = useMemo(() => getCachedTenantTheme(tenantSlug), [tenantSlug]);
  const [siteTheme, setSiteTheme] = useState<{
    themePreset: PublicSiteResponseDto['themePreset'];
    accentColor: string;
  } | null>(cachedTheme);

  const theme = resolveStorefrontTheme(siteTheme?.themePreset);
  const accentColor = normalizeAccentColor(siteTheme?.accentColor);
  const accentTextColor = getContrastTextColor(accentColor);
  const accentSoftBg = hexToSoftTint(accentColor, 0.1);

  useEffect(() => {
    if (!tenantSlug) return;
    let cancelled = false;
    publicFetch<PublicSiteResponseDto>(`/v1/public/site/${encodeURIComponent(tenantSlug)}`)
      .then((res) => {
        if (cancelled || !res) return;
        setSiteTheme({ themePreset: res.themePreset, accentColor: res.accentColor });
        cacheTenantTheme(tenantSlug, res.themePreset, res.accentColor);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tenantSlug]);

  // Offers & Promo Code state
  const [availableOffers, setAvailableOffers] = useState<PublicOfferDto[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<PublicOfferDto | null>(null);
  const [discountMinor, setDiscountMinor] = useState(0);
  const [offerFeedback, setOfferFeedback] = useState<string | null>(null);
  const [validatingOffer, setValidatingOffer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadOffers() {
      try {
        const qs = session?.locationId
          ? `?locationId=${encodeURIComponent(session.locationId)}`
          : '';
        const list = await publicFetch<PublicOfferDto[]>(
          `/v1/public/offers/${encodeURIComponent(tenantSlug)}${qs}`
        );
        if (!cancelled) setAvailableOffers(list || []);
      } catch {
        // Non-blocking: cart still works without offers
      }
    }
    loadOffers();
    return () => {
      cancelled = true;
    };
  }, [tenantSlug, session?.locationId]);

  const validateAndApplyOffer = useCallback(
    async (opts: { offerId?: string; offerCode?: string }) => {
      if (!session?.sessionToken) {
        setOfferFeedback('Connect to a table first to apply offers.');
        return;
      }
      setValidatingOffer(true);
      setOfferFeedback(null);
      try {
        const res = await publicFetch<ValidateOfferResponseDto>('/v1/customer/offers/validate', {
          method: 'POST',
          body: JSON.stringify({
            sessionToken: session.sessionToken,
            offerId: opts.offerId,
            offerCode: opts.offerCode,
            subtotalMinor,
          }),
        });
        if (res.valid && res.offer) {
          setAppliedOffer(res.offer);
          setDiscountMinor(res.discountMinor);
          setOfferFeedback(null);
        } else {
          setAppliedOffer(null);
          setDiscountMinor(0);
          setOfferFeedback(res.reason || 'Offer is not applicable to your cart.');
        }
      } catch (err: any) {
        setOfferFeedback(err.message || 'Could not validate promo code.');
      } finally {
        setValidatingOffer(false);
      }
    },
    [session?.sessionToken, subtotalMinor]
  );

  // Re-evaluate applied offer when cart subtotal changes
  useEffect(() => {
    if (!appliedOffer || !session?.sessionToken) return;
    validateAndApplyOffer({ offerId: appliedOffer.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotalMinor]);

  const finalTotalMinor = Math.max(0, totalMinor - discountMinor);

  const handleConnectDemoTable = async () => {
    try {
      setConnectingTable(true);
      setErrorMessage(null);
      const data = await publicFetch<any>('/v1/public/table/resolve-qr', {
        method: 'POST',
        body: JSON.stringify({ qrToken: 'demo-table-4' }),
      });
      setSession(data);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to connect to Table 4');
    } finally {
      setConnectingTable(false);
    }
  };

  const handlePlaceOrder = async () => {
    let activeSession = session;
    if (!activeSession || !activeSession.sessionToken) {
      // Auto-connect to demo table so customer is not blocked
      try {
        const data = await publicFetch<any>('/v1/public/table/resolve-qr', {
          method: 'POST',
          body: JSON.stringify({ qrToken: 'demo-table-4' }),
        });
        setSession(data);
        activeSession = data;
      } catch (tableErr: any) {
        setErrorMessage('No active table session found. Please connect to a table before placing your order.');
        return;
      }
    }

    if (!activeSession) {
      setErrorMessage('No active table session found. Please connect to a table before placing your order.');
      return;
    }

    if (items.length === 0) {
      setErrorMessage('Your cart is empty.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      // Unique idempotency key per checkout attempt
      const idempotencyKey = `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const payload = {
        sessionToken: activeSession.sessionToken,
        idempotencyKey,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        offerId: appliedOffer?.id || undefined,
        offerCode: appliedOffer?.code || undefined,
        items: items.map((item) => ({
          itemId: item.itemId,
          variantId: item.variantId,
          selectedMealComponentIds: item.selectedMealComponentIds,
          quantity: item.quantity,
          modifierIds: item.selectedModifiers.map((m) => m.id),
          notes: item.notes,
        })),
      };

      const orderResult = await publicFetch<CustomerOrderResponseDto>('/v1/customer/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!orderResult?.orderId) {
        throw new Error('Order was created but no order ID was returned.');
      }

      const targetPath = `/${tenantSlug}/order/${orderResult.orderId}`;

      // Show redirecting state before clearing cart so "Your Cart is Empty" never flashes
      setRedirectingOrderId(orderResult.orderId);
      clearCart();

      // Navigate to order tracking page with hard-navigation fallback if soft transition stalls
      router.replace(targetPath);
      setTimeout(() => {
        if (typeof window !== 'undefined' && !window.location.pathname.includes(`/order/${orderResult.orderId}`)) {
          window.location.assign(targetPath);
        }
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit order. Please ask staff for assistance.');
      setIsSubmitting(false);
    }
  };

  if (redirectingOrderId) {
    return (
      <div
        style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
        className="flex min-h-screen flex-col items-center justify-center px-4 text-center"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="mt-4 font-semibold text-xl">Order Sent to Kitchen</h2>
        <p style={{ color: theme.textSecondary }} className="mt-1 text-sm">
          Redirecting you to live kitchen tracking and your consolidated bill...
        </p>
        <Loader2 className="mt-5 h-6 w-6 animate-spin" style={{ color: accentColor }} />
        <Link
          href={`/${tenantSlug}/order/${redirectingOrderId}`}
          style={{ backgroundColor: accentColor, color: accentTextColor }}
          className="mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 font-medium text-sm transition-opacity hover:opacity-90"
        >
          <span>Open Live Order Tracker</span>
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
        className="flex min-h-screen flex-col items-center justify-center px-4 text-center"
      >
        <div
          style={{ backgroundColor: accentSoftBg, color: accentColor }}
          className="flex h-16 w-16 items-center justify-center rounded-xl"
        >
          <UtensilsCrossed className="h-8 w-8" />
        </div>
        <h2 className="mt-4 font-semibold text-xl">Your Cart is Empty</h2>
        <p style={{ color: theme.textSecondary }} className="mt-1 text-sm">
          Discover our mouth-watering dishes and add them to your order.
        </p>
        <Link
          href={`/${tenantSlug}/menu`}
          style={{ backgroundColor: accentColor, color: accentTextColor }}
          className="mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 font-medium text-sm transition-opacity hover:opacity-90"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Browse Menu</span>
        </Link>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }} className="min-h-screen">
    <div className="mx-auto max-w-2xl px-4 py-4 pb-20">
      {/* Back to Menu */}
      <div className="flex items-center justify-between mb-4">
        <Link
          href={`/${tenantSlug}/menu`}
          style={{ color: theme.textSecondary }}
          className="inline-flex items-center gap-1.5 text-xs font-bold hover:opacity-80"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Menu</span>
        </Link>
        <button
          onClick={clearCart}
          className="text-xs font-medium text-red-600 hover:underline"
        >
          Clear Cart
        </button>
      </div>

      {/* Table Badge Header */}
      {session ? (
        <div
          style={{ backgroundColor: theme.cardBg, borderColor: theme.border }}
          className="rounded-xl border p-4 shadow-xs mb-5 flex items-center justify-between"
        >
          <div>
            <span style={{ color: accentColor }} className="text-xs font-medium">
              Table order
            </span>
            <h1 style={{ color: theme.textPrimary }} className="font-semibold text-lg">
              {session.tenantName} • {session.tableLabel}
            </h1>
          </div>
          <span
            style={{ backgroundColor: accentSoftBg, color: accentColor }}
            className="rounded-lg px-2.5 py-1 font-mono font-semibold text-xs"
          >
            {session.tableCode}
          </span>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs mb-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-amber-800 font-bold text-xs">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <span>Table Connection Required</span>
            </div>
            <p className="text-xs text-amber-700 mt-0.5">
              Dine-in orders are served to your table. Connect to Table 4 to proceed.
            </p>
          </div>
          <button
            type="button"
            disabled={connectingTable}
            onClick={handleConnectDemoTable}
            style={{ backgroundColor: accentColor, color: accentTextColor }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs hover:opacity-90 disabled:opacity-50 transition"
          >
            {connectingTable ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Connecting...</span>
              </>
            ) : (
              <span>Connect Table 4 (T-04)</span>
            )}
          </button>
        </div>
      )}

      {/* Cart Items List */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden mb-5">
        <div className="border-b border-slate-100 px-4 py-3 bg-slate-50/50">
          <h2 className="font-bold text-slate-900 text-sm">Order Items ({items.length})</h2>
        </div>

        <div className="divide-y divide-slate-100">
          {items.map((item) => (
            <div key={item.cartItemId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded-xs border p-0.5 ${
                      item.isVegetarian ? 'border-emerald-600' : 'border-red-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        item.isVegetarian ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    />
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {item.name}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''}
                  </span>
                </div>

                {/* Meal Components Summary */}
                {item.mealComponentNames && item.mealComponentNames.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    Includes: {item.mealComponentNames.join(', ')}
                  </p>
                )}

                {/* Modifiers List */}
                {item.selectedModifiers.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {item.selectedModifiers.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                      >
                        {m.name} {m.priceMinor > 0 && `(+₹${(m.priceMinor / 100).toFixed(2)})`}
                      </span>
                    ))}
                  </div>
                )}

                {item.notes && (
                  <p className="mt-1 text-xs italic text-slate-500">Note: {item.notes}</p>
                )}

                <div className="mt-1 text-xs font-semibold text-slate-700">
                  ₹{(item.unitPriceMinor / 100).toFixed(2)} each
                </div>
              </div>

              {/* Quantity controls & item total */}
              <div className="flex items-center justify-between sm:justify-end gap-3 self-end sm:self-center">
                <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.cartItemId, item.quantity - 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 shadow-xs hover:bg-slate-100"
                  >
                    {item.quantity === 1 ? <Trash2 className="h-3.5 w-3.5 text-red-500" /> : <Minus className="h-3.5 w-3.5" />}
                  </button>
                  <span className="w-8 text-center font-bold text-slate-900 text-xs">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.cartItemId, item.quantity + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-slate-600 shadow-xs hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="w-20 text-right font-semibold tabular-nums text-slate-900 text-sm">
                  ₹{(item.itemTotalMinor / 100).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Customer Optional Contact Info */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs mb-5">
        <h3 className="font-bold text-slate-900 text-sm mb-3">Customer Details (Optional)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Your Name</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Rahul"
              className="w-full rounded-xl border border-slate-200 p-2.5 text-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              className="w-full rounded-xl border border-slate-200 p-2.5 text-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Offers & Promo Code */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs mb-5">
        <div className="flex items-center gap-2 mb-3">
          <Tag className="h-4 w-4" style={{ color: accentColor }} />
          <h3 className="font-bold text-slate-900 text-sm">Offers &amp; Promo Code</h3>
        </div>

        {appliedOffer ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-800">
                  {appliedOffer.name}
                </span>
                {appliedOffer.code && (
                  <span className="rounded bg-emerald-200/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-900">
                    {appliedOffer.code}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                You save ₹{(discountMinor / 100).toFixed(2)} on this order
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAppliedOffer(null);
                setDiscountMinor(0);
                setOfferFeedback(null);
              }}
              aria-label="Remove applied offer"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter promo code (e.g. FLAT20)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-orange-500 focus:outline-hidden"
              />
              <button
                type="button"
                disabled={validatingOffer || !promoCodeInput.trim()}
                onClick={() => validateAndApplyOffer({ offerCode: promoCodeInput.trim() })}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {validatingOffer ? 'Checking...' : 'Apply'}
              </button>
            </div>

            {offerFeedback && (
              <p className="text-xs font-medium text-rose-600">{offerFeedback}</p>
            )}

            {availableOffers.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-medium text-slate-500">
                  Available offers
                </p>
                <div className="space-y-2">
                  {availableOffers.map((offer) => (
                    <div
                      key={offer.id}
                      style={{ borderColor: accentSoftBg, backgroundColor: accentSoftBg }}
                      className="flex items-center justify-between rounded-xl border px-3 py-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {offer.name}
                          </span>
                          {offer.code && (
                            <span
                              style={{ backgroundColor: '#FFFFFF', color: accentColor }}
                              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                            >
                              {offer.code}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {offer.offerType === 'PERCENTAGE'
                            ? `${offer.discountValue}% off`
                            : `₹${(offer.discountValue / 100).toFixed(0)} off`}
                          {offer.minOrderMinor > 0
                            ? ` • Min order ₹${(offer.minOrderMinor / 100).toFixed(0)}`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={validatingOffer}
                        onClick={() => validateAndApplyOffer({ offerId: offer.id })}
                        style={{ backgroundColor: accentColor, color: accentTextColor }}
                        className="rounded-lg px-3 py-1.5 text-[11px] font-bold hover:opacity-90 disabled:opacity-50"
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bill Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs mb-6">
        <h3 className="font-bold text-slate-900 text-sm mb-3">Bill Breakdown</h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Item Subtotal</span>
            <span className="font-semibold text-slate-900">₹{(subtotalMinor / 100).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>
              {taxRatePercent !== null && taxRatePercent !== undefined
                ? `Taxes & GST (${taxRatePercent}%)`
                : 'Taxes (Unconfigured)'}
            </span>
            <span className="font-semibold text-slate-900">₹{(taxMinor / 100).toFixed(2)}</span>
          </div>
          {discountMinor > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>
                Offer Discount{appliedOffer?.code ? ` (${appliedOffer.code})` : ''}
              </span>
              <span className="font-bold">-₹{(discountMinor / 100).toFixed(2)}</span>
            </div>
          )}
          <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
            <div>
              <span className="font-semibold text-slate-900 text-base">Total amount</span>
              <p className="text-[11px] text-slate-500">Pay at table after dining</p>
            </div>
            <span style={{ color: accentColor }} className="font-semibold tabular-nums text-xl">
              ₹{(finalTotalMinor / 100).toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Place Order CTA */}
      <button
        type="button"
        disabled={isSubmitting}
        onClick={handlePlaceOrder}
        style={{ backgroundColor: accentColor, color: accentTextColor }}
        className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 font-semibold transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Sending Order to Kitchen...</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-5 w-5" />
            <span>Confirm & Send to Kitchen • ₹{(finalTotalMinor / 100).toFixed(2)}</span>
          </>
        )}
      </button>

      <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 font-medium">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        <span>Prices verified server-side • One consolidated bill per table</span>
      </div>
    </div>
    </div>
  );
}

export default function CartCheckoutPage() {
  const params = useParams();
  const tenantSlug = params.tenantSlug as string;

  return (
    <CustomerCartProvider tenantSlug={tenantSlug}>
      <CartCheckoutContent />
    </CustomerCartProvider>
  );
}
