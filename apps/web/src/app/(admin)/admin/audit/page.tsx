'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw, Loader2 } from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import { CustomSelect } from '@/components/CustomSelect';
import type { PlatformAuditLogDto } from '@restaurant-saas/contracts';

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SuperAdminAuditLogsPage() {
  const [logs, setLogs] = useState<PlatformAuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [resourceFilter, setResourceFilter] = useState('ALL');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (resourceFilter !== 'ALL') params.set('resourceType', resourceFilter);
      const list = await fetchWithAuth<PlatformAuditLogDto[]>(
        `/v1/platform/audit-logs?${params.toString()}`
      );
      setLogs(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, resourceFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const resourceTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) set.add(l.resourceType);
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (resourceFilter !== 'ALL' && l.resourceType !== resourceFilter) return false;
      if (q) {
        const match =
          l.action.toLowerCase().includes(q) ||
          l.resourceType.toLowerCase().includes(q) ||
          (l.tenantName && l.tenantName.toLowerCase().includes(q)) ||
          (l.actorEmail && l.actorEmail.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [logs, searchQuery, resourceFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Audit Logs
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Immutable record of platform administration and tenant lifecycle events
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" strokeWidth={1.5} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search action, tenant, or actor"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="w-full sm:w-44">
          <CustomSelect
            ariaLabel="Filter by resource type"
            variant="blue"
            size="sm"
            value={resourceFilter}
            onChange={(val) => setResourceFilter(val)}
            options={[
              { value: 'ALL', label: 'All resources' },
              ...resourceTypes.map((rt) => ({ value: rt, label: rt })),
            ]}
          />
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-800">
          {error}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Resource</th>
                  <th className="px-4 py-3 font-medium">Tenant</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No audit events match your filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums text-slate-500">
                        {formatTimestamp(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-slate-900">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{log.resourceType}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {log.tenantName || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.actorEmail || log.actorType}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-slate-500">
                        {Object.keys(log.details).length > 0
                          ? JSON.stringify(log.details)
                          : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
