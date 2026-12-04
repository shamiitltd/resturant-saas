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
  UserCheck,
  RotateCw,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  TableReservationDto,
  TableWaitlistDto,
  ReservationsOverviewDto,
  WaitlistOverviewDto,
  OwnerTablesOverviewDto,
  OwnerTableDto,
  CreateReservationRequestDto,
  CreateWaitlistRequestDto,
} from '@restaurant-saas/contracts';

type ActiveTab = 'reservations' | 'calendar' | 'waitlist';

const STATUS_META: Record<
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
  WAITING: {
    label: 'Waiting',
    dotClass: 'bg-[#D97706]',
    textClass: 'text-[#92400E]',
  },
  NOTIFIED: {
    label: 'Notified',
    dotClass: 'bg-[#C84B1F]',
    textClass: 'text-[#9A3412]',
  },
};

function StatusDotLabel({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? {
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

export default function OwnerReservationsPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('reservations');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter & Date states
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Data states
  const [reservationsData, setReservationsData] = useState<ReservationsOverviewDto | null>(null);
  const [waitlistData, setWaitlistData] = useState<WaitlistOverviewDto | null>(null);
  const [tablesList, setTablesList] = useState<OwnerTableDto[]>([]);

  // Form states for New Reservation
  const [resGuestName, setResGuestName] = useState('');
  const [resGuestPhone, setResGuestPhone] = useState('');
  const [resGuestEmail, setResGuestEmail] = useState('');
  const [resPartySize, setResPartySize] = useState(2);
  const [resDate, setResDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [resStartTime, setResStartTime] = useState('19:00');
  const [resTableId, setResTableId] = useState('');
  const [resOccasion, setResOccasion] = useState('');
  const [resNotes, setResNotes] = useState('');
  const [isSubmittingRes, setIsSubmittingRes] = useState(false);

  // Form states for Add Waitlist
  const [wlGuestName, setWlGuestName] = useState('');
  const [wlGuestPhone, setWlGuestPhone] = useState('');
  const [wlPartySize, setWlPartySize] = useState(2);
  const [wlSectionPref, setWlSectionPref] = useState('ANY');
  const [wlWaitMinutes, setWlWaitMinutes] = useState(15);
  const [wlNotes, setWlNotes] = useState('');
  const [isSubmittingWl, setIsSubmittingWl] = useState(false);

  // Quick action table modal
  const [actionWaitlistId, setActionWaitlistId] = useState<string | null>(null);
  const [assignTableModalOpen, setAssignTableModalOpen] = useState(false);
  const [selectedTableForAssignment, setSelectedTableForAssignment] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const resRes = await fetchWithAuth<ReservationsOverviewDto>(
        `/v1/owner/reservations?date=${selectedDate}`
      );
      if (resRes) {
        setReservationsData(resRes);
      }

      const wlRes = await fetchWithAuth<WaitlistOverviewDto>('/v1/owner/waitlist');
      if (wlRes) {
        setWaitlistData(wlRes);
      }

      const tablesRes = await fetchWithAuth<OwnerTablesOverviewDto>('/v1/owner/tables');
      if (tablesRes?.tables) {
        setTablesList(tablesRes.tables);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load reservations and waitlist');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate]);

  const showNotification = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resGuestName.trim() || !resGuestPhone.trim()) {
      setError('Guest name and phone number are required');
      return;
    }
    try {
      setIsSubmittingRes(true);
      setError(null);
      const payload: CreateReservationRequestDto = {
        guestName: resGuestName.trim(),
        guestPhone: resGuestPhone.trim(),
        guestEmail: resGuestEmail.trim() || undefined,
        partySize: resPartySize,
        reservationDate: resDate,
        startTime: resStartTime,
        tableId: resTableId || null,
        occasion: resOccasion || undefined,
        notes: resNotes || undefined,
        source: 'STAFF',
      };

      const res = await fetchWithAuth<TableReservationDto>('/v1/owner/reservations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res) {
        showNotification(`Reservation ${res.reservationCode} created for ${res.guestName}`);
        setResGuestName('');
        setResGuestPhone('');
        setResGuestEmail('');
        setResPartySize(2);
        setResTableId('');
        setResOccasion('');
        setResNotes('');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create reservation');
    } finally {
      setIsSubmittingRes(false);
    }
  };

  const handleAddWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wlGuestName.trim() || !wlGuestPhone.trim()) {
      setError('Guest name and phone number are required for waitlist');
      return;
    }
    try {
      setIsSubmittingWl(true);
      setError(null);
      const payload: CreateWaitlistRequestDto = {
        guestName: wlGuestName.trim(),
        guestPhone: wlGuestPhone.trim(),
        partySize: wlPartySize,
        sectionPreference: wlSectionPref,
        estimatedWaitMinutes: wlWaitMinutes,
        notes: wlNotes || undefined,
      };

      const res = await fetchWithAuth<TableWaitlistDto>('/v1/owner/waitlist', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res) {
        showNotification(`${res.guestName} added to waitlist (Queue #${res.queueNumber})`);
        setWlGuestName('');
        setWlGuestPhone('');
        setWlPartySize(2);
        setWlNotes('');
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to add guest to waitlist');
    } finally {
      setIsSubmittingWl(false);
    }
  };

  const handleUpdateReservationStatus = async (
    id: string,
    status: 'SEATED' | 'CANCELLED' | 'NO_SHOW' | 'CONFIRMED' | 'COMPLETED',
    tableId?: string
  ) => {
    try {
      setError(null);
      const res = await fetchWithAuth<TableReservationDto>(`/v1/owner/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, tableId }),
      });
      if (res) {
        showNotification(`Reservation updated to ${status.toLowerCase()}`);
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to update reservation');
    }
  };

  const handleUpdateWaitlistStatus = async (
    id: string,
    status: 'WAITING' | 'NOTIFIED' | 'SEATED' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED',
    tableId?: string
  ) => {
    try {
      setError(null);
      const res = await fetchWithAuth<TableWaitlistDto>(`/v1/owner/waitlist/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, assignedTableId: tableId }),
      });
      if (res) {
        showNotification(`Waitlist guest updated to ${status.toLowerCase()}`);
        loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to update waitlist guest');
    }
  };

  const handleSeatNextGuest = () => {
    const nextInQueue = waitlistData?.waitlist.find((w) => w.status === 'WAITING');
    if (!nextInQueue) {
      setError('No waiting guests in queue');
      return;
    }
    setActionWaitlistId(nextInQueue.id);
    setAssignTableModalOpen(true);
  };

  const filteredReservations = useMemo(() => {
    if (!reservationsData?.reservations) return [];
    const q = searchQuery.toLowerCase();
    return reservationsData.reservations.filter((r) => {
      const matchesSearch =
        r.guestName.toLowerCase().includes(q) ||
        r.guestPhone.includes(searchQuery) ||
        r.reservationCode.toLowerCase().includes(q) ||
        (r.tableCode && r.tableCode.toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [reservationsData, searchQuery, statusFilter]);

  const availableTables = useMemo(() => {
    return tablesList.filter((t) => t.status === 'AVAILABLE');
  }, [tablesList]);

  const sections = useMemo(() => {
    const s = new Set<string>();
    tablesList.forEach((t) => {
      if (t.section) s.add(t.section);
    });
    return Array.from(s);
  }, [tablesList]);

  const occupancyPercent = useMemo(() => {
    if (tablesList.length === 0) return 0;
    const active = tablesList.filter(
      (t) => t.status === 'OCCUPIED' || t.status === 'RESERVED'
    ).length;
    return Math.round((active / tablesList.length) * 100);
  }, [tablesList]);

  return (
    <div className="min-w-0 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-[#161513]">
            Reservations &amp; waitlist
          </h1>
          <p className="mt-1 text-sm text-[#524F49]">
            Table bookings, timeline availability, and walk-in guest queue
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadData()}
            aria-label="Refresh reservations and waitlist"
            title="Refresh"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reservations')}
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

      {/* Sub-navigation Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('reservations')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'reservations'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <CalendarIcon className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Reservations list
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'calendar'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <Clock className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Booking timeline
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('waitlist')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'waitlist'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <Users className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Waitlist &amp; walk-ins
          {waitlistData?.summary.totalWaiting ? (
            <span className="rounded-md bg-[#EFECE6] px-1.5 py-0.5 font-mono-code text-[11px] tabular-nums text-[#C84B1F]">
              {waitlistData.summary.totalWaiting}
            </span>
          ) : null}
        </button>
      </div>

      {/* Stat Strip */}
      {activeTab === 'waitlist' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">In waitlist</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {waitlistData?.summary.totalWaiting ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Notified</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {waitlistData?.summary.notified ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Seated today</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {waitlistData?.summary.seatedToday ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Avg wait</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {waitlistData?.summary.avgWaitMinutes ?? 15}{' '}
              <span className="text-xs font-normal text-[#7A756D]">min</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Available tables</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {availableTables.length}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Est. next wait</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {(waitlistData?.summary.totalWaiting ?? 0) * 10 || 15}{' '}
              <span className="text-xs font-normal text-[#7A756D]">min</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Total bookings</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {reservationsData?.summary.totalReservations ?? 0}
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
            <div className="text-xs text-[#7A756D]">Seated</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {reservationsData?.summary.seated ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Cancelled / No show</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#7A756D]">
              {(reservationsData?.summary.cancelled ?? 0) +
                (reservationsData?.summary.noShow ?? 0)}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-4">
            <div className="text-xs text-[#7A756D]">Occupancy</div>
            <div className="mt-1 text-2xl font-medium tabular-nums text-[#161513]">
              {occupancyPercent}%
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Reservations List */}
      {activeTab === 'reservations' && (
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Reservations Table */}
          <div className="min-w-0 space-y-4 xl:col-span-8">
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-white p-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Reservation date"
                  className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
                  className="h-9 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] px-3 text-xs font-medium text-[#161513] transition-colors hover:bg-[#E5E1D8]"
                >
                  Today
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-60">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A756D]"
                    strokeWidth={1.5}
                  />
                  <input
                    type="text"
                    placeholder="Search guest, phone, table"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] pl-9 pr-3 text-sm text-[#161513] placeholder:text-[#7A756D] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                >
                  <option value="ALL">All status</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PENDING">Pending</option>
                  <option value="SEATED">Seated</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="NO_SHOW">No show</option>
                </select>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-[#E5E1D8] bg-white">
              <div className="flex items-center justify-between border-b border-[#E5E1D8] px-4 py-3">
                <h2 className="text-sm font-medium text-[#161513]">
                  Bookings for <span className="tabular-nums">{selectedDate}</span> (
                  <span className="tabular-nums">{filteredReservations.length}</span>)
                </h2>
                <span className="text-xs text-[#7A756D]">Live operational list</span>
              </div>

              {loading && !reservationsData ? (
                <div className="p-10 text-center text-sm text-[#7A756D]">
                  Loading reservations...
                </div>
              ) : filteredReservations.length === 0 ? (
                <div className="p-12 text-center text-[#7A756D]">
                  <CalendarIcon className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
                  <p className="text-sm font-medium text-[#524F49]">
                    No reservations found for this date
                  </p>
                  <p className="mt-1 text-xs text-[#7A756D]">
                    Create a booking on the right or pick another date
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E1D8] bg-[#F7F6F2] text-xs font-medium text-[#524F49]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Guest</th>
                        <th className="px-4 py-3 font-medium">Phone</th>
                        <th className="px-4 py-3 font-medium">Party</th>
                        <th className="px-4 py-3 font-medium">Table</th>
                        <th className="px-4 py-3 font-medium">Time</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E1D8]">
                      {filteredReservations.map((r) => (
                        <tr key={r.id} className="transition-colors hover:bg-[#F7F6F2]">
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#161513]">{r.guestName}</div>
                            <div className="font-mono-code text-xs tabular-nums text-[#7A756D]">
                              {r.reservationCode}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono-code text-xs tabular-nums text-[#524F49]">
                            {r.guestPhone}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-[#161513]">
                            {r.partySize}
                          </td>
                          <td className="px-4 py-3">
                            {r.tableCode ? (
                              <span className="rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 py-0.5 font-mono-code text-xs font-medium tabular-nums text-[#161513]">
                                {r.tableCode}
                              </span>
                            ) : (
                              <span className="text-xs text-[#7A756D]">Unassigned</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-[#524F49]">
                            {r.startTime.slice(0, 5)} – {r.endTime.slice(0, 5)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusDotLabel status={r.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {r.status === 'SEATED' ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateReservationStatus(r.id, 'COMPLETED')}
                                  className="h-7 rounded-md bg-[#161513] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#2C2A27]"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateReservationStatus(r.id, 'CANCELLED')}
                                  className="h-7 rounded-md border border-[#E5E1D8] bg-white px-2.5 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : r.status !== 'COMPLETED' && r.status !== 'CANCELLED' ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateReservationStatus(
                                      r.id,
                                      'SEATED',
                                      r.tableId || undefined
                                    )
                                  }
                                  className="h-7 rounded-md bg-[#C84B1F] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
                                >
                                  Seat
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateReservationStatus(r.id, 'CANCELLED')}
                                  className="h-7 rounded-md border border-[#E5E1D8] bg-white px-2.5 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[#7A756D]">Done</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right: New Reservation Form */}
          <div className="min-w-0 xl:col-span-4">
            <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
              <div className="border-b border-[#E5E1D8] pb-3">
                <h2 className="text-base font-medium text-[#161513]">New reservation</h2>
                <p className="mt-0.5 text-xs text-[#7A756D]">Record direct guest booking</p>
              </div>

              <form onSubmit={handleCreateReservation} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Guest name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Aman Gupta"
                    value={resGuestName}
                    onChange={(e) => setResGuestName(e.target.value)}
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
                    value={resGuestPhone}
                    onChange={(e) => setResGuestPhone(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Party size *
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setResPartySize((p) => Math.max(1, p - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-sm font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums text-[#161513]">
                      {resPartySize}
                    </span>
                    <button
                      type="button"
                      onClick={() => setResPartySize((p) => Math.min(40, p + 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-sm font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      +
                    </button>
                    <span className="ml-auto text-xs text-[#7A756D]">Guests</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={resDate}
                      onChange={(e) => setResDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                      Time slot *
                    </label>
                    <input
                      type="time"
                      required
                      value={resStartTime}
                      onChange={(e) => setResStartTime(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Assign table
                  </label>
                  <select
                    value={resTableId}
                    onChange={(e) => setResTableId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  >
                    <option value="">Assign on arrival</option>
                    {tablesList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableCode} — {t.label} ({t.capacity} seats · {t.section})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Occasion
                  </label>
                  <select
                    value={resOccasion}
                    onChange={(e) => setResOccasion(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  >
                    <option value="">Regular dining</option>
                    <option value="Birthday">Birthday</option>
                    <option value="Anniversary">Anniversary</option>
                    <option value="Business Meeting">Business Meeting</option>
                    <option value="Romantic Date">Romantic Date</option>
                    <option value="Family Gathering">Family Gathering</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Special requests
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Window seat or high chair"
                    value={resNotes}
                    onChange={(e) => setResNotes(e.target.value)}
                    className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingRes}
                  className="flex h-9 w-full items-center justify-center rounded-lg bg-[#C84B1F] text-sm font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
                >
                  {isSubmittingRes ? 'Creating...' : 'Create reservation'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Calendar & Timeline View */}
      {activeTab === 'calendar' && (
        <div className="space-y-5 rounded-xl border border-[#E5E1D8] bg-white p-5">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-medium text-[#161513]">
                Booking timeline — <span className="tabular-nums">{selectedDate}</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#7A756D]">
                Table schedule across service hours
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Timeline date"
                className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
              />
              <div className="flex items-center gap-4 text-xs text-[#524F49]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Confirmed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#C84B1F]" /> Seated
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Pending
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[700px] space-y-1">
              <div className="grid grid-cols-12 border-b border-[#E5E1D8] pb-2 font-mono-code text-xs tabular-nums text-[#7A756D]">
                <div className="col-span-2 font-sans font-medium text-[#524F49]">Table</div>
                <div>12:00</div>
                <div>13:00</div>
                <div>14:00</div>
                <div>15:00</div>
                <div>16:00</div>
                <div>17:00</div>
                <div>18:00</div>
                <div>19:00</div>
                <div>20:00</div>
                <div>21:00</div>
              </div>

              {tablesList.map((t) => {
                const tableReservations =
                  reservationsData?.reservations.filter((r) => r.tableId === t.id) || [];

                return (
                  <div
                    key={t.id}
                    className="grid grid-cols-12 items-center border-b border-[#E5E1D8] py-2.5 last:border-b-0"
                  >
                    <div className="col-span-2 flex items-center gap-2 text-xs">
                      <span className="rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2 py-0.5 font-mono-code font-medium tabular-nums text-[#161513]">
                        {t.tableCode}
                      </span>
                      <span className="tabular-nums text-[#7A756D]">{t.capacity}p</span>
                    </div>

                    <div className="col-span-10 flex h-9 items-center gap-2 overflow-hidden rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-2">
                      {tableReservations.map((res) => (
                        <div
                          key={res.id}
                          className="flex h-7 items-center gap-1.5 truncate rounded-md border border-[#E5E1D8] bg-white px-2.5 text-xs font-medium text-[#161513]"
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              res.status === 'SEATED'
                                ? 'bg-[#C84B1F]'
                                : res.status === 'PENDING'
                                ? 'bg-[#D97706]'
                                : 'bg-[#16A34A]'
                            }`}
                          />
                          <span className="truncate tabular-nums">
                            {res.guestName} ({res.partySize}p) · {res.startTime.slice(0, 5)}
                          </span>
                        </div>
                      ))}
                      {tableReservations.length === 0 && (
                        <span className="text-xs text-[#7A756D]">Available all day</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Waitlist View */}
      {activeTab === 'waitlist' && (
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Queue List & Floor Plan Snapshot */}
          <div className="min-w-0 space-y-6 xl:col-span-8">
            <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
                <div>
                  <h2 className="text-base font-medium text-[#161513]">Waitlist queue</h2>
                  <p className="mt-0.5 text-xs text-[#7A756D]">Walk-ins and waiting guests</p>
                </div>

                <button
                  type="button"
                  onClick={handleSeatNextGuest}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-[#C84B1F] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
                >
                  <UserCheck className="h-4 w-4" strokeWidth={1.5} />
                  Seat next guest
                </button>
              </div>

              {!waitlistData?.waitlist || waitlistData.waitlist.length === 0 ? (
                <div className="p-10 text-center text-[#7A756D]">
                  <Users className="mx-auto mb-2 h-5 w-5" strokeWidth={1.5} />
                  <p className="text-sm text-[#524F49]">Waitlist queue is clear</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {waitlistData.waitlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-[#F7F6F2] p-4 transition-colors hover:bg-white sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white font-mono-code text-xs font-medium tabular-nums text-[#161513]">
                          #{w.queueNumber}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-sm font-medium text-[#161513]">
                            <span>{w.guestName}</span>
                            <span className="text-xs font-normal tabular-nums text-[#524F49]">
                              · {w.partySize} guests
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[#7A756D]">
                            <span className="font-mono-code tabular-nums">{w.guestPhone}</span>
                            <span>Area: {w.sectionPreference}</span>
                            {w.assignedTableCode && (
                              <span className="font-mono-code font-medium text-[#166534]">
                                Table {w.assignedTableCode}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-md border border-[#E5E1D8] bg-white px-2.5 py-1 font-mono-code text-xs tabular-nums text-[#524F49]">
                          ~{w.estimatedWaitMinutes} min
                        </span>

                        {w.status === 'WAITING' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateWaitlistStatus(w.id, 'NOTIFIED')}
                            className="h-8 rounded-lg border border-[#E5E1D8] bg-white px-3 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                          >
                            Notify
                          </button>
                        )}

                        {w.status !== 'SEATED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionWaitlistId(w.id);
                              setAssignTableModalOpen(true);
                            }}
                            className="h-8 rounded-lg bg-[#C84B1F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
                          >
                            Seat
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleUpdateWaitlistStatus(w.id, 'CANCELLED')}
                          aria-label="Remove from waitlist"
                          title="Remove from waitlist"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7A756D] transition-colors hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                        >
                          <XCircle className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Floor Availability Snapshot */}
            <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
                <h2 className="text-base font-medium text-[#161513]">Floor availability</h2>
                <span className="text-xs text-[#7A756D]">Instant seat matching</span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {tablesList.map((t) => {
                  const isAvailable = t.status === 'AVAILABLE';
                  const isOccupied = t.status === 'OCCUPIED';
                  return (
                    <div
                      key={t.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        isAvailable
                          ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                          : isOccupied
                          ? 'border-[#E5E1D8] bg-[#EFECE6]'
                          : 'border-[#FDE68A] bg-[#FFFBEB]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-code text-sm font-medium tabular-nums text-[#161513]">
                          {t.tableCode}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isAvailable
                              ? 'bg-[#16A34A]'
                              : isOccupied
                              ? 'bg-[#7A756D]'
                              : 'bg-[#D97706]'
                          }`}
                        />
                      </div>
                      <div className="mt-1 text-xs text-[#524F49]">
                        <span className="tabular-nums">{t.capacity}</span> seats ·{' '}
                        {t.section || 'Main'}
                      </div>
                      <div className="mt-2 text-[11px] font-medium text-[#7A756D]">
                        {t.status.charAt(0) + t.status.slice(1).toLowerCase()}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Add Walk-in Guest Form */}
          <div className="min-w-0 xl:col-span-4">
            <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
              <div className="border-b border-[#E5E1D8] pb-3">
                <h2 className="text-base font-medium text-[#161513]">Add walk-in guest</h2>
                <p className="mt-0.5 text-xs text-[#7A756D]">Enqueue walk-in dining party</p>
              </div>

              <form onSubmit={handleAddWaitlist} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Guest name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Rahul Sharma"
                    value={wlGuestName}
                    onChange={(e) => setWlGuestName(e.target.value)}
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
                    value={wlGuestPhone}
                    onChange={(e) => setWlGuestPhone(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Party size *
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setWlPartySize((p) => Math.max(1, p - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-sm font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums text-[#161513]">
                      {wlPartySize}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWlPartySize((p) => Math.min(40, p + 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-sm font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      +
                    </button>
                    <span className="ml-auto text-xs text-[#7A756D]">Guests</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Area preference
                  </label>
                  <select
                    value={wlSectionPref}
                    onChange={(e) => setWlSectionPref(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  >
                    <option value="ANY">Any available section</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Estimated wait (minutes)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={wlWaitMinutes}
                    onChange={(e) => setWlWaitMinutes(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="High table or patio preference"
                    value={wlNotes}
                    onChange={(e) => setWlNotes(e.target.value)}
                    className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingWl}
                  className="flex h-9 w-full items-center justify-center rounded-lg bg-[#C84B1F] text-sm font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
                >
                  {isSubmittingWl ? 'Adding...' : 'Add to waitlist'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Assign Table Modal */}
      {assignTableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161513]/45 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-6">
            <h3 className="text-base font-medium text-[#161513]">Seat guest at table</h3>
            <p className="text-xs text-[#524F49]">
              Select an available table to seat this guest
            </p>

            <select
              value={selectedTableForAssignment}
              onChange={(e) => setSelectedTableForAssignment(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            >
              <option value="">Select table</option>
              {tablesList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tableCode} ({t.capacity} seats · {t.section}) — {t.status}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAssignTableModalOpen(false);
                  setActionWaitlistId(null);
                  setSelectedTableForAssignment('');
                }}
                className="h-9 rounded-lg border border-[#E5E1D8] bg-white px-4 text-xs font-medium text-[#524F49] transition-colors hover:bg-[#EFECE6]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (actionWaitlistId) {
                    handleUpdateWaitlistStatus(
                      actionWaitlistId,
                      'SEATED',
                      selectedTableForAssignment || undefined
                    );
                  }
                  setAssignTableModalOpen(false);
                  setActionWaitlistId(null);
                  setSelectedTableForAssignment('');
                }}
                className="h-9 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
              >
                Confirm seating
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
