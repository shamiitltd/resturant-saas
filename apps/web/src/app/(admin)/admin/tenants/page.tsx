'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  PauseCircle,
  PlayCircle,
  Archive,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import { CustomSelect } from '@/components/CustomSelect';
import type {
  PlatformTenantDto,
  SubscriptionPlanDto,
  TenantLifecycleStatus,
  BillingCycle,
} from '@restaurant-saas/contracts';

const STATUS_BADGE: Record<TenantLifecycleStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function UsageMeter({
  label,
  current,
  max,
}: {
  label: string;
  current: number;
  max: number | null;
}) {
  const pct = max && max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="font-mono tabular-nums text-slate-900">
          {current} / {max !== null ? max : 'Unlimited'}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          style={{ width: `${max !== null ? Math.max(pct, current > 0 ? 4 : 0) : 12}%` }}
          className={`h-full rounded-full ${
            pct >= 90 ? 'bg-rose-600' : 'bg-[#1D4ED8]'
          }`}
        />
      </div>
    </div>
  );
}

export default function SuperAdminTenantsPage() {
  const [tenants, setTenants] = useState<PlatformTenantDto[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TenantLifecycleStatus | 'ALL'>('ALL');
  const [planFilter, setPlanFilter] = useState<string>('ALL');

  // Inspector
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assignPlanId, setAssignPlanId] = useState('');
  const [assignCycle, setAssignCycle] = useState<BillingCycle>('MONTHLY');
  const [assignStatus, setAssignStatus] = useState<'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'CANCELLED'>('ACTIVE');
  const [confirmAction, setConfirmAction] = useState<TenantLifecycleStatus | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [mutating, setMutating] = useState(false);

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [createLocName, setCreateLocName] = useState('');
  const [createLocCode, setCreateLocCode] = useState('MAIN');
  const [createOwnerEmail, setCreateOwnerEmail] = useState('');
  const [createPlanCode, setCreatePlanCode] = useState('STARTER');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tList, pList] = await Promise.all([
        fetchWithAuth<PlatformTenantDto[]>('/v1/platform/tenants'),
        fetchWithAuth<SubscriptionPlanDto[]>('/v1/platform/plans'),
      ]);
      setTenants(tList);
      setPlans(pList);
      setSelectedId((prev) => {
        if (prev && tList.some((t) => t.id === prev)) return prev;
        return tList[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurants.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === selectedId) ?? null,
    [tenants, selectedId]
  );

  useEffect(() => {
    if (!selectedTenant) return;
    setAssignPlanId(selectedTenant.subscription?.planId || plans[0]?.id || '');
    setAssignCycle(selectedTenant.subscription?.billingCycle || 'MONTHLY');
    const subSt = selectedTenant.subscription?.status;
    setAssignStatus(
      subSt === 'TRIAL' || subSt === 'PAST_DUE' || subSt === 'CANCELLED' ? subSt : 'ACTIVE'
    );
    setConfirmAction(null);
    setStatusReason('');
  }, [selectedTenant, plans]);

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (planFilter !== 'ALL' && t.subscription?.planCode !== planFilter) return false;
      if (q) {
        const match =
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          (t.ownerEmail && t.ownerEmail.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [tenants, searchQuery, statusFilter, planFilter]);

  const handleStatusChange = async (
    tenantId: string,
    status: TenantLifecycleStatus,
    reason?: string
  ) => {
    setMutating(true);
    setFeedback(null);
    try {
      await fetchWithAuth(`/v1/platform/tenants/${tenantId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: reason?.trim() || undefined }),
      });
      setConfirmAction(null);
      setStatusReason('');
      setFeedback({ type: 'success', message: `Tenant status updated to ${status}.` });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update status.',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleAssignPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant || !assignPlanId) return;
    setMutating(true);
    setFeedback(null);
    try {
      await fetchWithAuth(`/v1/platform/tenants/${selectedTenant.id}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({
          planId: assignPlanId,
          status: assignStatus,
          billingCycle: assignCycle,
        }),
      });
      setFeedback({ type: 'success', message: 'Subscription plan updated.' });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to assign plan.',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const created = await fetchWithAuth<PlatformTenantDto>('/v1/platform/tenants', {
        method: 'POST',
        body: JSON.stringify({
          name: createName.trim(),
          slug: createSlug.trim().toLowerCase(),
          initialLocationName: createLocName.trim(),
          initialLocationCode: createLocCode.trim().toUpperCase() || 'MAIN',
          ownerEmail: createOwnerEmail.trim() || undefined,
          planCode: createPlanCode,
        }),
      });
      setShowCreate(false);
      setCreateName('');
      setCreateSlug('');
      setSlugManuallyEdited(false);
      setCreateLocName('');
      setCreateOwnerEmail('');
      setFeedback({
        type: 'success',
        message: `Restaurant "${created.name}" onboarded.`,
      });
      await loadData();
      setSelectedId(created.id);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to onboard restaurant.',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Restaurants
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Onboard tenants, inspect usage limits, and manage account lifecycle
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Add restaurant
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.5} />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600" strokeWidth={1.5} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" strokeWidth={1.5} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search restaurant, slug, or owner"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <CustomSelect
              ariaLabel="Filter by plan"
              variant="blue"
              size="sm"
              value={planFilter}
              onChange={(val) => setPlanFilter(val)}
              options={[
                { value: 'ALL', label: 'All plans' },
                ...plans.map((p) => ({ value: p.id ? p.code : p.code, label: p.name })),
              ]}
            />
          </div>

          <div className="w-36">
            <CustomSelect
              ariaLabel="Filter by status"
              variant="blue"
              size="sm"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as TenantLifecycleStatus | 'ALL')}
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'SUSPENDED', label: 'Suspended' },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Main Split */}
      {loading && tenants.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-800">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Restaurant</th>
                    <th className="px-4 py-3 font-medium">Outlets</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTenants.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                        No restaurants match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredTenants.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedId(t.id)}
                        className={`cursor-pointer transition-colors ${
                          t.id === selectedId ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">{t.name}</p>
                          <p className="font-mono text-[11px] text-slate-400">{t.slug}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700">
                          {t.locationCount}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {t.subscription?.planName || 'None'}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              STATUS_BADGE[t.status]
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-500">
                          {formatDate(t.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Inspector */}
          <div className="lg:col-span-4">
            <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-5">
              {selectedTenant ? (
                <div className="space-y-5">
                  <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {selectedTenant.name}
                      </h2>
                      <p className="font-mono text-xs text-slate-500">
                        {selectedTenant.slug}
                      </p>
                      {selectedTenant.ownerEmail && (
                        <p className="mt-1 text-xs text-slate-500">
                          Owner: {selectedTenant.ownerName || selectedTenant.ownerEmail}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        STATUS_BADGE[selectedTenant.status]
                      }`}
                    >
                      {selectedTenant.status}
                    </span>
                  </div>

                  {/* Usage vs Limits */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900">Usage &amp; limits</h3>
                    <UsageMeter
                      label="Outlets"
                      current={selectedTenant.locationCount}
                      max={selectedTenant.subscription?.maxOutlets ?? null}
                    />
                    <UsageMeter
                      label="Active staff"
                      current={selectedTenant.staffCount}
                      max={selectedTenant.subscription?.maxStaffUsers ?? null}
                    />
                    <UsageMeter
                      label="Menu items"
                      current={selectedTenant.menuItemCount}
                      max={selectedTenant.subscription?.maxMenuItems ?? null}
                    />
                  </div>

                  {/* Plan Assignment */}
                  <form
                    onSubmit={handleAssignPlan}
                    className="space-y-3 border-t border-slate-100 pt-4"
                  >
                    <h3 className="text-xs font-semibold text-slate-900">
                      Subscription plan
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <CustomSelect
                        ariaLabel="Subscription plan"
                        variant="blue"
                        size="sm"
                        value={assignPlanId}
                        onChange={(val) => setAssignPlanId(val)}
                        options={plans.map((p) => ({ value: p.id, label: p.name }))}
                      />
                      <CustomSelect
                        ariaLabel="Billing cycle"
                        variant="blue"
                        size="sm"
                        value={assignCycle}
                        onChange={(val) => setAssignCycle(val as BillingCycle)}
                        options={[
                          { value: 'MONTHLY', label: 'Monthly' },
                          { value: 'YEARLY', label: 'Yearly' },
                        ]}
                      />
                      <CustomSelect
                        ariaLabel="Subscription status"
                        variant="blue"
                        size="sm"
                        value={assignStatus}
                        onChange={(val) =>
                          setAssignStatus(
                            val as 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'CANCELLED'
                          )
                        }
                        options={[
                          { value: 'ACTIVE', label: 'Active' },
                          { value: 'TRIAL', label: 'Trial' },
                          { value: 'PAST_DUE', label: 'Past due' },
                          { value: 'CANCELLED', label: 'Cancelled' },
                        ]}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={mutating}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-50"
                    >
                      Update subscription
                    </button>
                  </form>

                  {/* Lifecycle Actions */}
                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Account lifecycle
                    </h3>
                    {confirmAction ? (
                      <div className="space-y-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs">
                        <p className="font-medium text-rose-900">
                          Confirm {confirmAction.toLowerCase()} for {selectedTenant.name}?
                        </p>
                        <input
                          type="text"
                          value={statusReason}
                          onChange={(e) => setStatusReason(e.target.value)}
                          placeholder="Optional audit reason"
                          className="w-full rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-rose-400 focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmAction(null);
                              setStatusReason('');
                            }}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() =>
                              handleStatusChange(selectedTenant.id, confirmAction, statusReason)
                            }
                            className="rounded-md bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            Confirm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {selectedTenant.status !== 'ACTIVE' && (
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => handleStatusChange(selectedTenant.id, 'ACTIVE')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
                          >
                            <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Activate
                          </button>
                        )}
                        {selectedTenant.status === 'ACTIVE' && (
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => setConfirmAction('SUSPENDED')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 transition-colors disabled:opacity-50"
                          >
                            <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Suspend
                          </button>
                        )}
                        {selectedTenant.status !== 'ARCHIVED' && (
                          <button
                            type="button"
                            disabled={mutating}
                            onClick={() => setConfirmAction('ARCHIVED')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                          >
                            <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Archive
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-slate-500">
                  Select a restaurant to inspect details
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Onboard Restaurant Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboard-tenant-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 id="onboard-tenant-title" className="text-base font-semibold text-slate-900">
                Onboard restaurant
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close"
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Restaurant name *</label>
                <input
                  type="text"
                  required
                  value={createName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setCreateName(nextName);
                    if (!slugManuallyEdited) {
                      setCreateSlug(
                        nextName
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '')
                      );
                    }
                  }}
                  placeholder="Spice Garden"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700">Platform slug *</label>
                <input
                  type="text"
                  required
                  value={createSlug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setCreateSlug(e.target.value);
                  }}
                  placeholder="spice-garden"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Initial outlet *</label>
                  <input
                    type="text"
                    required
                    value={createLocName}
                    onChange={(e) => setCreateLocName(e.target.value)}
                    placeholder="Rohini Main"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Outlet code</label>
                  <input
                    type="text"
                    value={createLocCode}
                    onChange={(e) => setCreateLocCode(e.target.value)}
                    placeholder="MAIN"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono uppercase text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Owner email (optional)</label>
                  <input
                    type="email"
                    value={createOwnerEmail}
                    onChange={(e) => setCreateOwnerEmail(e.target.value)}
                    placeholder="owner@restaurant.in"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Initial plan</label>
                  <CustomSelect
                    ariaLabel="Initial plan"
                    variant="blue"
                    size="sm"
                    value={createPlanCode}
                    onChange={(val) => setCreatePlanCode(val)}
                    options={plans.map((p) => ({ value: p.code, label: p.name }))}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create restaurant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
