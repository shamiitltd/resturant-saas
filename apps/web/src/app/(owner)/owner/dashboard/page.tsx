'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { fetchWithAuth } from '@/lib/api';
import {
  StatTile,
  Surface,
  Badge,
  SegmentedTabs,
  LoadingState,
  ErrorState,
} from '@/components/ui';
import {
  Plus,
  ChevronRight,
  UtensilsCrossed,
  ShoppingBag,
  ArrowUpRight,
} from 'lucide-react';
import type { AuthMeResponseDto } from '@restaurant-saas/contracts';

interface OwnerAnalyticsDto {
  totalSalesMinor: number;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  totalGuests: number;
  avgOrderValueMinor: number;
  totalOutlets: number;
  totalStaff: number;
  totalMenuItems: number;
  totalCategories: number;
  salesTrend: {
    date: string;
    label: string;
    salesMinor: number;
    ordersCount: number;
  }[];
  channelBreakdown: {
    channel: string;
    name: string;
    ordersCount: number;
    salesMinor: number;
    percentage: number;
    color: string;
  }[];
  outletPerformance: {
    id: string;
    name: string;
    code: string;
    salesMinor: number;
    ordersCount: number;
    avgOrderValueMinor: number;
    status: string;
  }[];
  topSellingItems: {
    name: string;
    category: string;
    ordersCount: number;
    revenueMinor: number;
  }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    tableCode: string | null;
    status: string;
    totalMinor: number;
    channel: string;
    createdAt: string;
  }[];
}

