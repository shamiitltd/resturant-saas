'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type { PlatformDashboardDto } from '@restaurant-saas/contracts';

function formatCurrency(minor: number): string {
  return `₹${(minor / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const TENANT_STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PLAN_SEGMENT_COLOR: Record<string, string> = {
  PRO: 'bg-[#1D4ED8]',
  STARTER: 'bg-sky-400',
  ENTERPRISE: 'bg-slate-800',
  FREE: 'bg-slate-300',
};

export default function SuperAdminDashboardPage() {
  const [data, setData] = useState<PlatformDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth<PlatformDashboardDto>('/v1/platform/dashboard');
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load platform dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
          Loading platform metrics
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-rose-600" strokeWidth={1.5} />
        <p className="mt-2 text-sm font-medium text-rose-900">
          {error || 'Unable to load dashboard'}
        </p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis, planDistribution, systemHealth, recentTenants, recentAuditLogs } = data;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Platform Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Tenant accounts, subscription distribution, and system health
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </button>
          <Link
            href="/admin/tenants"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Manage restaurants
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* Compact KPI Row — Numbers Only */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-normal text-slate-500">Total restaurants</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-slate-900">
            {kpis.totalTenants}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.activeTenants} active, {kpis.suspendedTenants} suspended
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-normal text-slate-500">Outlets &amp; users</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-slate-900">
            {kpis.totalOutlets}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.totalUsers} registered profiles
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-normal text-slate-500">Active subscriptions</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-slate-900">
            {kpis.activeSubscriptions}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.trialSubscriptions} on trial
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-normal text-slate-500">Monthly recurring revenue</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-[#1D4ED8]">
            {formatCurrency(kpis.mrrMinor)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Active paid plans
          </p>
        </div>
      </div>

      {/* Middle Row: Plan Distribution (8 cols) + Platform Health (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Subscriptions by plan
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Share of active and trial restaurant subscriptions
              </p>
            </div>
            <Link
              href="/admin/subscriptions"
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Configure plans
            </Link>
          </div>

          {/* Stacked Bar */}
          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-md bg-slate-100">
            {planDistribution.map((item) => (
              <div
                key={item.planCode}
                style={{ width: `${item.percent}%` }}
                className={`${PLAN_SEGMENT_COLOR[item.planCode] || 'bg-slate-400'} transition-[width]`}
                title={`${item.planName}: ${item.count}`}
              />
            ))}
          </div>

          {/* Ranked Breakdown List */}
          <div className="mt-5 divide-y divide-slate-100">
            {planDistribution.map((item) => (
              <div
                key={item.planCode}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-xs ${
                      PLAN_SEGMENT_COLOR[item.planCode] || 'bg-slate-400'
                    }`}
                  />
                  <span className="font-medium text-slate-800">{item.planName}</span>
                </div>
                <div className="flex items-center gap-6 font-mono tabular-nums">
                  <span className="text-slate-500">{item.percent}%</span>
                  <span className="w-12 text-right font-medium text-slate-900">
                    {item.count}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900">Platform health</h2>
          <p className="mt-0.5 text-xs text-slate-500">Live service diagnostics</p>

          <div className="mt-4 divide-y divide-slate-100">
            {systemHealth.map((svc) => (
              <div
                key={svc.service}
                className="flex items-center justify-between py-3 text-xs"
              >
                <div>
                  <p className="font-medium text-slate-800">{svc.service}</p>
                  {svc.latencyMs !== undefined && (
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {svc.latencyMs} ms
                    </p>
                  )}
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                    svc.status === 'OPERATIONAL'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                  {svc.status === 'OPERATIONAL' ? 'Operational' : 'Degraded'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Row: Recent Restaurants + Recent Audit Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent restaurants</h2>
            <Link
              href="/admin/tenants"
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View all
            </Link>
          </div>

          {recentTenants.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No restaurant tenants onboarded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="pb-2.5 font-medium">Restaurant</th>
                    <th className="pb-2.5 font-medium">Outlets</th>
                    <th className="pb-2.5 font-medium">Plan</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 text-right font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTenants.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{t.name}</p>
                        <p className="font-mono text-[11px] text-slate-400">{t.slug}</p>
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-700">
                        {t.locationCount}
                      </td>
                      <td className="py-3 text-slate-700">
                        {t.subscription?.planName || 'Unassigned'}
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            TENANT_STATUS_STYLE[t.status] || TENANT_STATUS_STYLE.ACTIVE
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-500">
                        {formatDate(t.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent audit activity</h2>
            <Link
              href="/admin/audit"
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View all
            </Link>
          </div>

          {recentAuditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No platform audit events recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentAuditLogs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="font-medium text-slate-800">{log.action}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {log.tenantName || log.resourceType}
                      {log.actorEmail ? ` • ${log.actorEmail}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                    {formatDate(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
