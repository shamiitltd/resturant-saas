'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { publicFetch } from '@/lib/api';
import {
  cacheTenantTheme,
  getCachedTenantTheme,
  getContrastTextColor,
  hexToSoftTint,
  normalizeAccentColor,
  resolveStorefrontTheme,
} from '@/components/storefront/theme';
import {
  Clock,
  CheckCircle2,
  ChefHat,
  UtensilsCrossed,
  ArrowRight,
  PlusCircle,
  Receipt,
  Loader2,
  AlertCircle,
  Sparkles,
  QrCode,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { UpiQrCode } from '@/components/UpiQrCode';
import type {
  CustomerOrderResponseDto,
  TableSessionOrdersSummaryDto,
  CustomerBillSummaryDto,
  PublicSiteResponseDto,
} from '@restaurant-saas/contracts';

const STATUS_STEPS = [
  { key: 'PLACED', label: 'Order Sent', description: 'Received by kitchen' },
  { key: 'ACCEPTED', label: 'Accepted', description: 'Queued for preparation' },
  { key: 'PREPARING', label: 'Preparing', description: 'Chef is cooking' },
  { key: 'READY', label: 'Ready', description: 'Plated & ready to serve' },
  { key: 'SERVED', label: 'Served', description: 'Enjoy your meal!' },
];

function getStatusStepIndex(status: string) {
  switch (status) {
    case 'PLACED':
      return 0;
    case 'ACCEPTED':
      return 1;
    case 'PREPARING':
      return 2;
    case 'READY':
      return 3;
    case 'SERVED':
    case 'COMPLETED':
      return 4;
    default:
      return 0;
  }
}

export default function OrderTrackingPage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;
  const orderId = params.orderId as string;

  const [order, setOrder] = useState<CustomerOrderResponseDto | null>(null);
  const [sessionSummary, setSessionSummary] = useState<TableSessionOrdersSummaryDto | null>(null);
  const [billSummary, setBillSummary] = useState<CustomerBillSummaryDto | null>(null);
  const [sessionTokenState, setSessionTokenState] = useState<string | null>(null);
  const [upiRefInput, setUpiRefInput] = useState('');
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
  const [submittingRef, setSubmittingRef] = useState(false);
  const [refFeedback, setRefFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());

  // Function to load authoritative order state from NestJS API (SEC-AUTH-01: Session Credential Enforced)
  const loadOrderAndSession = async () => {
    try {
      let sessionToken: string | undefined;
      try {
        const stored = localStorage.getItem('saas_table_session');
        if (stored) {
          const session = JSON.parse(stored);
          sessionToken = session.sessionToken;
        }
      } catch {
        // ignore
      }

      if (sessionToken) {
        setSessionTokenState(sessionToken);
      }

      const headers: Record<string, string> = {};
      if (sessionToken) {
        headers['x-session-token'] = sessionToken;
      }

      const orderData = await publicFetch<CustomerOrderResponseDto>(`/v1/customer/orders/${orderId}`, {
        headers,
      });
      setOrder(orderData);

      // Load session orders & consolidated bill if session token exists
      if (sessionToken) {
        const [summaryRes, billRes] = await Promise.allSettled([
          publicFetch<TableSessionOrdersSummaryDto>(`/v1/customer/sessions/${sessionToken}/orders`),
          publicFetch<CustomerBillSummaryDto>(`/v1/customer/sessions/${sessionToken}/bill`),
        ]);
        if (summaryRes.status === 'fulfilled') {
          setSessionSummary(summaryRes.value);
        }
        if (billRes.status === 'fulfilled') {
          setBillSummary(billRes.value);
        }
      }

      setLastRefreshedAt(new Date());
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Unable to load order status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!orderId) return;

    loadOrderAndSession();

    // SEC-RT-01: Authoritative live tracking via 5-second polling interval
    // Guarantees reconnect recovery, session isolation, and privacy without relying on unauthenticated WebSockets
    const pollInterval = setInterval(() => {
      loadOrderAndSession();
    }, 5000);

    return () => {
      clearInterval(pollInterval);
    };
  }, [orderId]);

  if (loading) {
    return (
      <div
        style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
        className="flex min-h-screen flex-col items-center justify-center p-6 text-center"
      >
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: accentColor }} />
        <h2 className="mt-4 font-bold text-lg">Retrieving Order Status...</h2>
        <p style={{ color: theme.textSecondary }} className="mt-1 text-sm">
          Connecting to restaurant live tracking
        </p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div
        style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
        className="flex min-h-screen flex-col items-center justify-center p-6 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="mt-3 font-bold text-lg">Order Not Found</h2>
        <p style={{ color: theme.textSecondary }} className="mt-1 text-sm">
          {error || 'Unable to locate order records'}
        </p>
        <button
          onClick={() => router.push(`/${tenantSlug}/menu`)}
          style={{ backgroundColor: accentColor, color: accentTextColor }}
          className="mt-4 rounded-xl px-4 py-2 font-semibold text-sm hover:opacity-90"
        >
          Return to Menu
        </button>
      </div>
    );
  }

  const currentStep = getStatusStepIndex(order.status);

  return (
    <div style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }} className="min-h-screen">
    <div className="mx-auto max-w-2xl px-4 py-4 pb-20">
      {/* Table & Order Header */}
      <div
        style={{ backgroundColor: theme.cardBg, borderColor: theme.border }}
        className="rounded-xl border p-5 shadow-xs mb-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <div style={{ color: accentColor }} className="flex items-center gap-1.5 text-xs font-medium">
              <ChefHat className="h-4 w-4" />
              <span>Live Kitchen Tracker</span>
            </div>
            <h1 className="font-semibold text-slate-900 text-xl mt-0.5">
              Order #{order.orderNumber}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {order.tableLabel} ({order.tableCode})
            </p>
          </div>

          <div className="text-right">
            <span
              style={{ backgroundColor: accentSoftBg, color: accentColor }}
              className="inline-flex items-center rounded-md px-2.5 py-1 font-mono font-semibold text-xs"
            >
              {order.status}
            </span>
            <p className="text-[10px] text-slate-400 mt-1">
              Updated {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          </div>
        </div>

        {/* Chef ETA Banner */}
        {order.chefEtaMinutes && order.status !== 'SERVED' && order.status !== 'COMPLETED' && order.status !== 'REJECTED' && order.status !== 'CANCELLED' && (
          <div
            style={{ borderColor: accentColor, backgroundColor: accentSoftBg }}
            className="mt-4 flex items-center gap-3 rounded-xl border p-3"
          >
            <div
              style={{ backgroundColor: accentColor, color: accentTextColor }}
              className="flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <span className="block font-bold text-slate-900 text-xs">Estimated Prep Time</span>
              <span style={{ color: accentColor }} className="block font-semibold text-sm">
                ~{order.chefEtaMinutes} minutes until ready
              </span>
            </div>
          </div>
        )}

        {/* Rejection / Cancellation Banner */}
        {(order.status === 'REJECTED' || order.status === 'CANCELLED') && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
              <AlertCircle className="h-5 w-5" />
              <span>Order {order.status === 'REJECTED' ? 'Rejected' : 'Cancelled'}</span>
            </div>
            {(order.rejectionReason || order.cancellationReason) && (
              <p className="mt-1 text-xs text-red-600 font-medium">
                Reason: {order.rejectionReason || order.cancellationReason}
              </p>
            )}
            <p className="mt-2 text-[11px] text-red-500">
              Please contact restaurant staff or place a new order from the menu.
            </p>
          </div>
        )}
      </div>

      {/* Visual Status Stepper */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs mb-5">
        <h2 className="font-bold text-slate-900 text-sm mb-4">Kitchen Progress</h2>

        <div className="relative">
          {/* Progress bar line */}
          <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-slate-200" />
          <div
            className="absolute left-4 top-4 w-0.5 transition-[height] duration-500"
            style={{
              backgroundColor: accentColor,
              height: `${(Math.min(currentStep, STATUS_STEPS.length - 1) / (STATUS_STEPS.length - 1)) * 100}%`,
            }}
          />

          <div className="space-y-6">
            {STATUS_STEPS.map((step, idx) => {
              const isPast = idx < currentStep;
              const isCompletedFinal =
                idx === STATUS_STEPS.length - 1 &&
                (order.status === 'SERVED' || order.status === 'COMPLETED');
              const isTicked = isPast || isCompletedFinal;
              const isCurrent = idx === currentStep && !isCompletedFinal;

              return (
                <div key={step.key} className="relative flex items-start gap-4">
                  {/* Step circle */}
                  <div
                    style={
                      isTicked
                        ? { borderColor: accentColor, backgroundColor: accentColor, color: accentTextColor }
                        : isCurrent
                        ? {
                            borderColor: accentColor,
                            backgroundColor: '#FFFFFF',
                            color: accentColor,
                            boxShadow: `0 0 0 4px ${accentSoftBg}`,
                          }
                        : undefined
                    }
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 transition ${
                      isTicked || isCurrent
                        ? ''
                        : 'border-slate-300 bg-white text-slate-400'
                    }`}
                  >
                    {isTicked ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <span className="text-xs font-bold">{idx + 1}</span>
                    )}
                  </div>

                  <div className="pt-0.5">
                    <span
                      style={isCurrent ? { color: accentColor } : undefined}
                      className={`block text-sm font-bold ${
                        isCurrent ? '' : isTicked ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </span>
                    <span className="block text-xs text-slate-500">{step.description}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ordered Items Summary */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden mb-5">
        <div className="border-b border-slate-100 px-4 py-3 bg-slate-50/50 flex justify-between items-center">
          <h2 className="font-bold text-slate-900 text-sm">Items in this Order</h2>
          <span className="text-xs font-semibold text-slate-900">
            ₹{(order.totalMinor / 100).toFixed(2)}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {order.items.map((item, i) => (
            <div key={i} className="p-4 flex justify-between items-start">
              <div>
                <span className="font-bold text-slate-900 text-sm">
                  {item.quantity}x {item.itemName}
                </span>

                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {item.selectedModifiers.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-medium"
                      >
                        {m.name}
                      </span>
                    ))}
                  </div>
                )}

                {item.notes && (
                  <p className="mt-1 text-xs italic text-slate-500">Note: {item.notes}</p>
                )}
              </div>

              <span className="font-bold text-slate-900 text-sm">
                ₹{(item.subtotalMinor / 100).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ADR-003 Consolidated Session Orders (Multiple orders per table) */}
      {sessionSummary && sessionSummary.orders.length > 1 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs mb-5">
          <div className="flex items-center gap-2 mb-2">
            <Receipt className="h-4 w-4 text-amber-700" />
            <h3 className="font-bold text-amber-950 text-sm">Consolidated Table Session</h3>
          </div>
          <p className="text-xs text-amber-800 mb-3">
            {sessionSummary.orders.length} orders submitted for this table. All orders are grouped onto one bill.
          </p>

          <div className="space-y-1.5 text-xs text-amber-950">
            {sessionSummary.orders.map((o) => (
              <div key={o.orderId} className="flex justify-between items-center py-1 border-b border-amber-200/50">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold">{o.orderNumber}</span>
                  <span className="rounded-full bg-amber-200/80 px-2 py-0.2 text-[10px] font-bold">
                    {o.status}
                  </span>
                </div>
                <span className="font-bold">₹{(o.totalMinor / 100).toFixed(2)}</span>
              </div>
            ))}

            <div className="flex justify-between items-baseline pt-2 font-semibold text-sm text-amber-950">
              <span>Consolidated Session Bill</span>
              <span className="text-base text-amber-900">
                ₹{(sessionSummary.consolidatedTotalMinor / 100).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Phase E: Consolidated Bill & Direct Restaurant UPI Payment (FR-PAY-02, FR-PAY-05) */}
      {billSummary && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs mb-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                style={{ backgroundColor: accentSoftBg, color: accentColor }}
                className="flex h-8 w-8 items-center justify-center rounded-xl"
              >
                <QrCode className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Consolidated Bill &amp; Payment</h3>
                <p className="text-[11px] text-slate-500">
                  {billSummary.bill ? `Bill ${billSummary.bill.billNumber}` : 'Live Table Session Total'}
                </p>
              </div>
            </div>

            {billSummary.bill?.status === 'VERIFIED_PAID' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Paid
              </span>
            ) : billSummary.bill?.status === 'PAYMENT_REPORTED' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800">
                <Clock className="h-3.5 w-3.5" />
                Awaiting Staff Verification
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                Unpaid
              </span>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Items Subtotal</span>
              <span className="font-semibold">₹{(billSummary.subtotalMinor / 100).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>
                {billSummary.taxRatePercent !== null
                  ? `Tax (GST ${billSummary.taxRatePercent}%)`
                  : 'Tax (0%)'}
              </span>
              <span className="font-semibold">₹{(billSummary.taxMinor / 100).toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-baseline border-t border-slate-200 pt-2 font-semibold text-sm text-slate-900">
              <span>Total Payable to Restaurant</span>
              <span style={{ color: accentColor }} className="text-base">
                ₹{(billSummary.totalMinor / 100).toFixed(2)}
              </span>
            </div>
          </div>

          {billSummary.bill?.status !== 'VERIFIED_PAID' && billSummary.paymentSettings?.isActive && (
            <div
              style={{ borderColor: accentSoftBg, backgroundColor: accentSoftBg }}
              className="rounded-xl border p-4 space-y-3"
            >
              <div className="text-center">
                <p className="text-xs font-bold text-slate-900">
                  Pay Directly to {billSummary.paymentSettings.displayName || billSummary.tenantName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {billSummary.paymentSettings.instructions ||
                    'Scan the restaurant UPI QR code with any UPI app and share your transaction reference below.'}
                </p>
              </div>

              <UpiQrCode
                upiId={billSummary.paymentSettings.upiId}
                displayName={billSummary.paymentSettings.displayName || billSummary.tenantName}
                amountMinor={billSummary.totalMinor}
                currency={billSummary.currency}
                qrAssetUrl={billSummary.paymentSettings.qrAssetUrl}
                size={148}
              />

              {refFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                    refFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-800 border border-red-200'
                  }`}
                >
                  {refFeedback.message}
                </div>
              )}

              {billSummary.bill?.status === 'PAYMENT_REPORTED' && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-[11px] text-blue-900">
                  Reference submitted:{' '}
                  <span className="font-mono font-bold">
                    {billSummary.bill.payments.find((p) => p.status === 'PAYMENT_REPORTED')?.customerReference}
                  </span>
                  . Staff will confirm receipt in the restaurant&apos;s UPI/bank app shortly.
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!sessionTokenState || !upiRefInput.trim()) return;
                  setSubmittingRef(true);
                  setRefFeedback(null);
                  try {
                    const updated = await publicFetch<CustomerBillSummaryDto>(
                      `/v1/customer/sessions/${sessionTokenState}/bill/payment-reference`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          sessionToken: sessionTokenState,
                          method: 'RESTAURANT_UPI_QR',
                          customerReference: upiRefInput.trim(),
                          idempotencyKey: `cust-upi-${billSummary.tableSessionId}-${Date.now()}`,
                        }),
                      }
                    );
                    setBillSummary(updated);
                    setUpiRefInput('');
                    setRefFeedback({
                      type: 'success',
                      message:
                        'Reference sent to reception! Your bill remains pending until staff confirms receipt.',
                    });
                  } catch (err: any) {
                    setRefFeedback({
                      type: 'error',
                      message: err.message || 'Could not submit UPI reference',
                    });
                  } finally {
                    setSubmittingRef(false);
                  }
                }}
                className="space-y-2 pt-1"
              >
                <label
                  htmlFor="customer-upi-ref"
                  className="block text-[11px] font-bold text-slate-700"
                >
                  Paid via UPI? Enter 12-digit UTR / Transaction Reference (optional)
                </label>
                <div className="flex gap-2">
                  <input
                    id="customer-upi-ref"
                    type="text"
                    value={upiRefInput}
                    onChange={(e) => setUpiRefInput(e.target.value)}
                    placeholder="e.g. 423116789045"
                    minLength={4}
                    maxLength={64}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#C84B1F] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingRef || upiRefInput.trim().length < 4}
                    style={{ backgroundColor: accentColor, color: accentTextColor }}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-50 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{submittingRef ? 'Sending...' : 'Notify Staff'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Order More CTA */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Link
          href={`/${tenantSlug}/menu`}
          style={{ backgroundColor: accentColor, color: accentTextColor }}
          className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3.5 font-semibold transition-opacity hover:opacity-90"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Add More Dishes to Table</span>
        </Link>
      </div>
    </div>
    </div>
  );
}
