'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Printer,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import type { OwnerTableDto } from '@restaurant-saas/contracts';

interface TableQrCardProps {
  table: OwnerTableDto;
  restaurantName?: string;
  onRotateQr: (tableId: string) => Promise<void>;
  rotating?: boolean;
}

export function TableQrCard({
  table,
  restaurantName = 'Restaurant',
  onRotateQr,
  rotating = false,
}: TableQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);

  const rawToken = table.activeQrToken?.rawToken || '';
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://order.bistro.app';
  const qrUrl = rawToken ? `${origin}/table/${rawToken}` : '';

  useEffect(() => {
    let cancelled = false;
    async function renderQr() {
      if (!qrUrl) {
        setQrDataUrl(null);
        return;
      }
      try {
        const url = await QRCode.toDataURL(qrUrl, {
          width: 480,
          margin: 2,
          color: { dark: '#0F172A', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });
        if (!cancelled) setQrDataUrl(url);
      } catch {
        if (!cancelled) setQrDataUrl(null);
      }
    }
    renderQr();
    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  const handleCopyLink = async () => {
    if (!qrUrl) return;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `table-${table.tableCode.toLowerCase()}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintStandee = () => {
    if (!qrDataUrl) return;
    const printWin = window.open('', '_blank', 'width=480,height=640');
    if (!printWin) return;
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Table ${table.tableCode} QR Standee</title>
          <style>
            body {
              font-family: system-ui, -apple-system, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              background: #fff;
              color: #0f172a;
            }
            .card {
              border: 2px solid #e2e8f0;
              border-radius: 20px;
              padding: 36px 32px;
              text-align: center;
              width: 340px;
            }
            .brand { font-size: 14px; font-weight: 700; color: #ea580c; text-transform: uppercase; letter-spacing: 0.08em; }
            .table-name { font-size: 28px; font-weight: 800; margin: 8px 0 4px; }
            .section { font-size: 13px; color: #64748b; margin-bottom: 20px; }
            img { width: 220px; height: 220px; display: block; margin: 0 auto 20px; }
            .cta { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 4px; }
            .sub { font-size: 12px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">${restaurantName}</div>
            <div class="table-name">${table.label} (${table.tableCode})</div>
            <div class="section">${table.section}${table.locationName ? ` • ${table.locationName}` : ''}</div>
            <img src="${qrDataUrl}" alt="QR Code for ${table.tableCode}" />
            <div class="cta">Scan to View Menu &amp; Order</div>
            <div class="sub">No app download required</div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  if (!table.activeQrToken) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
        <QrCode className="mx-auto mb-2 h-8 w-8 text-amber-500" />
        <p className="text-sm font-semibold text-amber-900">No Active QR Token</p>
        <p className="mt-1 text-xs text-amber-700">
          Generate a cryptographic QR token for this table to enable customer scanning.
        </p>
        <button
          type="button"
          onClick={() => onRotateQr(table.id)}
          disabled={rotating}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`} />
          Generate QR Token
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* QR Code Card */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-center">
        <div className="mx-auto inline-flex rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR code for ${table.tableCode}`}
              className="h-44 w-44"
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center text-slate-400">
              <QrCode className="h-12 w-12" />
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              table.allowQrOrdering
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {table.allowQrOrdering ? 'QR Ordering Active' : 'QR Ordering Disabled'}
          </span>
          <span className="text-xs text-slate-500">
            Code: <strong className="text-slate-800">{table.tableCode}</strong>
          </span>
        </div>

        {/* URL Copy Bar */}
        <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left">
          <span className="flex-1 truncate font-mono text-[11px] text-slate-600">
            {qrUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            title="Copy QR link"
            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-600">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
          <a
            href={qrUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open guest QR view"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!qrDataUrl}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Download PNG
        </button>
        <button
          type="button"
          onClick={handlePrintStandee}
          disabled={!qrDataUrl}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Standee
        </button>
      </div>

      {/* Rotate QR Section */}
      {!confirmRotate ? (
        <button
          type="button"
          onClick={() => setConfirmRotate(true)}
          disabled={rotating}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100/70 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`} />
          Rotate / Regenerate QR Code
        </button>
      ) : (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs">
          <div className="flex items-start gap-2 text-rose-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Revoke current QR code?</p>
              <p className="mt-0.5 text-rose-700">
                Any printed QR stickers with the old token will immediately stop working.
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRotate(false)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onRotateQr(table.id);
                setConfirmRotate(false);
              }}
              disabled={rotating}
              className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {rotating ? 'Rotating...' : 'Confirm Rotate'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
