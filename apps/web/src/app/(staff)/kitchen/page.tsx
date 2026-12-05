'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ChefHat,
  CheckCircle2,
  Flame,
  RefreshCw,
  BellRing,
  AlertTriangle,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import { Badge, Button, Surface } from '@/components/ui';
import type { StaffOrderDto, OrderLifecycleStatus } from '@restaurant-saas/contracts';
import SetEtaModal from '../components/SetEtaModal';
import CancelOrderModal from '../components/CancelOrderModal';

export default function KitchenDisplayPage() {
  const [orders, setOrders] = useState<StaffOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [newOrderAlert, setNewOrderAlert] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<StaffOrderDto | null>(null);
  const [isEtaModalOpen, setIsEtaModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const loadKdsOrders = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    else setRefreshing(true);

    try {
      const data = await fetchWithAuth<StaffOrderDto[]>('/v1/staff/orders');
      const kdsOrders = data.filter(
        (o) => o.status === 'PLACED' || o.status === 'ACCEPTED' || o.status === 'PREPARING' || o.status === 'READY'
      );

      setOrders((prev) => {
        const prevIds = new Set(prev.map((o) => o.id));
        const hasNew = kdsOrders.some((o) => o.status === 'PLACED' && !prevIds.has(o.id));
        if (hasNew && prev.length > 0) {
          setNewOrderAlert(true);
        }
        return kdsOrders;
      });

      setLastUpdated(new Date());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load kitchen queue.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadKdsOrders(false);
    const interval = setInterval(() => {
      loadKdsOrders(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [loadKdsOrders]);

  const handleStatusTransition = async (orderId: string, status: OrderLifecycleStatus) => {
    try {
      await fetchWithAuth(`/v1/staff/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setActionError(null);
      await loadKdsOrders(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to transition order status');
    }
  };

  const handleSetEta = async (etaMinutes: number, notes?: string) => {
    if (!selectedOrder) return;
    await fetchWithAuth(`/v1/staff/orders/${selectedOrder.id}/eta`, {
      method: 'PATCH',
      body: JSON.stringify({ chefEtaMinutes: etaMinutes, notes }),
    });
    if (selectedOrder.status === 'PLACED' || selectedOrder.status === 'ACCEPTED') {
      await fetchWithAuth(`/v1/staff/orders/${selectedOrder.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PREPARING' }),
      });
    }
    await loadKdsOrders(true);
    setSelectedOrder(null);
  };

  const handleCancel = async (reason: string) => {
    if (!selectedOrder) return;
    await fetchWithAuth(`/v1/staff/orders/${selectedOrder.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: selectedOrder.status === 'PLACED' ? 'REJECTED' : 'CANCELLED',
        rejectionReason: reason,
      }),
    });
    await loadKdsOrders(true);
    setSelectedOrder(null);
  };

  const placedLane = orders.filter((o) => o.status === 'PLACED');
  const prepLane = orders.filter((o) => o.status === 'ACCEPTED' || o.status === 'PREPARING');
  const readyLane = orders.filter((o) => o.status === 'READY');

  const getTimerTone = (minutes: number): 'success' | 'warning' | 'danger' => {
    if (minutes < 10) return 'success';
    if (minutes < 20) return 'warning';
    return 'danger';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E1D8] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#161513]">
            Kitchen Display (KDS)
          </h1>
          <p className="mt-0.5 text-xs text-[#7A756D] tabular-nums">
            Live ticket lanes · Synced {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {newOrderAlert && (
            <div className="flex items-center gap-2 rounded-lg border border-[#F3D2C3] bg-[#FBF0EB] px-3 py-1.5 text-xs font-medium text-[#C84B1F]">
              <BellRing className="h-3.5 w-3.5" />
              <span>New incoming ticket</span>
              <button
                type="button"
                onClick={() => setNewOrderAlert(false)}
                className="rounded border border-[#F3D2C3] bg-white px-2 py-0.5 text-[11px] font-medium text-[#161513]"
              >
                Acknowledge
              </button>
            </div>
          )}

          <Badge tone="neutral">{orders.length} active tickets</Badge>
          <Button
            variant="secondary"
            size="md"
            onClick={() => loadKdsOrders(false)}
            disabled={loading || refreshing}
            icon={<RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {(error || actionError) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError || error}</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setActionError(null);
              if (error) loadKdsOrders(false);
            }}
          >
            {error ? 'Retry' : 'Dismiss'}
          </Button>
        </div>
      )}

      {/* 3-Column KDS Lanes */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 items-start">
        {/* Lane 1: New Tickets */}
        <Surface className="flex flex-col min-h-[540px] bg-[#EFECE6]/50">
          <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-white px-4 py-3 rounded-t-xl">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#C84B1F]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#161513]">
                New Tickets
              </h2>
            </div>
            <Badge tone="brand">{placedLane.length}</Badge>
          </div>

          <div className="flex-1 space-y-3 p-3 overflow-y-auto scrollbar-sleek">
            {placedLane.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-[#7A756D]">
                <ChefHat className="mb-2 h-6 w-6 text-[#CFC9BD]" />
                <p>No incoming tickets</p>
              </div>
            ) : (
              placedLane.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[#E5E1D8] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between border-b border-[#E5E1D8] pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-sm font-semibold text-[#161513]">
                          {order.tableCode}
                        </span>
                        <span className="font-mono-code text-xs text-[#7A756D]">
                          #{order.orderNumber}
                        </span>
                        {order.sourceChannel && order.sourceChannel !== 'QR_DINE_IN' && (
                          <Badge tone="warning">{order.fulfilmentType || 'DELIVERY'}</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7A756D]">{order.tableLabel}</p>
                    </div>
                    <Badge tone={getTimerTone(order.elapsedMinutes)}>
                      {order.elapsedMinutes}m
                    </Badge>
                  </div>

                  <div className="space-y-2 text-xs">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono-code font-semibold text-[#C84B1F]">
                            {item.quantity}×
                          </span>
                          <span className="font-medium text-[#161513]">{item.itemName}</span>
                        </div>
                        {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                          <p className="ml-6 text-[11px] text-[#7A756D]">
                            {item.selectedModifiers.map((m) => `+${m.name}`).join(', ')}
                          </p>
                        )}
                        {item.notes && (
                          <p className="ml-6 text-[11px] text-[#92400E]">Note: {item.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {order.specialInstructions && (
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[11px] text-[#92400E]">
                      Kitchen note: &ldquo;{order.specialInstructions}&rdquo;
                    </div>
                  )}

                  <div className="flex gap-2 border-t border-[#E5E1D8] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedOrder(order);
                        setIsCancelModalOpen(true);
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      icon={<Flame className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setSelectedOrder(order);
                        setIsEtaModalOpen(true);
                      }}
                    >
                      Accept &amp; Prep
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Surface>

        {/* Lane 2: In Preparation */}
        <Surface className="flex flex-col min-h-[540px] bg-[#EFECE6]/50">
          <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-white px-4 py-3 rounded-t-xl">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#1E40AF]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#161513]">
                In Preparation
              </h2>
            </div>
            <Badge tone="info">{prepLane.length}</Badge>
          </div>

          <div className="flex-1 space-y-3 p-3 overflow-y-auto scrollbar-sleek">
            {prepLane.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-[#7A756D]">
                <Flame className="mb-2 h-6 w-6 text-[#CFC9BD]" />
                <p>No dishes currently cooking</p>
              </div>
            ) : (
              prepLane.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[#E5E1D8] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between border-b border-[#E5E1D8] pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-sm font-semibold text-[#161513]">
                          {order.tableCode}
                        </span>
                        <span className="font-mono-code text-xs text-[#7A756D]">
                          #{order.orderNumber}
                        </span>
                        {order.sourceChannel && order.sourceChannel !== 'QR_DINE_IN' && (
                          <Badge tone="warning">{order.fulfilmentType || 'DELIVERY'}</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7A756D]">{order.tableLabel}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={getTimerTone(order.elapsedMinutes)}>
                        {order.elapsedMinutes}m
                      </Badge>
                      {order.chefEtaMinutes && (
                        <span className="text-[11px] text-[#7A756D] tabular-nums">
                          Target ~{order.chefEtaMinutes}m
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono-code font-semibold text-[#1E40AF]">
                            {item.quantity}×
                          </span>
                          <span className="font-medium text-[#161513]">{item.itemName}</span>
                        </div>
                        {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                          <p className="ml-6 text-[11px] text-[#7A756D]">
                            {item.selectedModifiers.map((m) => `+${m.name}`).join(', ')}
                          </p>
                        )}
                        {item.notes && (
                          <p className="ml-6 text-[11px] text-[#92400E]">Note: {item.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {order.specialInstructions && (
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[11px] text-[#92400E]">
                      Kitchen note: &ldquo;{order.specialInstructions}&rdquo;
                    </div>
                  )}

                  <div className="flex gap-2 border-t border-[#E5E1D8] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedOrder(order);
                        setIsEtaModalOpen(true);
                      }}
                    >
                      Update ETA
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 bg-[#166534] hover:bg-[#14532D]"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => handleStatusTransition(order.id, 'READY')}
                    >
                      Mark Ready
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Surface>

        {/* Lane 3: Ready for Pickup */}
        <Surface className="flex flex-col min-h-[540px] bg-[#EFECE6]/50">
          <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-white px-4 py-3 rounded-t-xl">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#166534]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#161513]">
                Ready for Pickup
              </h2>
            </div>
            <Badge tone="success">{readyLane.length}</Badge>
          </div>

          <div className="flex-1 space-y-3 p-3 overflow-y-auto scrollbar-sleek">
            {readyLane.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-[#7A756D]">
                <CheckCircle2 className="mb-2 h-6 w-6 text-[#CFC9BD]" />
                <p>No tickets waiting for pickup</p>
              </div>
            ) : (
              readyLane.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-[#BBF7D0] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between border-b border-[#E5E1D8] pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-sm font-semibold text-[#161513]">
                          {order.tableCode}
                        </span>
                        <span className="font-mono-code text-xs text-[#7A756D]">
                          #{order.orderNumber}
                        </span>
                        {order.sourceChannel && order.sourceChannel !== 'QR_DINE_IN' && (
                          <Badge tone="warning">{order.fulfilmentType || 'DELIVERY'}</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7A756D]">
                        {order.sourceChannel && order.sourceChannel !== 'QR_DINE_IN'
                          ? `${order.tableLabel} · Rider pickup`
                          : order.serviceMode === 'COUNTER_SERVICE'
                          ? 'Counter Pickup'
                          : 'Table Service'}
                      </p>
                    </div>
                    <Badge tone="success">PLATED</Badge>
                  </div>

                  <div className="space-y-1 text-xs text-[#161513]">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="font-medium">
                        <span className="font-mono-code text-[#166534] mr-1.5">{item.quantity}×</span>
                        {item.itemName}
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#E5E1D8] pt-2.5 text-center text-[11px] font-medium text-[#166534]">
                    Waiting for runner / table delivery
                  </div>
                </div>
              ))
            )}
          </div>
        </Surface>
      </div>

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

      {selectedOrder && isCancelModalOpen && (
        <CancelOrderModal
          order={selectedOrder}
          actionType="REJECT"
          onClose={() => {
            setIsCancelModalOpen(false);
            setSelectedOrder(null);
          }}
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}