function getOrderBadgeTone(status: string): 'success' | 'warning' | 'danger' | 'brand' | 'neutral' {
  switch (status) {
    case 'COMPLETED':
    case 'SERVED':
      return 'success';
    case 'PREPARING':
    case 'READY':
      return 'brand';
    case 'PLACED':
    case 'ACCEPTED':
      return 'warning';
    case 'CANCELLED':
    case 'REJECTED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export default function OwnerDashboardPage() {
  const [ownerName, setOwnerName] = useState('Owner');
  const [greeting, setGreeting] = useState('Good day');
  const [salesMetricMode, setSalesMetricMode] = useState<'sales' | 'orders'>('sales');
  const [analytics, setAnalytics] = useState<OwnerAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const [profileRes, analyticsRes] = await Promise.allSettled([
        fetchWithAuth<AuthMeResponseDto>('/v1/auth/me'),
        fetchWithAuth<OwnerAnalyticsDto>('/v1/owner/analytics/overview'),
      ]);

      if (profileRes.status === 'fulfilled' && profileRes.value?.user) {
        const fullName = profileRes.value.user.fullName || 'Owner';
        setOwnerName(fullName.split(' ')[0]);
      }

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value) {
        setAnalytics(analyticsRes.value);
      } else if (analyticsRes.status === 'rejected') {
        setError(analyticsRes.reason?.message || 'Failed to load restaurant overview.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurant overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 17) setGreeting('Good afternoon');
    else setGreeting('Good evening');

    loadDashboard();
  }, []);

  const trendPoints = useMemo(() => {
    const data = analytics?.salesTrend || [];
    if (data.length === 0) {
      return { polyline: '0,130 400,130', peakLabel: '₹0', coords: [] as Array<{ x: number; y: number; val: number }> };
    }

    const values = data.map((d) =>
      salesMetricMode === 'sales' ? Math.round(d.salesMinor / 100) : d.ordersCount
    );
    const maxVal = Math.max(...values, salesMetricMode === 'sales' ? 1000 : 5);
    const stepX = 400 / Math.max(data.length - 1, 1);

    const coords = values.map((val, idx) => ({
      x: Math.round(idx * stepX),
      y: Math.round(136 - (val / maxVal) * 100),
      val,
    }));

    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const peakValue = Math.max(...values, 0);
    const peakLabel =
      salesMetricMode === 'sales'
        ? `₹${peakValue.toLocaleString('en-IN')}`
        : `${peakValue} orders`;

    return { polyline, peakLabel, coords };
  }, [analytics, salesMetricMode]);

  const totalSalesINR = Math.round((analytics?.totalSalesMinor || 0) / 100);
  const avgOrderINR = Math.round((analytics?.avgOrderValueMinor || 0) / 100);

  if (loading && !analytics) {
    return <LoadingState label="Loading restaurant overview..." />;
  }

  if (error && !analytics) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#161513]">
            {greeting}, {ownerName}
          </h1>
          <p className="mt-1 text-xs text-[#7A756D] tabular-nums">
            {analytics?.totalOutlets ?? 0} outlets · {analytics?.totalStaff ?? 0} staff ·{' '}
            {analytics?.totalMenuItems ?? 0} menu items · {analytics?.totalCategories ?? 0} categories
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/kitchen"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-white px-3.5 text-xs font-medium text-[#161513] hover:bg-[#EFECE6] transition-colors"
          >
            <span>Open KDS</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#7A756D]" />
          </Link>
          <Link
            href="/owner/menu"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-3.5 text-xs font-medium text-white hover:bg-[#AC3D16] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Menu Item</span>
          </Link>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatTile
          label="Total Sales"
          value={`₹${totalSalesINR.toLocaleString('en-IN')}`}
          sublabel="Confirmed revenue"
        />
        <StatTile
          label="Total Orders"
          value={analytics?.totalOrders ?? 0}
          sublabel={`${analytics?.completedOrders ?? 0} completed`}
        />
        <StatTile
          label="Active Kitchen"
          value={analytics?.activeOrders ?? 0}
          sublabel="In preparation or service"
        />
        <StatTile
          label="Avg Order Value"
          value={`₹${avgOrderINR.toLocaleString('en-IN')}`}
          sublabel="Per non-cancelled order"
        />
        <StatTile
          label="Table Sessions"
          value={analytics?.totalGuests ?? 0}
          sublabel="Recorded dine-in sessions"
        />
      </div>

      {/* Middle Row: 7-Day Performance + Branch & Channel Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Surface className="lg:col-span-7 p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#161513]">7-Day Performance</h2>
              <p className="text-xs text-[#7A756D] tabular-nums">
                Peak day: <span className="font-medium text-[#161513]">{trendPoints.peakLabel}</span>
              </p>
            </div>
            <SegmentedTabs
              value={salesMetricMode}
              onChange={setSalesMetricMode}
              items={[
                { key: 'sales', label: 'Revenue' },
                { key: 'orders', label: 'Orders' },
              ]}
            />
          </div>

          <div className="relative h-48 w-full pt-2">
            <svg viewBox="0 0 400 150" className="h-full w-full overflow-visible">
              <line x1="0" y1="36" x2="400" y2="36" stroke="#E5E1D8" strokeDasharray="3 3" />
              <line x1="0" y1="86" x2="400" y2="86" stroke="#E5E1D8" strokeDasharray="3 3" />
              <line x1="0" y1="136" x2="400" y2="136" stroke="#E5E1D8" />
              <polyline
                points={trendPoints.polyline}
                fill="none"
                stroke="#C84B1F"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {trendPoints.coords.map((c, i) => (
                <circle
                  key={i}
                  cx={c.x}
                  cy={c.y}
                  r="3"
                  fill="#C84B1F"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
          </div>

          <div className="mt-2 flex justify-between border-t border-[#E5E1D8] pt-2.5 text-[11px] text-[#7A756D] tabular-nums">
            {(analytics?.salesTrend || []).map((day) => (
              <span key={day.date}>{day.label}</span>
            ))}
          </div>
        </Surface>

        <Surface className="lg:col-span-5 p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-semibold text-[#161513]">Branch Performance</h2>
              <Link
                href="/owner/menu"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#C84B1F] hover:underline"
              >
                Menu sync <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto scrollbar-sleek">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E1D8] text-[11px] font-medium uppercase tracking-[0.05em] text-[#7A756D]">
                    <th className="pb-2">Outlet</th>
                    <th className="pb-2 text-right">Sales</th>
                    <th className="pb-2 text-right">Orders</th>
                    <th className="pb-2 text-right">AOV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D8]">
                  {analytics?.outletPerformance && analytics.outletPerformance.length > 0 ? (
                    analytics.outletPerformance.map((outlet) => (
                      <tr key={outlet.id}>
                        <td className="py-2.5 font-medium text-[#161513]">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                outlet.status === 'ACTIVE' ? 'bg-[#166534]' : 'bg-[#CFC9BD]'
                              }`}
                            />
                            <span className="truncate max-w-[140px]">{outlet.name}</span>
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono-code text-[#161513]">
                          ₹{Math.round(outlet.salesMinor / 100).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-[#524F49]">
                          {outlet.ordersCount}
                        </td>
                        <td className="py-2.5 text-right font-mono-code text-[#161513]">
                          ₹{Math.round(outlet.avgOrderValueMinor / 100)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#7A756D]">
                        No active outlets found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border-t border-[#E5E1D8] pt-4 space-y-2.5">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A756D]">
              Channel Mix
            </h3>
            {analytics?.channelBreakdown && analytics.channelBreakdown.length > 0 ? (
              <div className="space-y-2">
                {analytics.channelBreakdown.map((ch, idx) => {
                  const barColor =
                    idx === 0 ||
                    ['#C84B1F', '#FD5001', '#EF5301', '#E05A04', '#EA580C'].includes(
                      (ch.color || '').toUpperCase()
                    )
                      ? 'var(--brand-accent, #C84B1F)'
                      : ch.color || 'var(--brand-accent, #C84B1F)';
                  return (
                    <div key={ch.channel} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#161513]">{ch.name}</span>
                        <span className="font-mono-code text-[#524F49]">
                          {ch.percentage}% ({ch.ordersCount})
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${ch.percentage}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#7A756D]">No channel activity recorded yet.</p>
            )}
          </div>
        </Surface>
      </div>

      {/* Bottom Row: Top Dishes & Recent Orders */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Surface className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-semibold text-[#161513]">Top Selling Dishes</h2>
            <Link
              href="/owner/sales"
              className="text-xs font-medium text-[#C84B1F] hover:underline"
            >
              Sales report
            </Link>
          </div>

          {analytics?.topSellingItems && analytics.topSellingItems.length > 0 ? (
            <div className="space-y-3 text-xs">
              {analytics.topSellingItems.map((item, idx) => {
                const maxOrders = Math.max(
                  ...analytics.topSellingItems.map((t) => t.ordersCount),
                  1
                );
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#161513] truncate">{item.name}</span>
                      <span className="font-mono-code text-[#524F49] shrink-0">
                        {item.ordersCount}x · ₹{Math.round(item.revenueMinor / 100).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                      <div
                        className="h-full rounded-full bg-[#C84B1F]"
                        style={{ width: `${(item.ordersCount / maxOrders) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#7A756D]">
              <UtensilsCrossed className="mx-auto mb-2 h-5 w-5 text-[#CFC9BD]" />
              <p className="font-medium text-[#524F49]">No dish sales recorded yet</p>
              <p className="mt-0.5">Orders placed from table QR menus will appear here.</p>
            </div>
          )}
        </Surface>

        <Surface className="lg:col-span-7 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-semibold text-[#161513]">Recent Orders</h2>
            <Link
              href="/owner/sales"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#C84B1F] hover:underline"
            >
              <span>View all</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {analytics?.recentOrders && analytics.recentOrders.length > 0 ? (
            <div className="overflow-x-auto scrollbar-sleek">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E1D8] text-[11px] font-medium uppercase tracking-[0.05em] text-[#7A756D]">
                    <th className="pb-2">Order</th>
                    <th className="pb-2">Source</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2">Time</th>
                    <th className="pb-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D8]">
                  {analytics.recentOrders.map((order) => {
                    const orderTime = new Date(order.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <tr key={order.id}>
                        <td className="py-2.5 font-mono-code font-medium text-[#161513]">
                          #{order.orderNumber}
                        </td>
                        <td className="py-2.5 text-[#524F49]">
                          {order.tableCode ? `Table ${order.tableCode}` : order.channel}
                        </td>
                        <td className="py-2.5">
                          <Badge tone={getOrderBadgeTone(order.status)}>{order.status}</Badge>
                        </td>
                        <td className="py-2.5 tabular-nums text-[#7A756D]">{orderTime}</td>
                        <td className="py-2.5 text-right font-mono-code font-medium text-[#161513]">
                          ₹{Math.round(order.totalMinor / 100).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#7A756D]">
              <ShoppingBag className="mx-auto mb-2 h-5 w-5 text-[#CFC9BD]" />
              <p className="font-medium text-[#524F49]">No orders placed yet</p>
              <p className="mt-0.5">Scan a table QR code to place an order.</p>
            </div>
          )}
        </Surface>
      </div>
    </div>
  );
}
