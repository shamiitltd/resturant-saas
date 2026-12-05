'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  GitFork,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  Plus,
  Link2,
  BarChart2,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  AuthMeResponseDto,
  ExternalChannelConnectionDto,
  ExternalOrdersReportDto,
  ExternalFoodProvider,
} from '@restaurant-saas/contracts';

const PROVIDERS: Array<{ code: ExternalFoodProvider; name: string; description: string }> = [
  {
    code: 'ZOMATO',
    name: 'Zomato',
    description: 'Direct POS or aggregator webhook for Zomato delivery and pickup orders',
  },
  {
    code: 'SWIGGY',
    name: 'Swiggy',
    description: 'Swiggy partner order intake, KOT routing, and status synchronization',
  },
  {
    code: 'UBER_EATS',
    name: 'Uber Eats',
    description: 'Uber Eats marketplace connector with outlet mapping and ETA sync',
  },
  {
    code: 'AGGREGATOR_SANDBOX',
    name: 'Aggregator Sandbox',
    description: 'Built-in sandbox channel for testing signed webhooks and KDS routing',
  },
];

function formatMinor(minor: number, currency = 'INR') {
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  return `${symbol}${(minor / 100).toFixed(2)}`;
}

export default function OwnerIntegrationsPage() {
  const [connections, setConnections] = useState<ExternalChannelConnectionDto[]>([]);
  const [report, setReport] = useState<ExternalOrdersReportDto | null>(null);
  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Connect / Map Outlet form
  const [selectedProvider, setSelectedProvider] = useState<ExternalFoodProvider>('ZOMATO');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [autoAccept, setAutoAccept] = useState(false);
  const [outletIdInput, setOutletIdInput] = useState('');
  const [outletNameInput, setOutletNameInput] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');

  // Report date range
  const [fromDate, setFromDate] = useState(() =>
    new Date(Date.now() - 30 * 86400_000).toISOString().split('T')[0]
  );
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);

  const showToast = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [profile, conns, rep] = await Promise.all([
        fetchWithAuth<AuthMeResponseDto>('/v1/auth/me'),
        fetchWithAuth<ExternalChannelConnectionDto[]>('/v1/owner/integrations/food-delivery'),
        fetchWithAuth<ExternalOrdersReportDto>(
          `/v1/owner/reports/external-orders?from=${fromDate}&to=${toDate}`
        ),
      ]);

      const locs = profile.memberships[0]?.locations || [];
      setLocations(locs.map((l) => ({ id: l.id, name: l.name })));
      if (locs.length > 0 && !selectedLocationId) {
        setSelectedLocationId(locs[0].id);
      }

      setConnections(conns || []);
      setReport(rep || null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load food-delivery integrations');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, selectedLocationId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleConnectProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(`/v1/owner/integrations/food-delivery/${selectedProvider}/connect`, {
        method: 'POST',
        body: JSON.stringify({
          displayName: PROVIDERS.find((p) => p.code === selectedProvider)?.name,
          webhookSecret: webhookSecret.trim() || undefined,
          autoAcceptEnabled: autoAccept,
        }),
      });
      setWebhookSecret('');
      showToast(`${selectedProvider} connection saved`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to save provider connection');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMapOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outletIdInput.trim() || !selectedLocationId) {
      setError('Provider outlet ID and branch location are required');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await fetchWithAuth(
        `/v1/owner/integrations/food-delivery/outlets/${encodeURIComponent(
          outletIdInput.trim()
        )}/mapping`,
        {
          method: 'PUT',
          body: JSON.stringify({
            provider: selectedProvider,
            locationId: selectedLocationId,
            providerOutletName: outletNameInput.trim() || undefined,
            mappingStatus: 'ACTIVE',
          }),
        }
      );
      setOutletIdInput('');
      setOutletNameInput('');
      showToast('Outlet mapped to branch location');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to map provider outlet');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-[#161513]">Food-delivery integrations</h1>
          <p className="mt-1 text-sm text-[#524F49]">
            Connect marketplace channels, map branch outlets, and reconcile settlements
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAll()}
          aria-label="Refresh integrations"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-white text-[#524F49] transition-colors hover:bg-[#EFECE6] hover:text-[#161513]"
        >
          <RotateCw className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Feedback */}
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

      {/* Provider Health Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {PROVIDERS.map((p) => {
          const conn = connections.find((c) => c.provider === p.code);
          const isConnected = conn?.status === 'CONNECTED';
          return (
            <div
              key={p.code}
              className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5E1D8] bg-white p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitFork className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
                    <h2 className="text-base font-medium text-[#161513]">{p.name}</h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      isConnected ? 'text-[#166534]' : 'text-[#7A756D]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isConnected ? 'bg-[#16A34A]' : 'bg-[#7A756D]/50'
                      }`}
                    />
                    {conn ? conn.status.charAt(0) + conn.status.slice(1).toLowerCase() : 'Not connected'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#524F49]">{p.description}</p>
              </div>

              {conn && (
                <div className="space-y-2 border-t border-[#E5E1D8] pt-3 text-xs text-[#524F49]">
                  <div className="flex items-center justify-between">
                    <span>Mapped outlets</span>
                    <span className="font-mono-code font-medium tabular-nums text-[#161513]">
                      {conn.outlets.length}
                    </span>
                  </div>
                  {conn.outlets.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 py-1.5"
                    >
                      <span className="font-mono-code text-[#161513]">{o.providerOutletId}</span>
                      <span className="text-[#524F49]">{o.locationName || o.locationId}</span>
                    </div>
                  ))}
                  {conn.lastEventAt && (
                    <div className="text-[11px] text-[#7A756D]">
                      Last event: {new Date(conn.lastEventAt).toLocaleString()}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Connect Provider & Map Outlet Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleConnectProvider}
          className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5"
        >
          <div className="border-b border-[#E5E1D8] pb-3">
            <h2 className="text-base font-medium text-[#161513]">Configure channel</h2>
            <p className="mt-0.5 text-xs text-[#7A756D]">
              Enable provider adapter and webhook signature verification
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#524F49]">Provider</label>
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value as ExternalFoodProvider)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            >
              {PROVIDERS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
              Webhook HMAC secret (optional for sandbox)
            </label>
            <input
              type="password"
              placeholder="Enter provider signing secret"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#524F49]">
            <input
              type="checkbox"
              checked={autoAccept}
              onChange={(e) => setAutoAccept(e.target.checked)}
              className="h-4 w-4 rounded border-[#E5E1D8]"
            />
            Allow auto-accept policy where supported by marketplace
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#C84B1F] text-sm font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Save connection
          </button>
        </form>

        <form
          onSubmit={handleMapOutlet}
          className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5"
        >
          <div className="border-b border-[#E5E1D8] pb-3">
            <h2 className="text-base font-medium text-[#161513]">Map provider outlet</h2>
            <p className="mt-0.5 text-xs text-[#7A756D]">
              Route inbound marketplace orders to the correct branch
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
              Provider outlet ID *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. ZOM-OUTLET-101"
              value={outletIdInput}
              onChange={(e) => setOutletIdInput(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm font-mono-code text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
              Outlet label (optional)
            </label>
            <input
              type="text"
              placeholder="Indiranagar Flagship"
              value={outletNameInput}
              onChange={(e) => setOutletNameInput(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
              Target branch location *
            </label>
            <select
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#161513] text-sm font-medium text-white transition-colors hover:bg-[#2C2A27] disabled:opacity-50"
          >
            <Link2 className="h-4 w-4" strokeWidth={1.5} />
            Map outlet to branch
          </button>
        </form>
      </div>

      {/* Separate Marketplace Settlement Report (FR-EXT-10) */}
      <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5">
        <div className="flex flex-col justify-between gap-3 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
            <div>
              <h2 className="text-base font-medium text-[#161513]">
                Marketplace settlement report
              </h2>
              <p className="text-xs text-[#7A756D]">
                Kept separate from dine-in UPI/cash billing totals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Report start date"
              className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513]"
            />
            <span className="text-xs text-[#7A756D]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Report end date"
              className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium tabular-nums text-[#161513]"
            />
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5">
            <div className="text-xs text-[#7A756D]">External orders</div>
            <div className="mt-1 text-xl font-medium tabular-nums text-[#161513]">
              {report?.totalOrders ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5">
            <div className="text-xs text-[#7A756D]">Gross sales</div>
            <div className="mt-1 font-mono-code text-xl font-medium tabular-nums text-[#161513]">
              {formatMinor(report?.totalGrossMinor ?? 0, report?.currency)}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5">
            <div className="text-xs text-[#7A756D]">Provider commission</div>
            <div className="mt-1 font-mono-code text-xl font-medium tabular-nums text-[#991B1B]">
              -{formatMinor(report?.totalCommissionMinor ?? 0, report?.currency)}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3.5">
            <div className="text-xs text-[#7A756D]">Net settlement</div>
            <div className="mt-1 font-mono-code text-xl font-medium tabular-nums text-[#166534]">
              {formatMinor(report?.totalNetSettlementMinor ?? 0, report?.currency)}
            </div>
          </div>
        </div>

        {loading && !report ? (
          <div className="py-8 text-center text-sm text-[#7A756D]">Loading report...</div>
        ) : !report || report.rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#7A756D]">
            No external delivery orders in this date range
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E1D8] bg-[#F7F6F2] text-xs font-medium text-[#524F49]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Channel</th>
                  <th className="px-4 py-2.5 font-medium">Branch</th>
                  <th className="px-4 py-2.5 font-medium">Orders</th>
                  <th className="px-4 py-2.5 font-medium">Gross</th>
                  <th className="px-4 py-2.5 font-medium">Commission</th>
                  <th className="px-4 py-2.5 text-right font-medium">Net settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E1D8]">
                {report.rows.map((r) => (
                  <tr key={`${r.provider}-${r.locationId}`} className="hover:bg-[#F7F6F2]">
                    <td className="px-4 py-3 font-medium text-[#161513]">{r.provider}</td>
                    <td className="px-4 py-3 text-[#524F49]">{r.locationName || r.locationId}</td>
                    <td className="px-4 py-3 tabular-nums text-[#161513]">{r.orderCount}</td>
                    <td className="px-4 py-3 font-mono-code tabular-nums text-[#161513]">
                      {formatMinor(r.grossTotalMinor, report.currency)}
                    </td>
                    <td className="px-4 py-3 font-mono-code tabular-nums text-[#991B1B]">
                      -{formatMinor(r.commissionMinor, report.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-code font-medium tabular-nums text-[#166534]">
                      {formatMinor(r.netSettlementMinor, report.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
