'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CheckCheck,
  ShoppingBag,
  Receipt,
  CreditCard,
  Info,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import type {
  NotificationsListResponseDto,
  UserNotificationDto,
  NotificationCategory,
} from '@restaurant-saas/contracts';

interface NotificationBellProps {
  accent?: 'ember' | 'blue';
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'ORDER':
      return ShoppingBag;
    case 'BILLING':
      return Receipt;
    case 'SUBSCRIPTION':
      return CreditCard;
    default:
      return Info;
  }
}

export function NotificationBell({ accent = 'ember' }: NotificationBellProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const badgeBg = accent === 'blue' ? 'bg-[#1D4ED8]' : 'bg-[#C84B1F]';
  const dotBg = accent === 'blue' ? 'bg-[#1D4ED8]' : 'bg-[#C84B1F]';
  const linkColor = accent === 'blue' ? 'text-[#1D4ED8]' : 'text-[#C84B1F]';

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth<NotificationsListResponseDto>(
        '/v1/notifications?limit=25'
      );
      setNotifications(res.notifications || []);
      setUnreadCount(Number(res.unreadCount ?? 0));
    } catch (err: unknown) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load notifications');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(true);
    const interval = setInterval(() => loadNotifications(true), 20_000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    if (!isOpen) return;
    loadNotifications(false);

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loadNotifications]);

  const handleMarkAsRead = async (item: UserNotificationDto) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await fetchWithAuth(`/v1/notifications/${item.id}/read`, {
          method: 'PATCH',
        });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to mark notification read');
        loadNotifications(true);
      }
    }

    if (item.actionUrl && item.actionUrl.startsWith('/') && !item.actionUrl.startsWith('//')) {
      setIsOpen(false);
      router.push(item.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError(null);
    try {
      await fetchWithAuth('/v1/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to mark all notifications read');
      loadNotifications(true);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-300"
      >
        <Bell className="h-4 w-4" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span
            className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-medium tabular-nums text-white ${badgeBg}`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-slate-900">Notifications</h3>
              {unreadCount > 0 && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline disabled:opacity-50 ${linkColor}`}
              >
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                Mark all read
              </button>
            )}
          </div>

          <div className={`max-h-96 overflow-y-auto divide-y divide-slate-100 ${accent === 'blue' ? 'scrollbar-sleek-admin' : 'scrollbar-sleek'}`}>
            {loading && notifications.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading notifications
              </div>
            ) : error ? (
              <div className="p-6 text-center text-xs text-rose-700">
                <AlertCircle className="mx-auto mb-1.5 h-5 w-5 text-rose-500" strokeWidth={1.5} />
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => loadNotifications(false)}
                  className="mt-2 rounded-md border border-slate-200 px-3 py-1 text-slate-700 hover:bg-slate-50"
                >
                  Retry
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto mb-2 h-6 w-6 text-slate-300" strokeWidth={1.5} />
                <p className="text-xs font-medium text-slate-700">No notifications yet</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Orders, billing updates, and account alerts will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const Icon = getCategoryIcon(item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMarkAsRead(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                      !item.isRead ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
                      <Icon className="h-4 w-4" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            !item.isRead
                              ? 'font-semibold text-slate-900'
                              : 'font-medium text-slate-700'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dotBg}`} />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                        {item.body}
                      </p>
                      <span className="mt-1 block font-mono text-[10px] tabular-nums text-slate-400">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
