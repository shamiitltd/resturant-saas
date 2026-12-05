'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Layers,
  Plus,
  Search,
  RefreshCw,
  QrCode,
  Users,
  CheckCircle2,
  Clock,
  Ban,
  AlertCircle,
  Trash2,
  Save,
  X,
  Building2,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import { TableQrCard } from '@/components/TableQrCard';
import { CustomSelect } from '@/components/CustomSelect';
import { StatTile } from '@/components/ui';
import type {
  AuthMeResponseDto,
  OwnerTableDto,
  OwnerTablesListResponseDto,
  TableStatus,
  TableType,
  RotateTableQrResponseDto,
} from '@restaurant-saas/contracts';

const STATUS_CONFIG: Record<
  TableStatus,
  { label: string; badgeClass: string; cardBorder: string; dotClass: string }
> = {
  AVAILABLE: {
    label: 'Available',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cardBorder: 'border-emerald-200/80 hover:border-emerald-400',
    dotClass: 'bg-emerald-500',
  },
  OCCUPIED: {
    label: 'Occupied',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    cardBorder: 'border-rose-200/80 hover:border-rose-400',
    dotClass: 'bg-rose-500',
  },
  RESERVED: {
    label: 'Reserved',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    cardBorder: 'border-amber-200/80 hover:border-amber-400',
    dotClass: 'bg-amber-500',
  },
  OUT_OF_SERVICE: {
    label: 'Out of Service',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    cardBorder: 'border-[#E5E1D8] hover:border-slate-400',
    dotClass: 'bg-slate-400',
  },
  INACTIVE: {
    label: 'Inactive',
    badgeClass: 'bg-slate-100 text-slate-500 border-[#E5E1D8]',
    cardBorder: 'border-[#E5E1D8]/70 opacity-75 hover:opacity-100',
    dotClass: 'bg-slate-300',
  },
};

const TABLE_TYPE_LABELS: Record<TableType, string> = {
  STANDARD: 'Standard',
  BOOTH: 'Booth',
  HIGH_TOP: 'High Top',
  OUTDOOR: 'Outdoor',
  PRIVATE: 'Private / Event',
};

const DEFAULT_SECTIONS = [
  'Main Dining',
  'Window Side',
  'Family Section',
  'Rooftop',
  'Outdoor Seating',
  'Private Dining',
];

