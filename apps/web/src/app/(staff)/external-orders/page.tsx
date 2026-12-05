'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck,
  Clock,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Check,
  RefreshCw,
  Package,
  MapPin,
  Phone,
  Sparkles,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  AuthMeResponseDto,
  ExternalOrderDto,
  ExternalFoodProvider,
} from '@restaurant-saas/contracts';

const PROVIDER_LABEL: Record<ExternalFoodProvider, string> = {
  ZOMATO: 'Zomato',
  SWIGGY: 'Swiggy',
  UBER_EATS: 'Uber Eats',
  AGGREGATOR_SANDBOX: 'Sandbox',
};

const STATUS_META: Record<string, { label: string; dot: string; text: string }> = {
  PLACED: { label: 'New', dot: 'bg-[#D97706]', text: 'text-[#92400E]' },
  ACCEPTED: { label: 'Accepted', dot: 'bg-[#C84B1F]', text: 'text-[#9A3412]' },
  PREPARING: { label: 'Preparing', dot: 'bg-[#C84B1F]', text: 'text-[#9A3412]' },
  READY: { label: 'Ready', dot: 'bg-[#16A34A]', text: 'text-[#166534]' },
  COMPLETED: { label: 'Picked up', dot: 'bg-[#7A756D]', text: 'text-[#524F49]' },
  REJECTED: { label: 'Rejected', dot: 'bg-[#DC2626]', text: 'text-[#991B1B]' },
  CANCELLED: { label: 'Cancelled', dot: 'bg-[#DC2626]', text: 'text-[#991B1B]' },
};

function formatMinor(minor: number, currency = 'INR') {
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  return `${symbol}${(minor / 100).toFixed(2)}`;
}

