'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  RefreshCw,
  Search,
  Eye,
  Bell,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import {
  StatTile,
  Surface,
  Badge,
  Button,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type {
  StaffOrderDto,
  OrderLifecycleStatus,
  StaffBillingQueueResponseDto,
} from '@restaurant-saas/contracts';
import OrderDetailModal from '../components/OrderDetailModal';
import SetEtaModal from '../components/SetEtaModal';
import CancelOrderModal from '../components/CancelOrderModal';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All Orders' },
  { key: 'PLACED', label: 'New / Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'In Kitchen' },
  { key: 'READY', label: 'Ready' },
  { key: 'SERVED', label: 'Served' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

function getStatusTone(status: string): 'warning' | 'info' | 'brand' | 'success' | 'danger' | 'neutral' {
  switch (status) {
    case 'PLACED':
      return 'warning';
    case 'ACCEPTED':
      return 'info';
    case 'PREPARING':
      return 'brand';
    case 'READY':
    case 'SERVED':
    case 'COMPLETED':
      return 'success';
    case 'CANCELLED':
    case 'REJECTED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export default function ReceptionDashboardPage() {
  const [orders, setOrders] = useState<StaffOrderDto[]>([]);
  const [billingQueue, setBillingQueue] = useState<StaffBillingQueueResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hasNewUnseenOrder, setHasNewUnseenOrder] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<StaffOrderDto | null>(null);
  const [isEtaModalOpen, setIsEtaModalOpen] = useState(false);
  const [cancelModalAction, setCancelModalAction] = useState<'REJECT' | 'CANCEL' | null>(null);

  const loadOrders = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    else setRefreshing(true);

    try {
      const [ordersRes, billingRes] = await Promise.allSettled([
        fetchWithAuth<StaffOrderDto[]>('/v1/staff/orders'),
        fetchWithAuth<StaffBillingQueueResponseDto>('/v1/staff/billing/queue'),
      ]);

      if (ordersRes.status === 'rejected') {
        throw ordersRes.reason;
      }

      const data = ordersRes.value;
      if (billingRes.status === 'fulfilled') {
        setBillingQueue(billingRes.value);
      }

      setOrders((prev) => {
        const prevPlacedIds = new Set(prev.filter((o) => o.status === 'PLACED').map((o) => o.id));
        const newPlaced = data.filter((o) => o.status === 'PLACED' && !prevPlacedIds.has(o.id));
        if (newPlaced.length > 0 && prev.length > 0) {
          setHasNewUnseenOrder(true);
        }
        return data;
      });

      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch staff orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(false);
    const interval = setInterval(() => {
      loadOrders(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  const handleUpdateStatus = async (orderId: string, targetStatus: OrderLifecycleStatus, notes?: string) => {
    try {
      await fetchWithAuth(`/v1/staff/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: targetStatus, notes }),
      });
      await loadOrders(true);
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: targetStatus, settlementNotes: notes } : null));
      }
      setActionError(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update order status');
    }
  };

  const handleSetEta = async (etaMinutes: number, notes?: string) => {
    if (!selectedOrder) return;
    await fetchWithAuth(`/v1/staff/orders/${selectedOrder.id}/eta`, {
      method: 'PATCH',
      body: JSON.stringify({ chefEtaMinutes: etaMinutes, notes }),
    });
    await loadOrders(true);
    setSelectedOrder(null);
  };

  const handleCancelOrReject = async (reason: string) => {
    if (!selectedOrder || !cancelModalAction) return;
    const targetStatus: OrderLifecycleStatus = cancelModalAction === 'REJECT' ? 'REJECTED' : 'CANCELLED';
    await fetchWithAuth(`/v1/staff/orders/${selectedOrder.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: targetStatus,
        rejectionReason: cancelModalAction === 'REJECT' ? reason : undefined,
        cancellationReason: cancelModalAction === 'CANCEL' ? reason : undefined,
      }),
    });
    await loadOrders(true);
    setSelectedOrder(null);
  };

  const placedCount = orders.filter((o) => o.status === 'PLACED').length;

  const todayStartMs = new Date().setHours(0, 0, 0, 0);
  const todayOrders = orders.filter((o) => {
    if (o.status === 'CANCELLED' || o.status === 'REJECTED') return false;
    const createdMs = Date.parse(o.createdAt);
    return Number.isFinite(createdMs) && createdMs >= todayStartMs;
  });
  const totalRevenueMinor = todayOrders.reduce((sum, o) => sum + o.totalMinor, 0);

  const completedRevenueMinor = billingQueue
    ? billingQueue.summary.totalSalesMinor
    : todayOrders.filter((o) => o.status === 'COMPLETED').reduce((sum, o) => sum + o.totalMinor, 0);

  const cashCollectedMinor = billingQueue ? billingQueue.summary.cashCollectedMinor : 0;
  const upiCollectedMinor = billingQueue ? billingQueue.summary.upiCollectedMinor : 0;

  const pendingSettlementMinor = billingQueue
    ? billingQueue.sessions
        .filter((s) => s.bill?.status !== 'VERIFIED_PAID')
        .reduce((sum, s) => sum + (s.bill ? s.bill.totalMinor : s.estimatedTotalMinor), 0)
    : orders
        .filter((o) => ['SERVED', 'READY', 'PREPARING', 'ACCEPTED', 'PLACED'].includes(o.status))
        .reduce((sum, o) => sum + o.totalMinor, 0);

  const filteredOrders = orders.filter((order) => {
    if (activeFilter === 'CANCELLED') {
      if (order.status !== 'CANCELLED' && order.status !== 'REJECTED') return false;
    } else if (activeFilter !== 'ALL' && order.status !== activeFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchOrderNum = order.orderNumber.toLowerCase().includes(q);
      const matchTable = order.tableCode.toLowerCase().includes(q) || order.tableLabel.toLowerCase().includes(q);
      const matchItem = order.items.some((i) => i.itemName.toLowerCase().includes(q));
      if (!matchOrderNum && !matchTable && !matchItem) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#161513]">
            Reception &amp; Order Desk
          </h1>
          <p className="mt-0.5 text-xs text-[#7A756D]">
            Monitor incoming table orders, coordinate kitchen prep, and track daily collections.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/billing"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-3.5 text-xs font-medium text-white hover:bg-[#AC3D16] transition-colors"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Billing &amp; Settlement</span>
          </Link>
          <Button
            variant="secondary"
            size="md"
            onClick={() => loadOrders(false)}
            disabled={loading || refreshing}
            icon={<RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {hasNewUnseenOrder && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F3D2C3] bg-[#FBF0EB] px-4 py-3 text-xs text-[#161513]">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-[#C84B1F] shrink-0" />
            <span>
              <strong className="font-semibold">New incoming order.</strong> Check the New / Placed queue below.
            </span>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setHasNewUnseenOrder(false);
              setActiveFilter('PLACED');
            }}
          >
            View New Orders
          </Button>
        </div>
      )}

      {(error || actionError) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError || error}</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setActionError(null);
              if (error) loadOrders(false);
            }}
          >
            {error ? 'Retry' : 'Dismiss'}
          </Button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Total Sales Today"
          value={`₹${(totalRevenueMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          sublabel={`Settled: ₹${(completedRevenueMinor / 100).toFixed(0)} · Active: ₹${(pendingSettlementMinor / 100).toFixed(0)}`}
          badge={<Badge tone="neutral">{todayOrders.length} orders</Badge>}
        />
        <StatTile
          label="Cash Collected"
          value={`₹${(cashCollectedMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          sublabel="Verified cash received today"
          badge={<Badge tone="success">CASH</Badge>}
        />
        <StatTile
          label="UPI Collected"
          value={`₹${(upiCollectedMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          sublabel="Verified direct UPI transfers today"
          badge={<Badge tone="info">UPI QR</Badge>}
        />
        <StatTile
          label="Pending Table Bills"
          value={`₹${(pendingSettlementMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          sublabel="Unsettled active table sessions"
          badge={<Badge tone="warning">OPEN</Badge>}
        />
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium scrollbar-none">
          {STATUS_FILTERS.map((f) => {
            const active = activeFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setActiveFilter(f.key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#161513] shadow-sm'
                    : 'text-[#524F49] hover:text-[#161513]'
                }`}
              >
                <span>{f.label}</span>
                {f.key === 'PLACED' && placedCount > 0 && (
                  <span className="rounded bg-[#FBF0EB] px-1.5 py-0.5 font-mono-code text-[10px] text-[#C84B1F]">
                    {placedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]" />
          <input
            type="text"
            aria-label="Search table, order, or item"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search table, order, item..."
            className="w-full rounded-lg border border-[#E5E1D8] bg-white py-2 pl-9 pr-3 text-xs text-[#161513] placeholder:text-[#7A756D] focus:border-[#C84B1F] focus:outline-none focus:ring-2 focus:ring-[#C84B1F]/15"
          />
        </div>
      </div>

      {/* Orders Table */}
      <Surface className="overflow-hidden">
        {loading ? (
          <LoadingState label="Syncing live order queue..." className="border-0" />
        ) : filteredOrders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No orders found"
            description="No orders match the current filter or search query."
            className="border-0"
          />
        ) : (
          <div className="overflow-x-auto scrollbar-sleek">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E1D8] bg-[#F7F6F2] text-[11px] font-medium uppercase tracking-[0.05em] text-[#7A756D]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Elapsed</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E1D8]">
                {filteredOrders.map((order) => {
                  const totalQty = order.items.reduce((acc, i) => acc + i.quantity, 0);
                  return (
                    <tr key={order.id} className="hover:bg-[#F7F6F2]/70 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono-code font-medium text-[#161513]">
                          #{order.orderNumber}
                        </span>
                        <span className="block text-[11px] text-[#7A756D]">
                          {order.serviceMode === 'COUNTER_SERVICE' ? 'Counter' : 'Dine-in'}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <Badge tone="neutral">{order.tableCode}</Badge>
                        <span className="block mt-1 text-[11px] text-[#7A756D]">
                          {order.tableLabel}
                        </span>
                      </td>

                      <td className="px-4 py-3 max-w-[240px]">
                        <p className="font-medium text-[#161513] truncate">
                          {order.items.map((i) => `${i.quantity}x ${i.itemName}`).join(', ')}
                        </p>
                        <span className="text-[11px] text-[#7A756D] tabular-nums">
                          {totalQty} {totalQty === 1 ? 'item' : 'items'}
                        </span>
                      </td>

                      <td className="px-4 py-3 font-mono-code font-medium text-[#161513]">
                        ₹{(order.totalMinor / 100).toFixed(2)}
                      </td>

                      <td className="px-4 py-3">
                        <Badge tone={getStatusTone(order.status)}>{order.status}</Badge>
                        {order.chefEtaMinutes && (
                          <span className="block mt-1 text-[11px] text-[#7A756D] tabular-nums">
                            ETA ~{order.chefEtaMinutes}m
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono-code text-[#524F49]">
                        {order.elapsedMinutes}m
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {order.status === 'PLACED' && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => handleUpdateStatus(order.id, 'ACCEPTED')}
                              >
                                Accept
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setCancelModalAction('REJECT');
                                }}
                              >
                                Reject
                              </Button>
                            </>
                          )}

                          {order.status === 'ACCEPTED' && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedOrder(order);
                                setIsEtaModalOpen(true);
                              }}
                            >
                              Send to Kitchen
                            </Button>
                          )}

                          {order.status === 'PREPARING' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleUpdateStatus(order.id, 'READY')}
                            >
                              Mark Ready
                            </Button>
                          )}

                          {order.status === 'READY' && (
                            <Button
                              size="sm"
                              onClick={() => handleUpdateStatus(order.id, 'SERVED')}
                            >
                              Mark Served
                            </Button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            title="View Details"
                            aria-label={`View details for order ${order.orderNumber}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] hover:bg-[#EFECE6] hover:text-[#161513] transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      {selectedOrder && !isEtaModalOpen && !cancelModalAction && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={(status, notes) => handleUpdateStatus(selectedOrder.id, status, notes)}
          onOpenEtaModal={() => setIsEtaModalOpen(true)}
          onOpenCancelModal={(action) => setCancelModalAction(action)}
        />
      )}

      {selectedOrder && isEtaModalOpen && (
        <SetEtaModal
          order={selectedOrder}
          onClose={() => {
            setIsEtaModalOpen(false);
            setSelectedOrder(null);
          }}
          onConfirm={handleSetEta}
        />
      )}

      {selectedOrder && cancelModalAction && (
        <CancelOrderModal
          order={selectedOrder}
          actionType={cancelModalAction}
          onClose={() => {
            setCancelModalAction(null);
            setSelectedOrder(null);
          }}
          onConfirm={handleCancelOrReject}
        />
      )}
    </div>
  );
}
