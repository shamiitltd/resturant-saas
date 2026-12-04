'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Tag,
  Plus,
  Search,
  RefreshCw,
  Percent,
  Ticket,
  TrendingUp,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Clock,
  Ban,
  Trash2,
  Save,
  X,
  Building2,
  Loader2,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import { CustomSelect } from '@/components/CustomSelect';
import { StatTile } from '@/components/ui';
import type {
  AuthMeResponseDto,
  OwnerOfferDto,
  OwnerOffersListResponseDto,
  OfferType,
  OfferLifecycleStatus,
} from '@restaurant-saas/contracts';

const LIFECYCLE_BADGE: Record<
  OfferLifecycleStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: 'Active',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  SCHEDULED: {
    label: 'Scheduled',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'bg-slate-100 text-slate-600 border-slate-300',
  },
  INACTIVE: {
    label: 'Paused',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

function formatCurrency(minor: number): string {
  return `₹${(minor / 100).toLocaleString('en-IN', {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export default function OwnerOffersPage() {
  const [locations, setLocations] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('ALL');

  const [data, setData] = useState<OwnerOffersListResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PERCENTAGE' | 'FLAT' | 'COUPON'>('ALL');
  const [statusFilter, setStatusFilter] = useState<OfferLifecycleStatus | 'ALL'>('ALL');

  // Selected Offer Inspector
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editType, setEditType] = useState<OfferType>('PERCENTAGE');
  const [editDiscountInput, setEditDiscountInput] = useState('10');
  const [editMaxDiscountRupees, setEditMaxDiscountRupees] = useState('');
  const [editMinOrderRupees, setEditMinOrderRupees] = useState('0');
  const [editUsageLimit, setEditUsageLimit] = useState('');
  const [editLocationId, setEditLocationId] = useState<string>('');
  const [editStartsAt, setEditStartsAt] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createCode, setCreateCode] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createType, setCreateType] = useState<OfferType>('PERCENTAGE');
  const [createDiscountInput, setCreateDiscountInput] = useState('20');
  const [createMaxDiscountRupees, setCreateMaxDiscountRupees] = useState('500');
  const [createMinOrderRupees, setCreateMinOrderRupees] = useState('499');
  const [createUsageLimit, setCreateUsageLimit] = useState('');
  const [createLocationId, setCreateLocationId] = useState<string>('');
  const [createStartsAt, setCreateStartsAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [createEndsAt, setCreateEndsAt] = useState('');
  const [createIsActive, setCreateIsActive] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadOffers = useCallback(async (locId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = locId && locId !== 'ALL' ? `?locationId=${encodeURIComponent(locId)}` : '';
      const res = await fetchWithAuth<OwnerOffersListResponseDto>(`/v1/owner/offers${qs}`);
      setData(res);
      setSelectedOfferId((prev) => {
        if (prev && res.offers.some((o) => o.id === prev)) return prev;
        return res.offers[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load offers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const me = await fetchWithAuth<AuthMeResponseDto>('/v1/auth/me');
        const membership = me.memberships[0];
        if (membership) {
          setLocations(membership.locations || []);
        }
        await loadOffers('ALL');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to initialize offers.');
        setLoading(false);
      }
    }
    init();
  }, [loadOffers]);

  const selectedOffer = useMemo(
    () => data?.offers.find((o) => o.id === selectedOfferId) ?? null,
    [data, selectedOfferId]
  );

  useEffect(() => {
    if (!selectedOffer) return;
    setEditName(selectedOffer.name);
    setEditCode(selectedOffer.code ?? '');
    setEditDescription(selectedOffer.description ?? '');
    setEditType(selectedOffer.offerType);
    setEditDiscountInput(
      selectedOffer.offerType === 'PERCENTAGE'
        ? String(selectedOffer.discountValue)
        : String(selectedOffer.discountValue / 100)
    );
    setEditMaxDiscountRupees(
      selectedOffer.maxDiscountMinor !== null
        ? String(selectedOffer.maxDiscountMinor / 100)
        : ''
    );
    setEditMinOrderRupees(String(selectedOffer.minOrderMinor / 100));
    setEditUsageLimit(
      selectedOffer.usageLimit !== null ? String(selectedOffer.usageLimit) : ''
    );
    setEditLocationId(selectedOffer.locationId ?? '');
    setEditStartsAt(toDateInputValue(selectedOffer.startsAt));
    setEditEndsAt(toDateInputValue(selectedOffer.endsAt));
    setEditIsActive(selectedOffer.isActive);
    setConfirmDelete(false);
  }, [selectedOffer]);

  const filteredOffers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.offers.filter((o) => {
      if (typeFilter === 'PERCENTAGE' && o.offerType !== 'PERCENTAGE') return false;
      if (typeFilter === 'FLAT' && o.offerType !== 'FLAT') return false;
      if (typeFilter === 'COUPON' && !o.code) return false;
      if (statusFilter !== 'ALL' && o.lifecycleStatus !== statusFilter) return false;
      if (q) {
        const match =
          o.name.toLowerCase().includes(q) ||
          (o.code && o.code.toLowerCase().includes(q)) ||
          (o.description && o.description.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [data, searchQuery, typeFilter, statusFilter]);

  const handleLocationChange = async (locId: string) => {
    setSelectedLocationId(locId);
    await loadOffers(locId);
  };

  const handleToggleActive = async (offer: OwnerOfferDto) => {
    setFeedback(null);
    try {
      await fetchWithAuth(`/v1/owner/offers/${offer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !offer.isActive }),
      });
      setFeedback({
        type: 'success',
        message: `Offer "${offer.name}" ${!offer.isActive ? 'activated' : 'paused'}.`,
      });
      await loadOffers(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to toggle offer.',
      });
    }
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer) return;
    setSaving(true);
    setFeedback(null);
    try {
      const discountValue =
        editType === 'PERCENTAGE'
          ? Math.round(Number(editDiscountInput))
          : Math.round(Number(editDiscountInput) * 100);
      const maxDiscountMinor =
        editType === 'PERCENTAGE' && editMaxDiscountRupees.trim() !== ''
          ? Math.round(Number(editMaxDiscountRupees) * 100)
          : null;
      const minOrderMinor = Math.round(Number(editMinOrderRupees || 0) * 100);
      const usageLimit =
        editUsageLimit.trim() !== '' ? Math.round(Number(editUsageLimit)) : null;

      await fetchWithAuth<OwnerOfferDto>(`/v1/owner/offers/${selectedOffer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          locationId: editLocationId || null,
          name: editName.trim(),
          description: editDescription.trim() || null,
          code: editCode.trim() || null,
          offerType: editType,
          discountValue,
          maxDiscountMinor,
          minOrderMinor,
          usageLimit,
          startsAt: editStartsAt ? new Date(`${editStartsAt}T00:00:00.000Z`).toISOString() : undefined,
          endsAt: editEndsAt ? new Date(`${editEndsAt}T23:59:59.999Z`).toISOString() : null,
          isActive: editIsActive,
        }),
      });
      setFeedback({ type: 'success', message: `Offer "${editName}" updated.` });
      await loadOffers(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update offer.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOffer = async () => {
    if (!selectedOffer) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await fetchWithAuth(`/v1/owner/offers/${selectedOffer.id}`, {
        method: 'DELETE',
      });
      setFeedback({ type: 'success', message: `Offer "${selectedOffer.name}" deleted.` });
      setConfirmDelete(false);
      setSelectedOfferId(null);
      await loadOffers(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete offer.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const discountValue =
        createType === 'PERCENTAGE'
          ? Math.round(Number(createDiscountInput))
          : Math.round(Number(createDiscountInput) * 100);
      const maxDiscountMinor =
        createType === 'PERCENTAGE' && createMaxDiscountRupees.trim() !== ''
          ? Math.round(Number(createMaxDiscountRupees) * 100)
          : null;
      const minOrderMinor = Math.round(Number(createMinOrderRupees || 0) * 100);
      const usageLimit =
        createUsageLimit.trim() !== '' ? Math.round(Number(createUsageLimit)) : null;

      const created = await fetchWithAuth<OwnerOfferDto>('/v1/owner/offers', {
        method: 'POST',
        body: JSON.stringify({
          locationId: createLocationId || null,
          name: createName.trim(),
          description: createDescription.trim() || null,
          code: createCode.trim() || null,
          offerType: createType,
          discountValue,
          maxDiscountMinor,
          minOrderMinor,
          usageLimit,
          startsAt: createStartsAt
            ? new Date(`${createStartsAt}T00:00:00.000Z`).toISOString()
            : undefined,
          endsAt: createEndsAt
            ? new Date(`${createEndsAt}T23:59:59.999Z`).toISOString()
            : null,
          isActive: createIsActive,
        }),
      });

      setShowCreateModal(false);
      setCreateName('');
      setCreateCode('');
      setCreateDescription('');
      setFeedback({
        type: 'success',
        message: `Offer "${created.name}" created${created.code ? ` (Code: ${created.code})` : ''}.`,
      });
      await loadOffers(selectedLocationId);
      setSelectedOfferId(created.id);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create offer.',
      });
    } finally {
      setCreating(false);
    }
  };

  const metrics = data?.metrics;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#161513]">
            Offers &amp; Promotions
          </h1>
          <p className="mt-0.5 text-xs text-[#7A756D]">
            Create and manage discounts, promo codes, and branch-scoped campaigns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {locations.length > 0 && (
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#7A756D] shrink-0" />
              <div className="w-44">
                <CustomSelect
                  ariaLabel="Select outlet"
                  variant="ember"
                  size="sm"
                  value={selectedLocationId}
                  onChange={(val) => handleLocationChange(val)}
                  options={[
                    { value: 'ALL', label: 'All Outlets' },
                    ...locations.map((loc) => ({ value: loc.id, label: loc.name })),
                  ]}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => loadOffers(selectedLocationId)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-white px-3.5 text-xs font-medium text-[#161513] hover:bg-[#EFECE6] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-3.5 text-xs font-medium text-white hover:bg-[#AC3D16] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Offer
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Active Offers" value={metrics?.activeCount ?? 0} />
        <StatTile label="Scheduled" value={metrics?.scheduledCount ?? 0} />
        <StatTile label="Coupon Codes" value={metrics?.couponCodesCount ?? 0} />
        <StatTile label="Redemptions" value={metrics?.totalRedemptions ?? 0} />
        <StatTile
          label="Discount Given"
          value={formatCurrency(metrics?.totalDiscountGivenMinor ?? 0)}
        />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5E1D8] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'All Campaigns' },
              { id: 'PERCENTAGE', label: 'Percentage (%)' },
              { id: 'FLAT', label: 'Flat Discount (₹)' },
              { id: 'COUPON', label: 'With Promo Code' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                typeFilter === tab.id
                  ? 'bg-[#C84B1F] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search offer name or code..."
              className="w-52 rounded-xl border border-[#E5E1D8] bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="w-36">
            <CustomSelect
              ariaLabel="Filter by offer status"
              variant="ember"
              size="sm"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as OfferLifecycleStatus | 'ALL')}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'SCHEDULED', label: 'Scheduled' },
                { value: 'INACTIVE', label: 'Paused' },
                { value: 'EXPIRED', label: 'Expired' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      {loading && !data ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-[#E5E1D8] bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#C84B1F]" />
            Loading promotional campaigns...
          </div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <button
            type="button"
            onClick={() => loadOffers(selectedLocationId)}
            className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Offers List */}
          <div className="lg:col-span-8">
            {filteredOffers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Sparkles className="mx-auto h-10 w-10 text-slate-300" />
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  No offers found
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {data?.offers.length === 0
                    ? 'Create your first discount campaign or promo code to boost dine-in orders.'
                    : 'Try clearing your search or status filter.'}
                </p>
                {data?.offers.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#C84B1F] px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
                  >
                    <Plus className="h-4 w-4" />
                    Create First Offer
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#E5E1D8] bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E1D8] bg-slate-50 text-[11px] font-bold uppercase tracking-normal text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Offer / Code</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Discount</th>
                        <th className="px-4 py-3">Validity</th>
                        <th className="px-4 py-3">Redemptions</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Toggle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOffers.map((offer) => {
                        const badge = LIFECYCLE_BADGE[offer.lifecycleStatus];
                        const isSelected = offer.id === selectedOfferId;
                        return (
                          <tr
                            key={offer.id}
                            onClick={() => setSelectedOfferId(offer.id)}
                            className={`cursor-pointer transition ${
                              isSelected
                                ? 'bg-orange-50/70'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-slate-900">{offer.name}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {offer.code && (
                                  <span className="rounded bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#C84B1F]">
                                    {offer.code}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-500">
                                  {offer.locationName ? offer.locationName : 'All Outlets'}
                                  {offer.minOrderMinor > 0 &&
                                    ` • Min ${formatCurrency(offer.minOrderMinor)}`}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {offer.offerType === 'PERCENTAGE' ? (
                                  <Percent className="h-3 w-3 text-[#C84B1F]" />
                                ) : (
                                  <IndianRupee className="h-3 w-3 text-[#C84B1F]" />
                                )}
                                {offer.offerType === 'PERCENTAGE' ? 'Percentage' : 'Flat'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-bold text-slate-900">
                              {offer.offerType === 'PERCENTAGE'
                                ? `${offer.discountValue}% OFF`
                                : `${formatCurrency(offer.discountValue)} OFF`}
                              {offer.maxDiscountMinor !== null && (
                                <div className="text-[10px] font-normal text-slate-500">
                                  Up to {formatCurrency(offer.maxDiscountMinor)}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              <div>{toDateInputValue(offer.startsAt)}</div>
                              <div className="text-[10px] text-slate-400">
                                {offer.endsAt ? `to ${toDateInputValue(offer.endsAt)}` : 'No expiry'}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-800">
                              {offer.usageCount}
                              {offer.usageLimit !== null ? ` / ${offer.usageLimit}` : ''}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td
                              className="px-4 py-3.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleActive(offer)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  offer.isActive
                                    ? 'bg-slate-100 text-slate-700 hover:bg-rose-100 hover:text-rose-700'
                                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                }`}
                              >
                                {offer.isActive ? 'Pause' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right: Edit Offer Inspector */}
          <div className="lg:col-span-4">
            <div className="sticky top-6 rounded-xl border border-[#E5E1D8] bg-white shadow-sm">
              {selectedOffer ? (
                <>
                  <div className="border-b border-[#E5E1D8] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Edit Offer
                        </h2>
                        <p className="text-xs text-slate-500">
                          {selectedOffer.usageCount} redemptions •{' '}
                          {formatCurrency(selectedOffer.totalDiscountGivenMinor)} given
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          LIFECYCLE_BADGE[selectedOffer.lifecycleStatus].className
                        }`}
                      >
                        {LIFECYCLE_BADGE[selectedOffer.lifecycleStatus].label}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSaveOffer} className="space-y-3.5 p-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Offer Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Offer Type
                        </label>
                        <CustomSelect
                          ariaLabel="Offer Type"
                          variant="ember"
                          size="sm"
                          value={editType}
                          onChange={(val) => setEditType(val as OfferType)}
                          options={[
                            { value: 'PERCENTAGE', label: 'Percentage (%)' },
                            { value: 'FLAT', label: 'Flat Discount (₹)' },
                          ]}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          {editType === 'PERCENTAGE' ? 'Discount (%) *' : 'Discount (₹) *'}
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={editType === 'PERCENTAGE' ? 100 : 100000}
                          step={editType === 'PERCENTAGE' ? 1 : 0.01}
                          value={editDiscountInput}
                          onChange={(e) => setEditDiscountInput(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Promo Code (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          placeholder="e.g. FLAT20"
                          value={editCode}
                          onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 font-mono text-xs uppercase text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Min Order (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={editMinOrderRupees}
                          onChange={(e) => setEditMinOrderRupees(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {editType === 'PERCENTAGE' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Max Discount (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="No cap"
                            value={editMaxDiscountRupees}
                            onChange={(e) => setEditMaxDiscountRupees(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                          />
                        </div>
                      )}
                      <div className={editType === 'PERCENTAGE' ? '' : 'col-span-2'}>
                        <label className="block text-xs font-semibold text-slate-700">
                          Usage Limit
                        </label>
                        <input
                          type="number"
                          min={1}
                          placeholder="Unlimited"
                          value={editUsageLimit}
                          onChange={(e) => setEditUsageLimit(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Applicable Outlet
                      </label>
                      <CustomSelect
                        ariaLabel="Applicable Outlet"
                        variant="ember"
                        size="sm"
                        value={editLocationId}
                        onChange={(val) => setEditLocationId(val)}
                        options={[
                          { value: '', label: 'All Outlets' },
                          ...locations.map((loc) => ({ value: loc.id, label: loc.name })),
                        ]}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={editStartsAt}
                          onChange={(e) => setEditStartsAt(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          End Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={editEndsAt}
                          onChange={(e) => setEditEndsAt(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        maxLength={200}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                      />
                    </div>

                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E1D8] bg-slate-50 px-3 py-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Campaign Active
                      </span>
                      <input
                        type="checkbox"
                        checked={editIsActive}
                        onChange={(e) => setEditIsActive(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#C84B1F]"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2 pt-2">
                      {!confirmDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleDeleteOffer}
                            disabled={deleting}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            {deleting ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-lg border border-[#E5E1D8] px-2 py-1.5 text-xs text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84B1F] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-orange-600 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="p-8 text-center">
                  <Tag className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-600">
                    Select an offer to inspect or edit its rules.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Offer Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-offer-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E5E1D8] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E5E1D8] px-5 py-4">
              <div>
                <h2 id="create-offer-title" className="text-lg font-bold text-slate-900">
                  Create Offer / Discount
                </h2>
                <p className="text-xs text-slate-500">
                  Server-validated discounts applied cleanly during customer checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOffer} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Offer Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. Flat 20% Off"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Promo Code (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="e.g. BISTRO20"
                    value={createCode}
                    onChange={(e) => setCreateCode(e.target.value.toUpperCase())}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Offer Type *
                  </label>
                  <CustomSelect
                    ariaLabel="Offer Type"
                    variant="ember"
                    size="sm"
                    value={createType}
                    onChange={(val) => setCreateType(val as OfferType)}
                    options={[
                      { value: 'PERCENTAGE', label: 'Percentage (%)' },
                      { value: 'FLAT', label: 'Flat Discount (₹)' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {createType === 'PERCENTAGE' ? 'Discount (%) *' : 'Discount (₹) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={createType === 'PERCENTAGE' ? 100 : 100000}
                    step={createType === 'PERCENTAGE' ? 1 : 0.01}
                    value={createDiscountInput}
                    onChange={(e) => setCreateDiscountInput(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Min Order Value (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createMinOrderRupees}
                    onChange={(e) => setCreateMinOrderRupees(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                {createType === 'PERCENTAGE' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Max Discount Cap (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="No cap"
                      value={createMaxDiscountRupees}
                      onChange={(e) => setCreateMaxDiscountRupees(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Usage Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={createUsageLimit}
                      onChange={(e) => setCreateUsageLimit(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Applicable Outlet
                  </label>
                  <CustomSelect
                    ariaLabel="Applicable Outlet"
                    variant="ember"
                    size="sm"
                    value={createLocationId}
                    onChange={(val) => setCreateLocationId(val)}
                    options={[
                      { value: '', label: 'All Outlets' },
                      ...locations.map((loc) => ({ value: loc.id, label: loc.name })),
                    ]}
                  />
                </div>
                {createType === 'PERCENTAGE' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Total Usage Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Unlimited"
                      value={createUsageLimit}
                      onChange={(e) => setCreateUsageLimit(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={createStartsAt}
                    onChange={(e) => setCreateStartsAt(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={createEndsAt}
                    onChange={(e) => setCreateEndsAt(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="e.g. Valid on dine-in orders above ₹499"
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E1D8] px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E1D8] bg-slate-50 px-3 py-2.5">
                <span className="text-xs font-semibold text-slate-800">
                  Activate Offer Immediately
                </span>
                <input
                  type="checkbox"
                  checked={createIsActive}
                  onChange={(e) => setCreateIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#C84B1F]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-[#E5E1D8] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84B1F] px-4 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {creating ? 'Creating...' : 'Create Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