function formatCountdown(deadlineIso: string | null | undefined, nowMs: number) {
  if (!deadlineIso) return null;
  const diffSec = Math.floor((new Date(deadlineIso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return { text: 'Expired', urgent: true };
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return {
    text: `${mins}:${secs.toString().padStart(2, '0')}`,
    urgent: diffSec <= 60,
  };
}

export default function StaffExternalOrdersPage() {
  const [locationId, setLocationId] = useState<string>('');
  const [orders, setOrders] = useState<ExternalOrderDto[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Accept / Reject controls
  const [prepMinutes, setPrepMinutes] = useState(20);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const showToast = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const resolveLocation = useCallback(async () => {
    try {
      const saved = localStorage.getItem('staff_location_id');
      if (saved) {
        setLocationId(saved);
        return saved;
      }
      const profile = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
      const locId = profile.memberships[0]?.locations[0]?.id || '';
      if (locId) {
        localStorage.setItem('staff_location_id', locId);
        setLocationId(locId);
      }
      return locId;
    } catch {
      return '';
    }
  }, []);

  const loadOrders = useCallback(
    async (locIdOverride?: string) => {
      const targetLoc = locIdOverride || locationId || (await resolveLocation());
      if (!targetLoc) {
        setLoading(false);
        return;
      }
      try {
        setError(null);
        const params = new URLSearchParams();
        if (providerFilter !== 'ALL') params.set('provider', providerFilter);
        if (statusFilter !== 'ALL') params.set('status', statusFilter);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const list = await fetchWithAuth<ExternalOrderDto[]>(
          `/v1/staff/locations/${targetLoc}/external-orders${qs}`
        );
        setOrders(list || []);
        if (list && list.length > 0 && !selectedOrderId) {
          setSelectedOrderId(list[0].id);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load external delivery orders');
      } finally {
        setLoading(false);
      }
    },
    [locationId, providerFilter, statusFilter, selectedOrderId, resolveLocation]
  );

  useEffect(() => {
    loadOrders();
    const interval = setInterval(() => loadOrders(), 10000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  const selectedOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find((o) => o.id === selectedOrderId) || null;
  }, [orders, selectedOrderId]);

  const unacknowledgedCount = useMemo(
    () => orders.filter((o) => o.internalStatus === 'PLACED').length,
    [orders]
  );

  const handleAccept = async () => {
    if (!selectedOrder) return;
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(`/v1/staff/external-orders/${selectedOrder.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({
          prepTimeMinutes: prepMinutes,
          idempotencyKey: `accept:${selectedOrder.id}`,
        }),
      });
      showToast(`Order ${selectedOrder.externalOrderCode} accepted and routed to kitchen`);
      await loadOrders();
    } catch (err: any) {
      setError(err?.message || 'Failed to accept order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedOrder) return;
    if (!rejectReason.trim()) {
      setError('Please enter a rejection reason');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(`/v1/staff/external-orders/${selectedOrder.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          reason: rejectReason.trim(),
          idempotencyKey: `reject:${selectedOrder.id}`,
        }),
      });
      setShowRejectBox(false);
      setRejectReason('');
      showToast(`Order ${selectedOrder.externalOrderCode} rejected`);
      await loadOrders();
    } catch (err: any) {
      setError(err?.message || 'Failed to reject order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (nextStatus: 'PREPARING' | 'READY' | 'COMPLETED') => {
    if (!selectedOrder) return;
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(`/v1/staff/external-orders/${selectedOrder.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          idempotencyKey: `status:${selectedOrder.id}:${nextStatus}`,
        }),
      });
      showToast(`Order ${selectedOrder.externalOrderCode} marked ${nextStatus.toLowerCase()}`);
      await loadOrders();
    } catch (err: any) {
      setError(err?.message || 'Failed to update order status');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryAttempt = async () => {
    if (!selectedOrder?.latestDeliveryAttempt) return;
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(
        `/v1/staff/external-orders/${selectedOrder.id}/delivery-attempts/${selectedOrder.latestDeliveryAttempt.id}/retry`,
        { method: 'POST' }
      );
      showToast('Outbound provider sync retried');
      await loadOrders();
    } catch (err: any) {
      setError(err?.message || 'Failed to retry provider sync');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateOrder = async () => {
    if (!locationId) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetchWithAuth<{ internalOrderId?: string }>(
        `/v1/staff/locations/${locationId}/external-orders/simulate`,
        {
          method: 'POST',
          body: JSON.stringify({ provider: 'AGGREGATOR_SANDBOX' }),
        }
      );
      showToast('Simulated external delivery order received');
      await loadOrders();
      if (res?.internalOrderId) {
        setSelectedOrderId(res.internalOrderId);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to simulate sandbox order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-[#161513]">External delivery queue</h1>
          <p className="mt-1 text-sm text-[#524F49]">
            Marketplace orders from Zomato, Swiggy, Uber Eats, and sandbox channels
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadOrders()}
            aria-label="Refresh external orders"
            title="Refresh"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={handleSimulateOrder}
            disabled={submitting || !locationId}
            className="flex h-9 items-center gap-2 rounded-lg border border-[#E5E1D8] bg-white px-3.5 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6] disabled:opacity-50"
          >
            <Package className="h-4 w-4 text-[#C84B1F]" strokeWidth={1.5} />
            Simulate sandbox order
          </button>
        </div>
      </div>

      {/* Unacknowledged Alert */}
      {unacknowledgedCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>
              <span className="font-medium tabular-nums">{unacknowledgedCount}</span>{' '}
              {unacknowledgedCount === 1 ? 'order requires' : 'orders require'} acknowledgement
              before the marketplace deadline
            </span>
          </div>
        </div>
      )}

      {/* Feedback Banners */}
      {successMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{successMessage}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-white p-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium">
          {(['ALL', 'ZOMATO', 'SWIGGY', 'UBER_EATS', 'AGGREGATOR_SANDBOX'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProviderFilter(p)}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                providerFilter === p
                  ? 'bg-white text-[#161513]'
                  : 'text-[#524F49] hover:text-[#161513]'
              }`}
            >
              {p === 'ALL' ? 'All channels' : PROVIDER_LABEL[p]}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by order status"
          className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium text-[#161513] focus:border-[#C84B1F] focus:outline-none"
        >
          <option value="ALL">All statuses</option>
          <option value="PLACED">New (Unacknowledged)</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="PREPARING">Preparing</option>
          <option value="READY">Ready</option>
          <option value="COMPLETED">Picked up</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Split Queue & Detail Sheet */}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: External Order Queue */}
        <div className="min-w-0 space-y-2.5 lg:col-span-5">
          {loading && orders.length === 0 ? (
            <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 text-center text-sm text-[#7A756D]">
              Loading external orders...
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-[#E5E1D8] bg-white p-10 text-center text-[#7A756D]">
              <Truck className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
              <p className="text-sm font-medium text-[#524F49]">No external orders in queue</p>
              <p className="mt-1 text-xs text-[#7A756D]">
                Use Simulate sandbox order above or send a signed webhook
              </p>
            </div>
          ) : (
            orders.map((o) => {
              const isSelected = o.id === selectedOrderId;
              const statusMeta = STATUS_META[o.internalStatus] || {
                label: o.internalStatus,
                dot: 'bg-[#7A756D]',
                text: 'text-[#524F49]',
              };
              const countdown =
                o.internalStatus === 'PLACED'
                  ? formatCountdown(o.acknowledgementDeadline, nowMs)
                  : null;

              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(o.id);
                    setShowRejectBox(false);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#C84B1F] bg-[#EFECE6]'
                      : 'border-[#E5E1D8] bg-white hover:bg-[#F7F6F2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 py-0.5 text-[11px] font-medium text-[#161513]">
                        {PROVIDER_LABEL[o.provider] || o.provider}
                      </span>
                      <span className="font-mono-code text-sm font-medium tabular-nums text-[#161513]">
                        {o.externalOrderCode}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusMeta.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-[#524F49]">
                    <span>
                      <span className="tabular-nums">{o.items.length}</span> items ·{' '}
                      {o.fulfilmentType.toLowerCase()} · {o.providerPaymentMode}
                    </span>
                    <span className="font-mono-code font-medium tabular-nums text-[#161513]">
                      {formatMinor(o.totalMinor, o.currency)}
                    </span>
                  </div>

                  {countdown && (
                    <div
                      className={`mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono-code text-[11px] tabular-nums ${
                        countdown.urgent
                          ? 'bg-[#FEF2F2] text-[#991B1B]'
                          : 'bg-[#FFFBEB] text-[#92400E]'
                      }`}
                    >
                      <Clock className="h-3 w-3" strokeWidth={1.5} />
                      Acknowledge in {countdown.text}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right: Order Detail & Actions */}
        <div className="min-w-0 lg:col-span-7">
          {selectedOrder ? (
            <div className="space-y-5 rounded-xl border border-[#E5E1D8] bg-white p-5">
              {/* Top Row */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E1D8] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 py-0.5 text-xs font-medium text-[#161513]">
                      {PROVIDER_LABEL[selectedOrder.provider]}
                    </span>
                    <h2 className="font-mono-code text-base font-medium tabular-nums text-[#161513]">
                      {selectedOrder.externalOrderCode}
                    </h2>
                    <span className="text-xs text-[#7A756D]">
                      ({selectedOrder.orderNumber})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#7A756D]">
                    Outlet {selectedOrder.providerOutletId} · {selectedOrder.fulfilmentType} ·{' '}
                    {selectedOrder.providerPaymentMode}
                  </p>
                </div>

                <div className="text-right">
                  <div className="font-mono-code text-lg font-medium tabular-nums text-[#161513]">
                    {formatMinor(selectedOrder.totalMinor, selectedOrder.currency)}
                  </div>
                  <div className="text-xs text-[#7A756D]">
                    Net settlement{' '}
                    <span className="font-mono-code tabular-nums text-[#161513]">
                      {formatMinor(selectedOrder.netSettlementMinor, selectedOrder.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Delivery & Customer Info */}
              {(selectedOrder.maskedCustomerName ||
                selectedOrder.deliveryAddressSummary ||
                selectedOrder.riderStatus) && (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5 text-xs text-[#524F49] sm:grid-cols-2">
                  {selectedOrder.maskedCustomerName && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0 text-[#7A756D]" strokeWidth={1.5} />
                      <span>
                        {selectedOrder.maskedCustomerName}{' '}
                        {selectedOrder.maskedCustomerPhone && (
                          <span className="font-mono-code tabular-nums">
                            ({selectedOrder.maskedCustomerPhone})
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                  {selectedOrder.deliveryAddressSummary && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-[#7A756D]" strokeWidth={1.5} />
                      <span className="truncate">{selectedOrder.deliveryAddressSummary}</span>
                    </div>
                  )}
                  {selectedOrder.riderStatus && (
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <Truck className="h-4 w-4 shrink-0 text-[#7A756D]" strokeWidth={1.5} />
                      <span>Rider status: {selectedOrder.riderStatus}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Line Items */}
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-[#524F49]">Order items</h3>
                <div className="divide-y divide-[#E5E1D8] rounded-lg border border-[#E5E1D8]">
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code text-xs font-medium tabular-nums text-[#161513]">
                            {item.quantity}×
                          </span>
                          <span className="font-medium text-[#161513]">{item.itemName}</span>
                          {item.mappingStatus === 'UNMAPPED' && (
                            <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] text-[#92400E]">
                              Unmapped
                            </span>
                          )}
                        </div>
                        {item.selectedModifiers.length > 0 && (
                          <div className="mt-1 text-xs text-[#7A756D]">
                            {item.selectedModifiers.map((m) => m.name).join(', ')}
                          </div>
                        )}
                        {item.specialInstructions && (
                          <div className="mt-1 text-xs text-[#524F49]">
                            Note: {item.specialInstructions}
                          </div>
                        )}
                      </div>
                      <span className="font-mono-code text-xs tabular-nums text-[#161513]">
                        {formatMinor(item.lineTotalMinor, selectedOrder.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedOrder.specialInstructions && (
                <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-xs text-[#524F49]">
                  Order note: {selectedOrder.specialInstructions}
                </div>
              )}

              {/* Charges Breakdown */}
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-[#7A756D]">Subtotal</div>
                  <div className="mt-0.5 font-mono-code font-medium tabular-nums text-[#161513]">
                    {formatMinor(selectedOrder.subtotalMinor, selectedOrder.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#7A756D]">Packaging</div>
                  <div className="mt-0.5 font-mono-code font-medium tabular-nums text-[#161513]">
                    {formatMinor(selectedOrder.packagingChargeMinor, selectedOrder.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#7A756D]">Delivery fee</div>
                  <div className="mt-0.5 font-mono-code font-medium tabular-nums text-[#161513]">
                    {formatMinor(selectedOrder.deliveryChargeMinor, selectedOrder.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#7A756D]">Commission</div>
                  <div className="mt-0.5 font-mono-code font-medium tabular-nums text-[#991B1B]">
                    -{formatMinor(selectedOrder.commissionMinor, selectedOrder.currency)}
                  </div>
                </div>
              </div>

              {/* Outbound Sync Status */}
              {selectedOrder.latestDeliveryAttempt && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3.5 py-2.5 text-xs">
                  <div className="text-[#524F49]">
                    Provider sync ({selectedOrder.latestDeliveryAttempt.action}):{' '}
                    <span className="font-medium text-[#161513]">
                      {selectedOrder.latestDeliveryAttempt.status}
                    </span>
                    {selectedOrder.latestDeliveryAttempt.lastError && (
                      <span className="ml-2 text-[#991B1B]">
                        — {selectedOrder.latestDeliveryAttempt.lastError}
                      </span>
                    )}
                  </div>
                  {(selectedOrder.latestDeliveryAttempt.status === 'RETRYING' ||
                    selectedOrder.latestDeliveryAttempt.status === 'DEAD_LETTER') && (
                    <button
                      type="button"
                      onClick={handleRetryAttempt}
                      disabled={submitting}
                      className="flex h-7 items-center gap-1.5 rounded-md border border-[#E5E1D8] bg-white px-2.5 font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Retry sync
                    </button>
                  )}
                </div>
              )}

              {/* Action Controls */}
              <div className="space-y-3 border-t border-[#E5E1D8] pt-4">
                {selectedOrder.internalStatus === 'PLACED' && (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="text-xs font-medium text-[#524F49]">
                        Prep ETA (min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={prepMinutes}
                        onChange={(e) => setPrepMinutes(Number(e.target.value))}
                        className="h-9 w-20 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAccept}
                        disabled={submitting}
                        className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" strokeWidth={1.5} />
                        Accept &amp; send to kitchen
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRejectBox((v) => !v)}
                        disabled={submitting}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
                      >
                        <XCircle className="h-4 w-4" strokeWidth={1.5} />
                        Reject
                      </button>
                    </div>

                    {showRejectBox && (
                      <div className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3">
                        <input
                          type="text"
                          placeholder="Reason (e.g. Item out of stock, kitchen closed)"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          className="h-9 flex-1 rounded-lg border border-[#E5E1D8] bg-white px-3 text-xs text-[#161513] focus:border-[#DC2626] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleReject}
                          disabled={submitting}
                          className="h-9 rounded-lg bg-[#DC2626] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#B91C1C]"
                        >
                          Confirm reject
                        </button>
                      </div>
                    )}
                  </>
                )}

                {selectedOrder.internalStatus === 'ACCEPTED' && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate('PREPARING')}
                    disabled={submitting}
                    className="flex h-9 w-full items-center justify-center rounded-lg bg-[#C84B1F] text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
                  >
                    Mark preparing
                  </button>
                )}

                {selectedOrder.internalStatus === 'PREPARING' && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate('READY')}
                    disabled={submitting}
                    className="flex h-9 w-full items-center justify-center rounded-lg bg-[#16A34A] text-xs font-medium text-white transition-colors hover:bg-[#15803D]"
                  >
                    Mark ready for pickup
                  </button>
                )}

                {selectedOrder.internalStatus === 'READY' && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate('COMPLETED')}
                    disabled={submitting}
                    className="flex h-9 w-full items-center justify-center rounded-lg bg-[#161513] text-xs font-medium text-white transition-colors hover:bg-[#2C2A27]"
                  >
                    Mark picked up by rider
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E5E1D8] bg-white p-10 text-center text-[#7A756D]">
              <Truck className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
              <p className="text-sm text-[#524F49]">Select an external order to inspect details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
