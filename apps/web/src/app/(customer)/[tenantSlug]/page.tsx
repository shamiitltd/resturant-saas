import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { StorefrontClient } from '@/components/storefront/StorefrontClient';
import type { PublicMenuResponseDto, PublicSiteResponseDto } from '@restaurant-saas/contracts';

const API_BASE_URL =
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3001/api';

type SiteFetchResult =
  | { kind: 'ok'; site: PublicSiteResponseDto }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string };

async function fetchPublicSite(tenantSlug: string): Promise<SiteFetchResult> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/v1/public/site/${encodeURIComponent(tenantSlug)}`,
      { cache: 'no-store' }
    );

    if (res.status === 404) {
      return { kind: 'not_found' };
    }

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      return {
        kind: 'error',
        message:
          typeof payload?.message === 'string'
            ? payload.message
            : `Unable to load storefront (status ${res.status})`,
      };
    }

    const site = (await res.json()) as PublicSiteResponseDto;
    if (!site || typeof site.tenantSlug !== 'string') {
      return { kind: 'error', message: 'Received an unexpected storefront response.' };
    }

    return { kind: 'ok', site };
  } catch {
    return {
      kind: 'error',
      message: 'We could not reach the restaurant service right now.',
    };
  }
}

async function fetchPublicMenu(tenantSlug: string): Promise<PublicMenuResponseDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/v1/public/menu/${encodeURIComponent(tenantSlug)}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicMenuResponseDto;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}): Promise<Metadata> {
  const { tenantSlug } = await params;
  const result = await fetchPublicSite(tenantSlug);
  if (result.kind !== 'ok') {
    return {
      title: 'Restaurant Storefront',
      description: 'Digital menu and dine-in ordering',
    };
  }
  return {
    title: result.site.tenantName,
    description: result.site.tagline || `${result.site.tenantName} — digital menu and ordering`,
  };
}

export default async function PublicStorefrontPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const [siteResult, menu] = await Promise.all([
    fetchPublicSite(tenantSlug),
    fetchPublicMenu(tenantSlug),
  ]);

  if (siteResult.kind === 'not_found') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F6F2] px-4 py-16 text-[#161513]">
        <div className="w-full max-w-md rounded-xl border border-[#E5E1D8] bg-white p-8">
          <h1 className="text-xl font-medium tracking-tight">Restaurant unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#524F49]">
            We could not find an active storefront for this address. Check the link or ask restaurant staff for a fresh table QR code.
          </p>
          <div className="mt-6">
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-[#E5E1D8] bg-[#EFECE6] px-4 text-sm font-medium text-[#161513] transition-opacity hover:opacity-80"
            >
              Return home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (siteResult.kind === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F6F2] px-4 py-16 text-[#161513]">
        <div className="w-full max-w-md rounded-xl border border-[#E5E1D8] bg-white p-8">
          <h1 className="text-xl font-medium tracking-tight">Unable to load storefront</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#524F49]">
            {siteResult.message}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/${tenantSlug}`}
              className="inline-flex h-10 items-center rounded-lg bg-[#C84B1F] px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              Try again
            </Link>
            <Link
              href={`/${tenantSlug}/menu`}
              className="inline-flex h-10 items-center rounded-lg border border-[#E5E1D8] bg-white px-4 text-sm font-medium text-[#161513] transition-opacity hover:opacity-80"
            >
              Open menu
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <StorefrontClient site={siteResult.site} menu={menu} />;
}
