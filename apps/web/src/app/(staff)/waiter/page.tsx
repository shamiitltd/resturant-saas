'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  UtensilsCrossed,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import {
  Badge,
  Button,
  EmptyState,
  LoadingState,
  SegmentedTabs,
  Surface,
} from '@/components/ui';
import type { StaffOrderDto } from '@restaurant-saas/contracts';

export default function WaiterDashboardPage() {
  const [orders, setOrders] = useState<StaffOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ALL' | 'READY' | 'DELIVERED'>('ALL');

  const loadWaiterOrders = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    else setRefreshing(true);

    try {
      const data = await fetchWithAuth<StaffOrderDto[]>('/v1/staff/orders');
      const waiterOrders = data.filter(
        (o) => o.status === 'READY' || o.status === 'SERVED' || o.status === 'COMPLETED'
      );
      setOrders(waiterOrders);
      setLastRefreshed(new Date());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch waiter queue.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWaiterOrders(false);
    const interval = setInterval(() => {
      loadWaiterOrders(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [loadWaiterOrders]);

  const handlePickup = async (orderId: string) => {
    try {
      setActionInProgress(orderId);
      setActionError(null);
      await fetchWithAuth(`/v1/staff/orders/${orderId}/pickup`, {
        method: 'PATCH',
      });
      await loadWaiterOrders(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to claim order pickup');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleMarkServed = async (orderId: string) => {
    try {
      setActionInProgress(orderId);
      setActionError(null);
      await fetchWithAuth(`/v1/staff/orders/${orderId}/served`, {
        method: 'PATCH',
      });
      await loadWaiterOrders(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to mark order served');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleComplete = async (orderId: string) => {
    try {
      setActionInProgress(orderId);
      setActionError(null);
      await fetchWithAuth(`/v1/staff/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'COMPLETED' }),
      });
      await loadWaiterOrders(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to complete order');
    } finally {
      setActionInProgress(null);
    }
  };

  const readyOrders = orders.filter((o) => o.status === 'READY');
  const deliveredOrders = orders.filter((o) => o.status === 'SERVED' || o.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E1D8] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#161513]">
            Waiter &amp; Floor Service
          </h1>
          <p className="mt-0.5 text-xs text-[#7A756D] tabular-nums">
            Pickup &amp; table delivery · Synced {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Badge tone="success">{readyOrders.length} ready to serve</Badge>
          <Button
            variant="secondary"
            size="md"
            onClick={() => loadWaiterOrders(false)}
            disabled={loading || refreshing}
            icon={<RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <SegmentedTabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'ALL', label: 'All Orders', count: orders.length },
          { key: 'READY', label: 'Ready to Deliver', count: readyOrders.length },
          { key: 'DELIVERED', label: 'Delivered', count: deliveredOrders.length },
        ]}
      />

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
              if (error) loadWaiterOrders(false);
            }}
          >
            {error ? 'Retry' : 'Dismiss'}
          </Button>
        </div>
      )}

      {/* Ready for Delivery */}
      {(activeTab === 'ALL' || activeTab === 'READY') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#161513]">
              Ready for Delivery ({readyOrders.length})
            </h2>
            <span className="text-xs text-[#7A756D]">Plated on the kitchen pass</span>
          </div>

          {loading ? (
            <LoadingState label="Loading ready plates..." />
          ) : readyOrders.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed className="h-5 w-5" />}
              title="No orders waiting for delivery"
              description="Orders marked ready by the kitchen appear here for table service."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {readyOrders.map((order) => {
                const isCounter = order.serviceMode === 'COUNTER_SERVICE';
                return (
                  <Surface key={order.id} className="flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between border-b border-[#E5E1D8] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-[#171614] px-2 py-0.5 font-mono-code text-xs font-medium text-white">
                              {order.tableCode}
                            </span>
                            <span className="font-mono-code text-sm font-semibold text-[#161513]">
                              #{order.orderNumber}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#7A756D]">
                            {order.tableLabel} · {isCounter ? 'Counter Pickup' : 'Table Service'}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <Badge tone="success">READY</Badge>
                          <span className="font-mono-code text-[11px] text-[#7A756D]">
                            {order.elapsedMinutes}m ago
                          </span>
                        </div>
                      </div>

                      <div className="py-3 space-y-1.5 text-xs">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between gap-2">
                            <span className="font-medium text-[#161513]">
                              <span className="font-mono-code text-[#C84B1F] mr-1.5">
                                {item.quantity}×
                              </span>
                              {item.itemName}
                            </span>
                            {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                              <span className="text-[11px] text-[#7A756D] truncate">
                                ({item.selectedModifiers.map((m) => m.name).join(', ')})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {order.specialInstructions && (
                        <div className="mb-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-xs text-[#92400E]">
                          Note: &ldquo;{order.specialInstructions}&rdquo;
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 border-t border-[#E5E1D8] pt-3">
                      {!isCounter ? (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="flex-1"
                            disabled={actionInProgress === order.id}
                            onClick={() => handlePickup(order.id)}
                          >
                            Pick Up Tray
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 bg-[#166534] hover:bg-[#14532D]"
                            disabled={actionInProgress === order.id}
                            onClick={() => handleMarkServed(order.id)}
                          >
                            Mark Served
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          className="w-full"
                          disabled={actionInProgress === order.id}
                          onClick={() => handleComplete(order.id)}
                        >
                          Mark Collected
                        </Button>
                      )}
                    </div>
                  </Surface>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Delivered & Shift History */}
      {(activeTab === 'ALL' || activeTab === 'DELIVERED') && deliveredOrders.length > 0 && (
        <section className="space-y-3 border-t border-[#E5E1D8] pt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#161513]">
              Delivered Dishes ({deliveredOrders.length})
            </h2>
            <span className="text-xs text-[#7A756D]">Shift deliveries &amp; settled orders</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {deliveredOrders.map((order) => (
              <Surface key={order.id} className="flex items-center justify-between p-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs font-semibold text-[#161513]">
                      #{order.orderNumber}
                    </span>
                    <Badge tone="neutral">{order.tableCode}</Badge>
                  </div>
                  <span className="mt-1 block text-[11px] text-[#7A756D] tabular-nums">
                    {order.items.reduce((acc, i) => acc + i.quantity, 0)} items served
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {order.status === 'COMPLETED' ? (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Settled
                    </Badge>
                  ) : (
                    <>
                      <Badge tone="info">Delivered</Badge>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={actionInProgress === order.id}
                        onClick={() => handleComplete(order.id)}
                      >
                        Clear Table
                      </Button>
                    </>
                  )}
                </div>
              </Surface>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
