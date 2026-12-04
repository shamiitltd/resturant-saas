'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Minus,
  Edit2,
  Plus,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  SubscriptionPlanDto,
  PlanEntitlementsDto,
} from '@restaurant-saas/contracts';

function formatPrice(minor: number): string {
  return `₹${(minor / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

const ENTITLEMENT_LABELS: Array<{ key: keyof PlanEntitlementsDto; label: string }> = [
  { key: 'qrOrdering', label: 'Customer QR ordering' },
  { key: 'kds', label: 'Kitchen display system (KDS)' },
  { key: 'billing', label: 'Consolidated table billing' },
  { key: 'offers', label: 'Offers & promo codes' },
  { key: 'advancedAnalytics', label: 'Sales & revenue analytics' },
  { key: 'marketplace', label: 'Marketplace connectors' },
  { key: 'apiAccess', label: 'External API access' },
];

export default function SuperAdminSubscriptionsPage() {
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Edit / Create Plan Modal
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDto | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formMonthlyRupees, setFormMonthlyRupees] = useState('0');
  const [formYearlyRupees, setFormYearlyRupees] = useState('0');
  const [formMaxOutlets, setFormMaxOutlets] = useState('');
  const [formMaxStaff, setFormMaxStaff] = useState('');
  const [formMaxMenu, setFormMaxMenu] = useState('');
  const [formEntitlements, setFormEntitlements] = useState<PlanEntitlementsDto>({
    qrOrdering: true,
    kds: true,
    billing: true,
    offers: false,
    advancedAnalytics: false,
    marketplace: false,
    apiAccess: false,
  });
  const [saving, setSaving] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchWithAuth<SubscriptionPlanDto[]>('/v1/platform/plans');
      setPlans(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const openEditModal = (plan: SubscriptionPlanDto) => {
    setCreatingNew(false);
    setEditingPlan(plan);
    setFormCode(plan.code);
    setFormName(plan.name);
    setFormDesc(plan.description || '');
    setFormMonthlyRupees(String(plan.priceMonthlyMinor / 100));
    setFormYearlyRupees(String(plan.priceYearlyMinor / 100));
    setFormMaxOutlets(plan.maxOutlets !== null ? String(plan.maxOutlets) : '');
    setFormMaxStaff(plan.maxStaffUsers !== null ? String(plan.maxStaffUsers) : '');
    setFormMaxMenu(plan.maxMenuItems !== null ? String(plan.maxMenuItems) : '');
    setFormEntitlements({ ...plan.entitlements });
  };

  const openCreateModal = () => {
    setEditingPlan(null);
    setCreatingNew(true);
    setFormCode('');
    setFormName('');
    setFormDesc('');
    setFormMonthlyRupees('2999');
    setFormYearlyRupees('29990');
    setFormMaxOutlets('5');
    setFormMaxStaff('30');
    setFormMaxMenu('1000');
    setFormEntitlements({
      qrOrdering: true,
      kds: true,
      billing: true,
      offers: true,
      advancedAnalytics: true,
      marketplace: false,
      apiAccess: false,
    });
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        name: formName.trim(),
        description: formDesc.trim() || null,
        priceMonthlyMinor: Math.round(Number(formMonthlyRupees || 0) * 100),
        priceYearlyMinor: Math.round(Number(formYearlyRupees || 0) * 100),
        maxOutlets: formMaxOutlets.trim() !== '' ? Number(formMaxOutlets) : null,
        maxStaffUsers: formMaxStaff.trim() !== '' ? Number(formMaxStaff) : null,
        maxMenuItems: formMaxMenu.trim() !== '' ? Number(formMaxMenu) : null,
        entitlements: formEntitlements,
      };

      if (creatingNew) {
        await fetchWithAuth('/v1/platform/plans', {
          method: 'POST',
          body: JSON.stringify({ code: formCode.trim().toUpperCase(), ...payload }),
        });
        setFeedback({ type: 'success', message: `Plan "${formName}" created.` });
      } else if (editingPlan) {
        await fetchWithAuth(`/v1/platform/plans/${editingPlan.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', message: `Plan "${formName}" updated.` });
      }

      setEditingPlan(null);
      setCreatingNew(false);
      await loadPlans();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save plan.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Plans &amp; Entitlements
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Configure SaaS tiers, usage quotas, and module entitlements
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                billingCycle === 'MONTHLY'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('YEARLY')}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                billingCycle === 'YEARLY'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yearly
            </button>
          </div>

          <button
            type="button"
            onClick={loadPlans}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Create plan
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
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && plans.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-800">
          {error}
        </div>
      ) : (
        <>
          {/* Plans Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {plans.map((plan) => {
              const priceMinor =
                billingCycle === 'YEARLY' ? plan.priceYearlyMinor : plan.priceMonthlyMinor;
              const isPro = plan.code === 'PRO';
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border bg-white p-5 ${
                    isPro ? 'border-[#1D4ED8]' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">
                        {plan.name}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {plan.subscriberCount} active
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 min-h-[32px]">
                      {plan.description}
                    </p>

                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                        {formatPrice(priceMinor)}
                      </span>
                      <span className="text-xs text-slate-500">
                        / {billingCycle === 'YEARLY' ? 'year' : 'month'}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>Outlets</span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {plan.maxOutlets ?? 'Unlimited'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Staff users</span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {plan.maxStaffUsers ?? 'Unlimited'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Menu items</span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {plan.maxMenuItems ?? 'Unlimited'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(plan)}
                    className={`mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                      isPro
                        ? 'bg-[#1D4ED8] text-white hover:bg-blue-700'
                        : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Edit2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Edit plan
                  </button>
                </div>
              );
            })}
          </div>

          {/* Entitlements Comparison Matrix */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Feature entitlement matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Module / Capability</th>
                    {plans.map((p) => (
                      <th key={p.id} className="px-4 py-3 text-center font-medium">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ENTITLEMENT_LABELS.map((item) => (
                    <tr key={item.key} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {item.label}
                      </td>
                      {plans.map((p) => (
                        <td key={p.id} className="px-4 py-3 text-center">
                          {p.entitlements[item.key] ? (
                            <Check className="mx-auto h-4 w-4 text-emerald-600" strokeWidth={2} />
                          ) : (
                            <Minus className="mx-auto h-4 w-4 text-slate-300" strokeWidth={1.5} />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Edit / Create Plan Modal */}
      {(editingPlan || creatingNew) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {creatingNew ? 'Create subscription plan' : `Edit ${editingPlan?.name}`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingPlan(null);
                  setCreatingNew(false);
                }}
                aria-label="Close"
              >
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                {creatingNew && (
                  <div>
                    <label className="block font-medium text-slate-700">Plan code *</label>
                    <input
                      type="text"
                      required
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      placeholder="GROWTH"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono uppercase focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                )}
                <div className={creatingNew ? '' : 'col-span-2'}>
                  <label className="block font-medium text-slate-700">Plan name *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Monthly price (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formMonthlyRupees}
                    onChange={(e) => setFormMonthlyRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Yearly price (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formYearlyRupees}
                    onChange={(e) => setFormYearlyRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Max outlets</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    value={formMaxOutlets}
                    onChange={(e) => setFormMaxOutlets(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Max staff</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    value={formMaxStaff}
                    onChange={(e) => setFormMaxStaff(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Max menu</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    value={formMaxMenu}
                    onChange={(e) => setFormMaxMenu(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700">Description</label>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="font-medium text-slate-800">Entitlements</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ENTITLEMENT_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <span className="text-slate-700">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={formEntitlements[item.key]}
                        onChange={(e) =>
                          setFormEntitlements((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-[#1D4ED8]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan(null);
                    setCreatingNew(false);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
