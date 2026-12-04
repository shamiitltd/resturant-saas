'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Users,
  Search,
  Plus,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Armchair,
  Phone,
  UserCheck,
  RotateCw,
  Check,
  X,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  TableReservationDto,
  ReservationsOverviewDto,
  OwnerTablesOverviewDto,
  OwnerTableDto,
  CreateReservationRequestDto,
} from '@restaurant-saas/contracts';

const RESERVATION_STATUS_META: Record<
  string,
  { label: string; dotClass: string; textClass: string }
> = {
  CONFIRMED: {
    label: 'Confirmed',
    dotClass: 'bg-[#16A34A]',
    textClass: 'text-[#166534]',
  },
  SEATED: {
    label: 'Seated',
    dotClass: 'bg-[#C84B1F]',
    textClass: 'text-[#9A3412]',
  },
  COMPLETED: {
    label: 'Completed',
    dotClass: 'bg-[#7A756D]',
    textClass: 'text-[#524F49]',
  },
  PENDING: {
    label: 'Pending',
    dotClass: 'bg-[#D97706]',
    textClass: 'text-[#92400E]',
  },
  CANCELLED: {
    label: 'Cancelled',
    dotClass: 'bg-[#DC2626]',
    textClass: 'text-[#991B1B]',
  },
  NO_SHOW: {
    label: 'No show',
    dotClass: 'bg-[#DC2626]',
    textClass: 'text-[#991B1B]',
  },
};

