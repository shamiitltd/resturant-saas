import Link from 'next/link';
import { ArrowRight, ShieldCheck, Check, QrCode, ChefHat, Receipt } from 'lucide-react';
import { BistroLogo } from '@/components/BistroLogo';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#161513] flex flex-col">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E5E1D8] bg-[#F7F6F2]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <BistroLogo theme="dark" size="sm" showSubtitle={false} />
          <div className="flex items-center gap-4 sm:gap-6 text-[13px]">
            <Link
              href="/login"
              className="font-medium text-[#524F49] hover:text-[#161513] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center rounded-lg bg-[#171614] px-4 font-medium text-white hover:bg-[#2B2925] transition-colors"
            >
              Register restaurant
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 sm:px-8 py-12 lg:py-20 space-y-16">
        {/* Asymmetric Hero */}
        <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#E5E1D8] bg-white px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#524F49]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C84B1F]" />
              <span>Multi-Outlet Restaurant OS</span>
            </div>

            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#161513] sm:text-5xl leading-[1.08]">
              Floor ordering, kitchen tickets, and settlement in one system.
            </h1>

            <p className="max-w-lg text-[15px] leading-relaxed text-[#524F49]">
              Diners scan a table QR to browse your menu and submit orders without installing an app.
              Reception, kitchen, waiters, and billing stay synchronized from first item to final UPI verification.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/register"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#C84B1F] px-5 text-sm font-medium text-white hover:bg-[#AC3D16] transition-colors"
              >
                <span>Start with your restaurant</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>

              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-lg border border-[#E5E1D8] bg-white px-5 text-sm font-medium text-[#161513] hover:bg-[#EFECE6] transition-colors"
              >
                Staff &amp; owner sign in
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-[#E5E1D8] text-xs text-[#524F49]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#C84B1F]" strokeWidth={1.75} />
                Tenant-isolated PostgreSQL RLS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#C84B1F]" strokeWidth={1.75} />
                Direct restaurant UPI &amp; cash settlement
              </span>
            </div>
          </div>

          {/* Right: Concrete Live Service Ticket Preview */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-[#E5E1D8] bg-white">
              <div className="flex items-center justify-between bg-[#171614] px-5 py-3.5 text-white">
                <div className="flex items-center gap-3">
                  <span className="rounded-md bg-[#C84B1F] px-2 py-0.5 font-mono-code text-xs font-medium text-white">
                    T-04
                  </span>
                  <div>
                    <p className="text-xs font-medium text-white">Main Dining Hall</p>
                    <p className="text-[11px] text-[#A6A096]">Consolidated Table Session</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-2.5 py-1 font-mono-code text-[11px] text-[#E87A52]">
                  Preparing
                </span>
              </div>

              <div className="divide-y divide-[#E5E1D8] px-5 py-2 text-[13px]">
                <div className="flex items-center justify-between py-3">
                  <div>
                    <span className="font-mono-code text-xs text-[#7A756D] mr-2">2×</span>
                    <span className="font-medium text-[#161513]">Paneer Tikka Masala</span>
                    <p className="ml-6 text-xs text-[#7A756D]">Medium spice · KOT #108</p>
                  </div>
                  <span className="font-mono-code text-[#161513]">₹680.00</span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div>
                    <span className="font-mono-code text-xs text-[#7A756D] mr-2">3×</span>
                    <span className="font-medium text-[#161513]">Butter Garlic Naan</span>
                  </div>
                  <span className="font-mono-code text-[#161513]">₹270.00</span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div>
                    <span className="font-mono-code text-xs text-[#7A756D] mr-2">2×</span>
                    <span className="font-medium text-[#161513]">Fresh Lime Soda</span>
                  </div>
                  <span className="font-mono-code text-[#161513]">₹240.00</span>
                </div>
              </div>

              <div className="border-t border-[#E5E1D8] bg-[#EFECE6]/60 px-5 py-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#524F49]">
                  <span>Promo applied (WELCOME10)</span>
                  <span className="font-mono-code text-[#166534]">-₹119.00</span>
                </div>
                <div className="flex justify-between text-[#524F49]">
                  <span>GST (5%)</span>
                  <span className="font-mono-code">₹53.55</span>
                </div>
                <div className="flex items-baseline justify-between border-t border-[#E5E1D8] pt-2.5 text-sm font-semibold text-[#161513]">
                  <span>Session Total</span>
                  <span className="font-mono-code text-lg">₹1,124.55</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Operational Pillars */}
        <section className="grid grid-cols-1 gap-4 border-t border-[#E5E1D8] pt-12 md:grid-cols-3">
          <div className="rounded-xl border border-[#E5E1D8] bg-white p-5 space-y-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-[#C84B1F]">
              <QrCode className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <h2 className="text-sm font-semibold text-[#161513]">Table QR &amp; Menu Control</h2>
            <p className="text-xs leading-relaxed text-[#524F49]">
              Generate signed table QRs per outlet, manage 86-ed dishes in real time, and apply branch-scoped promo codes.
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-5 space-y-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-[#C84B1F]">
              <ChefHat className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <h2 className="text-sm font-semibold text-[#161513]">Reception, KDS &amp; Waiter Sync</h2>
            <p className="text-xs leading-relaxed text-[#524F49]">
              Dedicated station views route tickets from placement to kitchen prep and table delivery with role-enforced access.
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-white p-5 space-y-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-[#C84B1F]">
              <Receipt className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <h2 className="text-sm font-semibold text-[#161513]">Consolidated Billing &amp; Audit</h2>
            <p className="text-xs leading-relaxed text-[#524F49]">
              Combine multiple table orders into one GST-accurate bill and verify cash or direct restaurant UPI transfers.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E1D8] bg-white py-5 px-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#7A756D]">
          <span>Bistro OS — Multi-Tenant Hospitality Platform</span>
          <span>PostgreSQL RLS · Role-Based Operations</span>
        </div>
      </footer>
    </div>
  );
}