export default function OwnerTablesPage() {
  const [locations, setLocations] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [restaurantName, setRestaurantName] = useState<string>('Restaurant');

  const [data, setData] = useState<OwnerTablesListResponseDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<TableStatus | 'ALL'>('ALL');

  // Inspector Selection & Tab
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'details' | 'qr'>('details');

  // Inspector Edit Form State
  const [editCode, setEditCode] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editSection, setEditSection] = useState('Main Dining');
  const [editType, setEditType] = useState<TableType>('STANDARD');
  const [editCapacity, setEditCapacity] = useState(4);
  const [editMinCapacity, setEditMinCapacity] = useState(1);
  const [editStatus, setEditStatus] = useState<TableStatus>('AVAILABLE');
  const [editNotes, setEditNotes] = useState('');
  const [editAllowQr, setEditAllowQr] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createCode, setCreateCode] = useState('');
  const [createLabel, setCreateLabel] = useState('');
  const [createSection, setCreateSection] = useState('Main Dining');
  const [createCustomSection, setCreateCustomSection] = useState('');
  const [editCustomSection, setEditCustomSection] = useState('');
  const [createType, setCreateType] = useState<TableType>('STANDARD');
  const [createCapacity, setCreateCapacity] = useState(4);
  const [createMinCapacity, setCreateMinCapacity] = useState(1);
  const [createNotes, setCreateNotes] = useState('');
  const [createAllowQr, setCreateAllowQr] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadTables = useCallback(async (locId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = locId ? `?locationId=${encodeURIComponent(locId)}` : '';
      const res = await fetchWithAuth<OwnerTablesListResponseDto>(`/v1/owner/tables${qs}`);
      setData(res);
      setSelectedTableId((prev) => {
        if (prev && res.tables.some((t) => t.id === prev)) return prev;
        return res.tables[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load tables.');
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
          setRestaurantName(membership.tenantName || 'Restaurant');
          setLocations(membership.locations || []);
          const initialLoc =
            me.activeLocationId || membership.locations[0]?.id || '';
          setSelectedLocationId(initialLoc);
          await loadTables(initialLoc);
        } else {
          await loadTables();
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to initialize tables.');
        setLoading(false);
      }
    }
    init();
  }, [loadTables]);

  const selectedTable = useMemo(
    () => data?.tables.find((t) => t.id === selectedTableId) ?? null,
    [data, selectedTableId]
  );

  // Sync inspector form whenever selectedTable changes
  useEffect(() => {
    if (!selectedTable) return;
    setEditCode(selectedTable.tableCode);
    setEditLabel(selectedTable.label);
    setEditSection(selectedTable.section);
    setEditType(selectedTable.tableType);
    setEditCapacity(selectedTable.capacity);
    setEditMinCapacity(selectedTable.minCapacity);
    setEditStatus(selectedTable.status);
    setEditNotes(selectedTable.notes ?? '');
    setEditAllowQr(selectedTable.allowQrOrdering);
    setConfirmDelete(false);
  }, [selectedTable]);

  const filteredTables = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.tables.filter((t) => {
      if (activeSection !== 'ALL' && t.section !== activeSection) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (q) {
        const matches =
          t.tableCode.toLowerCase().includes(q) ||
          t.label.toLowerCase().includes(q) ||
          t.section.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [data, searchQuery, activeSection, statusFilter]);

  const groupedBySection = useMemo(() => {
    const map = new Map<string, OwnerTableDto[]>();
    for (const table of filteredTables) {
      const list = map.get(table.section) ?? [];
      list.push(table);
      map.set(table.section, list);
    }
    return Array.from(map.entries());
  }, [filteredTables]);

  const availableSectionSuggestions = useMemo(() => {
    const set = new Set<string>(DEFAULT_SECTIONS);
    if (data?.sections) {
      for (const s of data.sections) set.add(s);
    }
    return Array.from(set);
  }, [data]);

  const handleLocationChange = async (locId: string) => {
    setSelectedLocationId(locId);
    setActiveSection('ALL');
    setSelectedTableId(null);
    await loadTables(locId);
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTable) return;
    setSaving(true);
    setFeedback(null);
    try {
      await fetchWithAuth<OwnerTableDto>(`/v1/owner/tables/${selectedTable.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          tableCode: editCode.trim(),
          label: editLabel.trim(),
          section:
        editSection === '__CUSTOM__'
          ? editCustomSection.trim() || 'Main Dining'
          : editSection.trim() || 'Main Dining',
          tableType: editType,
          capacity: editCapacity,
          minCapacity: editMinCapacity,
          status: editStatus,
          notes: editNotes.trim() || null,
          allowQrOrdering: editAllowQr,
        }),
      });
      setFeedback({ type: 'success', message: `Table ${editCode} updated successfully.` });
      await loadTables(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update table.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTable = async () => {
    if (!selectedTable) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await fetchWithAuth(`/v1/owner/tables/${selectedTable.id}`, {
        method: 'DELETE',
      });
      setFeedback({
        type: 'success',
        message: `Table ${selectedTable.tableCode} deleted.`,
      });
      setConfirmDelete(false);
      setSelectedTableId(null);
      await loadTables(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete table.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRotateQr = async (tableId: string) => {
    setRotating(true);
    setFeedback(null);
    try {
      const res = await fetchWithAuth<RotateTableQrResponseDto>(
        `/v1/owner/tables/${tableId}/rotate-qr`,
        { method: 'POST' }
      );
      setFeedback({
        type: 'success',
        message: `QR token rotated (${res.revokedPreviousCount} previous token revoked). Print the new QR code.`,
      });
      await loadTables(selectedLocationId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to rotate QR code.',
      });
    } finally {
      setRotating(false);
    }
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const created = await fetchWithAuth<OwnerTableDto>('/v1/owner/tables', {
        method: 'POST',
        body: JSON.stringify({
          locationId: selectedLocationId || undefined,
          tableCode: createCode.trim(),
          label: createLabel.trim(),
          section:
          createSection === '__CUSTOM__'
            ? createCustomSection.trim() || 'Main Dining'
            : createSection.trim() || 'Main Dining',
          tableType: createType,
          capacity: createCapacity,
          minCapacity: createMinCapacity,
          notes: createNotes.trim() || null,
          allowQrOrdering: createAllowQr,
        }),
      });
      setShowCreateModal(false);
      setCreateCode('');
      setCreateLabel('');
      setCreateSection('Main Dining');
      setCreateCustomSection('');
      setCreateNotes('');
      setFeedback({
        type: 'success',
        message: `Table ${created.tableCode} created with a live QR code.`,
      });
      await loadTables(selectedLocationId);
      setSelectedTableId(created.id);
      setInspectorTab('qr');
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create table.',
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
            Tables &amp; QR Management
          </h1>
          <p className="mt-0.5 text-xs text-[#7A756D]">
            Manage dining sections, table seating, live statuses, and revocable QR standees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {locations.length > 0 && (
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#7A756D] shrink-0" />
              <div className="w-44">
                <CustomSelect
                  ariaLabel="Select restaurant outlet"
                  variant="ember"
                  size="sm"
                  value={selectedLocationId}
                  onChange={(val) => handleLocationChange(val)}
                  options={locations.map((loc) => ({
                    value: loc.id,
                    label: loc.name,
                  }))}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => loadTables(selectedLocationId)}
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
            Add Table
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile label="Total Tables" value={metrics?.totalTables ?? 0} />
        <StatTile label="Available" value={metrics?.availableCount ?? 0} />
        <StatTile label="Occupied" value={metrics?.occupiedCount ?? 0} />
        <StatTile label="Reserved" value={metrics?.reservedCount ?? 0} />
        <StatTile
          label="Out of Service"
          value={(metrics?.outOfServiceCount ?? 0) + (metrics?.inactiveCount ?? 0)}
        />
        <StatTile label="Total Seats" value={metrics?.totalSeats ?? 0} />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5E1D8] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeSection === 'ALL'
                ? 'bg-[#171614] text-white'
                : 'bg-[#EFECE6] text-[#524F49] hover:text-[#161513]'
            }`}
          >
            All Sections
          </button>
          {(data?.sections ?? []).map((section) => (
            <button
              key={section}
              type="button"
              onClick={() => setActiveSection(section)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeSection === section
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {section}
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
              placeholder="Search table code or name..."
              className="w-52 rounded-lg border border-[#E5E1D8] bg-slate-50 py-1.5 pl-8 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="w-40">
            <CustomSelect
              ariaLabel="Filter by table status"
              variant="ember"
              size="sm"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as TableStatus | 'ALL')}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'AVAILABLE', label: 'Available' },
                { value: 'OCCUPIED', label: 'Occupied' },
                { value: 'RESERVED', label: 'Reserved' },
                { value: 'OUT_OF_SERVICE', label: 'Out of Service' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Main Content Split: Table Grid (Left) + Inspector & QR Panel (Right) */}
      {loading && !data ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-[#E5E1D8] bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-orange-600" />
            Loading tables and QR configurations...
          </div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <button
            type="button"
            onClick={() => loadTables(selectedLocationId)}
            className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Floor Section Grids */}
          <div className="space-y-6 lg:col-span-8">
            {groupedBySection.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Layers className="mx-auto h-10 w-10 text-slate-300" />
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  No tables match your filters
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {data?.tables.length === 0
                    ? 'Add your first dining table to generate its QR ordering code.'
                    : 'Try clearing your search or section filter.'}
                </p>
                {data?.tables.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Table
                  </button>
                )}
              </div>
            ) : (
              groupedBySection.map(([sectionName, sectionTables]) => (
                <section
                  key={sectionName}
                  className="rounded-xl border border-[#E5E1D8] bg-white p-5 shadow-sm"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {sectionName}
                      </h2>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        {sectionTables.length}{' '}
                        {sectionTables.length === 1 ? 'table' : 'tables'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {sectionTables.map((table) => {
                      const cfg =
                        STATUS_CONFIG[table.status] || STATUS_CONFIG.AVAILABLE;
                      const isSelected = table.id === selectedTableId;
                      return (
                        <div
                          key={table.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedTableId(table.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedTableId(table.id);
                            }
                          }}
                          className={`group relative cursor-pointer rounded-xl border p-4 transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                            isSelected
                              ? 'border-orange-500 bg-orange-50/40 ring-2 ring-orange-500/20'
                              : `bg-white ${cfg.cardBorder}`
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-base font-bold text-slate-900">
                                  {table.tableCode}
                                </span>
                                <span className="text-xs font-medium text-slate-500">
                                  {table.label}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Users className="h-3.5 w-3.5" />
                                  {table.minCapacity}-{table.capacity} seats
                                </span>
                                <span>•</span>
                                <span>{TABLE_TYPE_LABELS[table.tableType]}</span>
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.badgeClass}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                              {cfg.label}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                            <span
                              className={`text-[11px] font-medium ${
                                table.activeSessionId
                                  ? 'text-rose-600'
                                  : table.allowQrOrdering
                                  ? 'text-emerald-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {table.activeSessionId
                                ? 'Active Dining Session'
                                : table.allowQrOrdering
                                ? 'QR Ordering Ready'
                                : 'QR Ordering Off'}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTableId(table.id);
                                setInspectorTab('qr');
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-orange-600 hover:bg-orange-100/70"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              QR
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>

          {/* Right: Table Inspector & QR Panel */}
          <div className="lg:col-span-4">
            <div className="sticky top-6 rounded-xl border border-[#E5E1D8] bg-white shadow-sm">
              {selectedTable ? (
                <>
                  <div className="border-b border-[#E5E1D8] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          {selectedTable.label} ({selectedTable.tableCode})
                        </h2>
                        <p className="text-xs text-slate-500">
                          {selectedTable.section} • {selectedTable.capacity} seats
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_CONFIG[selectedTable.status].badgeClass
                        }`}
                      >
                        {STATUS_CONFIG[selectedTable.status].label}
                      </span>
                    </div>

                    {/* Inspector Tabs */}
                    <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setInspectorTab('details')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                          inspectorTab === 'details'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Table Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectorTab('qr')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                          inspectorTab === 'qr'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        QR Code &amp; Print
                      </button>
                    </div>
                  </div>

                  <div className="p-4">
                    {inspectorTab === 'qr' ? (
                      <TableQrCard
                        table={selectedTable}
                        restaurantName={restaurantName}
                        onRotateQr={handleRotateQr}
                        rotating={rotating}
                      />
                    ) : (
                      <form onSubmit={handleSaveTable} className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Table Code *
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={32}
                              value={editCode}
                              onChange={(e) => setEditCode(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[#E5E1D8] px-3 py-1.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Display Label *
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={64}
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-[#E5E1D8] px-3 py-1.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#524F49]">
                              Section / Area *
                            </label>
                            <CustomSelect
                              ariaLabel="Section or area"
                              variant="ember"
                              size="sm"
                              value={
                                availableSectionSuggestions.includes(editSection)
                                  ? editSection
                                  : '__CUSTOM__'
                              }
                              onChange={(val) => {
                                if (val === '__CUSTOM__') {
                                  setEditSection('__CUSTOM__');
                                  setEditCustomSection('');
                                } else {
                                  setEditSection(val);
                                }
                              }}
                              options={[
                                ...availableSectionSuggestions.map((sec) => ({
                                  value: sec,
                                  label: sec,
                                })),
                                { value: '__CUSTOM__', label: '+ Custom section' },
                              ]}
                            />
                            {editSection === '__CUSTOM__' && (
                              <input
                                type="text"
                                required
                                placeholder="Enter custom section"
                                value={editCustomSection}
                                onChange={(e) => setEditCustomSection(e.target.value)}
                                className="mt-2 h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                              />
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Table Type
                            </label>
                            <CustomSelect
                              ariaLabel="Table Type"
                              variant="ember"
                              size="sm"
                              value={editType}
                              onChange={(val) => setEditType(val as TableType)}
                              options={Object.entries(TABLE_TYPE_LABELS).map(([val, lbl]) => ({
                                value: val,
                                label: lbl,
                              }))}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Seating Capacity *
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              required
                              value={editCapacity}
                              onChange={(e) => setEditCapacity(Number(e.target.value))}
                              className="mt-1 w-full rounded-lg border border-[#E5E1D8] px-3 py-1.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Min Party Size
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={editCapacity}
                              required
                              value={editMinCapacity}
                              onChange={(e) => setEditMinCapacity(Number(e.target.value))}
                              className="mt-1 w-full rounded-lg border border-[#E5E1D8] px-3 py-1.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Status
                          </label>
                          <CustomSelect
                            ariaLabel="Table Status"
                            variant="ember"
                            size="sm"
                            value={editStatus}
                            onChange={(val) => setEditStatus(val as TableStatus)}
                            options={Object.entries(STATUS_CONFIG).map(([val, cfg]) => ({
                              value: val,
                              label: cfg.label,
                            }))}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Notes (Optional)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={200}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="e.g. Near window, wheelchair accessible"
                            className="mt-1 w-full rounded-lg border border-[#E5E1D8] px-3 py-1.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                          />
                        </div>

                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E1D8] bg-slate-50 px-3 py-2.5">
                          <div>
                            <div className="text-xs font-semibold text-slate-800">
                              Allow QR Ordering
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Guests can scan &amp; place orders from this table
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={editAllowQr}
                            onChange={(e) => setEditAllowQr(e.target.checked)}
                            className="h-4 w-4 rounded accent-orange-600"
                          />
                        </label>

                        <div className="flex items-center justify-between gap-2 pt-2">
                          {!confirmDelete ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleDeleteTable}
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-8 text-center">
                  <QrCode className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-600">
                    Select a table to edit details or manage its QR code.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <datalist id="section-suggestions">
        {availableSectionSuggestions.map((sec) => (
          <option key={sec} value={sec} />
        ))}
      </datalist>

      {/* Create Table Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#161513]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-table-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5E1D8] bg-white">
            <div className="flex items-start justify-between border-b border-[#E5E1D8] px-5 py-4">
              <div>
                <h2 id="create-table-title" className="text-base font-medium text-[#161513]">
                  Add new table
                </h2>
                <p className="mt-0.5 text-xs text-[#7A756D]">
                  Generates a unique QR ordering code automatically
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7A756D] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleCreateTable} className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Table code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    placeholder="T12"
                    value={createCode}
                    onChange={(e) => setCreateCode(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 font-mono-code text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Display label *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    placeholder="Table 12"
                    value={createLabel}
                    onChange={(e) => setCreateLabel(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Section / Area
                  </label>
                  <CustomSelect
                    ariaLabel="Select dining section"
                    variant="ember"
                    size="sm"
                    value={createSection}
                    onChange={(val) => setCreateSection(val)}
                    options={[
                      ...availableSectionSuggestions.map((sec) => ({
                        value: sec,
                        label: sec,
                      })),
                      { value: '__CUSTOM__', label: '+ Custom section' },
                    ]}
                  />
                  {createSection === '__CUSTOM__' && (
                    <input
                      type="text"
                      required
                      placeholder="Enter custom section"
                      value={createCustomSection}
                      onChange={(e) => setCreateCustomSection(e.target.value)}
                      className="mt-2 h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Table type
                  </label>
                  <CustomSelect
                    ariaLabel="Create Table Type"
                    variant="ember"
                    size="sm"
                    value={createType}
                    onChange={(val) => setCreateType(val as TableType)}
                    options={Object.entries(TABLE_TYPE_LABELS).map(([val, lbl]) => ({
                      value: val,
                      label: lbl,
                    }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Seating capacity *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={createCapacity}
                    onChange={(e) => setCreateCapacity(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Min party size
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={createCapacity}
                    required
                    value={createMinCapacity}
                    onChange={(e) => setCreateMinCapacity(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                  Notes
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="Window seat or wheelchair access"
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3.5 py-2.5">
                <span className="text-xs font-medium text-[#161513]">
                  Enable QR ordering immediately
                </span>
                <input
                  type="checkbox"
                  checked={createAllowQr}
                  onChange={(e) => setCreateAllowQr(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#C84B1F]"
                />
              </label>

              <div className="flex justify-end gap-2 border-t border-[#E5E1D8] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 rounded-lg border border-[#E5E1D8] bg-white px-4 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#EFECE6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  {creating ? 'Creating...' : 'Create table & QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