function StatusDotLabel({ status }: { status: string }) {
  const meta = RESERVATION_STATUS_META[status] ?? {
    label: status.charAt(0) + status.slice(1).toLowerCase(),
    dotClass: 'bg-[#7A756D]',
    textClass: 'text-[#524F49]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export default function StaffReservationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [filterPill, setFilterPill] = useState<'ALL' | 'UPCOMING' | 'TODAY'>('TODAY');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('ALL');

  // Data
  const [reservationsData, setReservationsData] = useState<ReservationsOverviewDto | null>(null);
  const [tablesList, setTablesList] = useState<OwnerTableDto[]>([]);
  const [selectedReservationId, setSelectedReservationId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Modal states
  const [newReservationModalOpen, setNewReservationModalOpen] = useState(false);
  const [changeTableModalOpen, setChangeTableModalOpen] = useState(false);
  const [assignTableId, setAssignTableId] = useState('');

  // New Reservation Form State
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [resDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [resTime, setResTime] = useState('19:30');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const resRes = await fetchWithAuth<ReservationsOverviewDto>(
        `/v1/staff/reservations?date=${selectedDate}`
      );
      if (resRes) {
        setReservationsData(resRes);
        if (resRes.reservations.length > 0 && !selectedReservationId) {
          setSelectedReservationId(resRes.reservations[0].id);
        }
      }

      const tablesRes = await fetchWithAuth<OwnerTablesOverviewDto>('/v1/owner/tables');
      if (tablesRes?.tables) {
        setTablesList(tablesRes.tables);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load reservations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate]);

  useEffect(() => {
    setConfirmCancelId(null);
  }, [selectedReservationId]);

  const showToast = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const selectedReservation = useMemo(() => {
    if (!reservationsData?.reservations || !selectedReservationId) return null;
    return reservationsData.reservations.find((r) => r.id === selectedReservationId) || null;
  }, [reservationsData, selectedReservationId]);

  const filteredList = useMemo(() => {
    if (!reservationsData?.reservations) return [];
    const q = searchQuery.toLowerCase();
    return reservationsData.reservations.filter((r) => {
      const match =
        r.guestName.toLowerCase().includes(q) ||
        r.guestPhone.includes(q) ||
        r.reservationCode.toLowerCase().includes(q) ||
        (r.tableCode && r.tableCode.toLowerCase().includes(q));

      if (!match) return false;
      if (filterPill === 'UPCOMING') {
        return r.status === 'CONFIRMED' || r.status === 'PENDING';
      }
      return true;
    });
  }, [reservationsData, searchQuery, filterPill]);

  const totalGuests = useMemo(() => {
    if (!reservationsData?.reservations) return 0;
    return reservationsData.reservations.reduce((sum, r) => sum + r.partySize, 0);
  }, [reservationsData]);

  const sections = useMemo(() => {
    const s = new Set<string>();
    tablesList.forEach((t) => {
      if (t.section) s.add(t.section);
    });
    return Array.from(s);
  }, [tablesList]);

  const floorTables = useMemo(() => {
    if (selectedFloor === 'ALL') return tablesList;
    return tablesList.filter((t) => t.section === selectedFloor);
  }, [tablesList, selectedFloor]);

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || !guestPhone.trim()) {
      setError('Guest name and phone number are required');
      return;
    }
    try {
      setIsSubmitting(true);
      setError(null);
      const payload: CreateReservationRequestDto = {
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        partySize,
        reservationDate: resDate,
        startTime: resTime,
        tableId: selectedTableId || null,
        specialRequests: specialRequests.trim() || undefined,
        source: 'STAFF',
      };

      const res = await fetchWithAuth<TableReservationDto>('/v1/staff/reservations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res) {
        showToast(`Reservation ${res.reservationCode} created`);
        setNewReservationModalOpen(false);
        setGuestName('');
        setGuestPhone('');
        setPartySize(2);
        setSelectedTableId('');
        setSpecialRequests('');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create reservation');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkAsArrived = async () => {
    if (!selectedReservation) return;
    try {
      setError(null);
      const res = await fetchWithAuth<TableReservationDto>(
        `/v1/staff/reservations/${selectedReservation.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'SEATED',
            tableId: selectedReservation.tableId || undefined,
          }),
        }
      );
      if (res) {
        showToast(`${selectedReservation.guestName} marked as seated`);
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to mark as seated');
    }
  };

  const handleMarkAsCompleted = async () => {
    if (!selectedReservation) return;
    try {
      setError(null);
      const res = await fetchWithAuth<TableReservationDto>(
        `/v1/staff/reservations/${selectedReservation.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'COMPLETED' }),
        }
      );
      if (res) {
        showToast('Reservation completed and table cleared');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to complete reservation');
    }
  };

  const handleCancelBooking = async () => {
    if (!selectedReservation) return;
    try {
      setError(null);
      const res = await fetchWithAuth<TableReservationDto>(
        `/v1/staff/reservations/${selectedReservation.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'CANCELLED',
            cancellationReason: 'Cancelled by staff at front desk',
          }),
        }
      );
      if (res) {
        setConfirmCancelId(null);
        showToast('Reservation cancelled');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel reservation');
    }
  };

  const handleChangeTable = async () => {
    if (!selectedReservation || !assignTableId) return;
    try {
      setError(null);
      const res = await fetchWithAuth<TableReservationDto>(
        `/v1/staff/reservations/${selectedReservation.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ tableId: assignTableId }),
        }
      );
      if (res) {
        showToast(`Table updated to ${res.tableCode || 'selected table'}`);
        setChangeTableModalOpen(false);
        setAssignTableId('');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to change table');
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-[#161513]">Reservations</h1>
          <p className="mt-1 text-sm text-[#524F49]">
            Floor bookings, table assignments, and guest arrivals
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadData()}
            aria-label="Refresh reservations"
            title="Refresh"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => setNewReservationModalOpen(true)}
            className="flex h-9 items-center gap-2 rounded-lg bg-[#C84B1F] px-4 text-sm font-medium text-white transition-colors hover:bg-[#B03F17]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            New reservation
          </button>
        </div>
      </div>

      {/* Status Feedback */}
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

      {/* Stat Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
          <div className="text-xs text-[#7A756D]">Total bookings</div>
          <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
            {reservationsData?.summary.totalReservations ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
          <div className="text-xs text-[#7A756D]">Total guests</div>
          <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
            {totalGuests}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
          <div className="text-xs text-[#7A756D]">Confirmed</div>
          <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
            {reservationsData?.summary.confirmed ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
          <div className="text-xs text-[#7A756D]">Pending</div>
          <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
            {reservationsData?.summary.pending ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
          <div className="text-xs text-[#7A756D]">Cancelled</div>
          <div className="mt-1 text-2xl font-medium tabular-nums text-[#7A756D]">
            {reservationsData?.summary.cancelled ?? 0}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-white p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setFilterPill('TODAY')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              filterPill === 'TODAY'
                ? 'bg-white text-[#161513]'
                : 'text-[#524F49] hover:text-[#161513]'
            }`}
          >
            Today ({reservationsData?.reservations.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setFilterPill('UPCOMING')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              filterPill === 'UPCOMING'
                ? 'bg-white text-[#161513]'
                : 'text-[#524F49] hover:text-[#161513]'
            }`}
          >
            Upcoming
          </button>
          <button
            type="button"
            onClick={() => setFilterPill('ALL')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              filterPill === 'ALL'
                ? 'bg-white text-[#161513]'
                : 'text-[#524F49] hover:text-[#161513]'
            }`}
          >
            All bookings
          </button>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          aria-label="Filter by date"
          className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
        />
      </div>

      {/* Main 3-Column Workspace */}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Col 1: Booking Ledger */}
        <div className="min-w-0 space-y-3 lg:col-span-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]"
              strokeWidth={1.5}
            />
            <input
              type="text"
              placeholder="Search name, phone, or code"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-white pl-9 pr-3 text-sm text-[#161513] placeholder:text-[#7A756D] focus:border-[#C84B1F] focus:outline-none"
            />
          </div>

          <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
            {loading && !reservationsData ? (
              <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 text-center text-sm text-[#7A756D]">
                Loading reservations...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 text-center text-[#7A756D]">
                <CalendarIcon className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
                <p className="text-sm font-medium text-[#524F49]">No bookings found</p>
              </div>
            ) : (
              filteredList.map((r) => {
                const isSelected = selectedReservationId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedReservationId(r.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-[#C84B1F] bg-[#EFECE6]'
                        : 'border-[#E5E1D8] bg-white hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#161513]">
                        {r.guestName}
                      </span>
                      <StatusDotLabel status={r.status} />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-[#524F49]">
                      <span className="tabular-nums">
                        {r.startTime.slice(0, 5)} · {r.partySize} guests
                      </span>
                      {r.tableCode ? (
                        <span className="rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 py-0.5 font-mono-code text-[11px] font-medium tabular-nums text-[#161513]">
                          {r.tableCode}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#7A756D]">Unassigned</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Col 2: Floor Table Availability */}
        <div className="min-w-0 space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-[#161513]">
              <Armchair className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
              Floor tables
            </h2>

            <select
              value={selectedFloor}
              onChange={(e) => setSelectedFloor(e.target.value)}
              aria-label="Filter floor section"
              className="h-8 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs font-medium text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            >
              <option value="ALL">All sections</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid max-h-[500px] grid-cols-2 gap-2.5 overflow-y-auto">
            {floorTables.map((t) => {
              const isOccupied = t.status === 'OCCUPIED';
              const isReserved = t.status === 'RESERVED';
              return (
                <div
                  key={t.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    isOccupied
                      ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                      : isReserved
                      ? 'border-[#FDE68A] bg-[#FFFBEB]'
                      : 'border-[#E5E1D8] bg-[#F7F6F2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-code text-sm font-medium tabular-nums text-[#161513]">
                      {t.tableCode}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isOccupied
                          ? 'bg-[#16A34A]'
                          : isReserved
                          ? 'bg-[#D97706]'
                          : 'bg-[#7A756D]/40'
                      }`}
                    />
                  </div>
                  <div className="mt-1 text-xs text-[#524F49]">
                    <span className="tabular-nums">{t.capacity}</span> seats · {t.section || 'Main'}
                  </div>
                  <div className="mt-2 text-[11px] font-medium text-[#7A756D]">
                    {t.status.charAt(0) + t.status.slice(1).toLowerCase()}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-5 border-t border-[#E5E1D8] pt-3 text-xs text-[#524F49]">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Occupied
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7A756D]/40" /> Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Reserved
            </span>
          </div>
        </div>

        {/* Col 3: Reservation Details */}
        <div className="min-w-0 lg:col-span-4">
          {selectedReservation ? (
            <div className="space-y-5 rounded-xl border border-[#E5E1D8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
                <h2 className="text-sm font-medium text-[#161513]">Reservation details</h2>
                <StatusDotLabel status={selectedReservation.status} />
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFECE6] text-[#524F49]">
                    <Users className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#161513]">
                      {selectedReservation.guestName}
                    </div>
                    <div className="font-mono-code text-xs tabular-nums text-[#7A756D]">
                      {selectedReservation.reservationCode}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[#524F49]">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFECE6] text-[#524F49]">
                    <Phone className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <span className="font-mono-code text-xs tabular-nums text-[#161513]">
                    {selectedReservation.guestPhone}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[#524F49]">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFECE6] text-[#524F49]">
                    <Clock className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <span className="text-xs tabular-nums text-[#161513]">
                    {selectedReservation.reservationDate} · {selectedReservation.startTime.slice(0, 5)} –{' '}
                    {selectedReservation.endTime.slice(0, 5)}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[#524F49]">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFECE6] text-[#524F49]">
                    <Armchair className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <span className="text-xs text-[#524F49]">
                    Table{' '}
                    <span className="font-mono-code font-medium text-[#161513]">
                      {selectedReservation.tableCode || 'Unassigned'}
                    </span>{' '}
                    · <span className="tabular-nums">{selectedReservation.partySize}</span> guests
                  </span>
                </div>

                {selectedReservation.specialRequests && (
                  <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-xs text-[#524F49]">
                    {selectedReservation.specialRequests}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="space-y-2 border-t border-[#E5E1D8] pt-4">
                {selectedReservation.status === 'SEATED' ? (
                  <button
                    type="button"
                    onClick={handleMarkAsCompleted}
                    className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#161513] text-xs font-medium text-white transition-colors hover:bg-[#2C2A27]"
                  >
                    <Check className="h-4 w-4" strokeWidth={1.5} />
                    Mark completed &amp; clear table
                  </button>
                ) : selectedReservation.status === 'CONFIRMED' ||
                  selectedReservation.status === 'PENDING' ? (
                  <button
                    type="button"
                    onClick={handleMarkAsArrived}
                    className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#C84B1F] text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
                  >
                    <UserCheck className="h-4 w-4" strokeWidth={1.5} />
                    Mark arrived &amp; seated
                  </button>
                ) : (
                  <div className="py-1 text-center text-xs text-[#7A756D]">
                    Reservation {selectedReservation.status.toLowerCase()}
                  </div>
                )}

                {selectedReservation.status !== 'COMPLETED' &&
                  selectedReservation.status !== 'CANCELLED' && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setChangeTableModalOpen(true)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                      >
                        <Armchair className="h-4 w-4 text-[#524F49]" strokeWidth={1.5} />
                        Change table
                      </button>

                      {confirmCancelId === selectedReservation.id ? (
                        <button
                          type="button"
                          onClick={handleCancelBooking}
                          className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] text-xs font-medium text-white transition-colors hover:bg-[#B91C1C]"
                        >
                          Confirm cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(selectedReservation.id)}
                          className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
                        >
                          <XCircle className="h-4 w-4" strokeWidth={1.5} />
                          Cancel booking
                        </button>
                      )}
                    </div>
                  )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 text-center text-[#7A756D]">
              <Users className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
              <p className="text-sm text-[#524F49]">Select a reservation to view details</p>
            </div>
          )}
        </div>
      </div>

      {/* New Reservation Modal */}
      {newReservationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161513]/45 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
              <h3 className="text-base font-medium text-[#161513]">New table reservation</h3>
              <button
                type="button"
                onClick={() => setNewReservationModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7A756D] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleCreateReservation} className="space-y-4 text-sm">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                  Guest name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Rohan Mehta"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                  Phone number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Party size *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Time slot *
                  </label>
                  <input
                    type="time"
                    required
                    value={resTime}
                    onChange={(e) => setResTime(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                  Assign table
                </label>
                <select
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                >
                  <option value="">Assign on arrival</option>
                  {tablesList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.tableCode} ({t.capacity} seats · {t.section})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                  Special requests
                </label>
                <textarea
                  rows={2}
                  placeholder="Window seat or birthday note"
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E5E1D8] pt-4">
                <button
                  type="button"
                  onClick={() => setNewReservationModalOpen(false)}
                  className="h-9 rounded-lg border border-[#E5E1D8] bg-white px-4 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#EFECE6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-9 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Confirm reservation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Table Modal */}
      {changeTableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161513]/45 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
            <h3 className="text-base font-medium text-[#161513]">Change assigned table</h3>
            <p className="text-xs text-[#524F49]">
              Select a table for {selectedReservation?.guestName}
            </p>

            <select
              value={assignTableId}
              onChange={(e) => setAssignTableId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            >
              <option value="">Select table</option>
              {tablesList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tableCode} ({t.capacity} seats · {t.section})
                </option>
              ))}
            </select>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setChangeTableModalOpen(false)}
                className="h-9 rounded-lg border border-[#E5E1D8] bg-white px-3 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#EFECE6]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleChangeTable}
                className="h-9 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
              >
                Save table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
