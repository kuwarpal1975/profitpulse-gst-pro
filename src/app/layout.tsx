import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: {
    default: 'ProfitPulse GST Pro',
    template: '%s | ProfitPulse GST Pro',
  },
  description: 'Automated GST Reconciliation for Accountants, CA Firms, and Businesses. Match GSTR-2B with your Purchase Register instantly.',
  keywords: ['GST reconciliation', 'GSTR-2B', 'ITC reconciliation', 'GST software India'],
  authors: [{ name: 'ProfitPulse' }],
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
  },
  openGraph: {
    title: 'ProfitPulse GST Pro',
    description: 'Automated GST Reconciliation Engine',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
