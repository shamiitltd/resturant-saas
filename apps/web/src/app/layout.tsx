import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Bistro OS — Restaurant Operations & Dining Platform',
  description:
    'Multi-tenant restaurant table QR ordering, kitchen display, billing, and multi-outlet operations.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#F7F6F2] text-[#161513] antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
