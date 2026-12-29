import type { Metadata } from 'next';
import './globals.css';
import MaintenanceGate from '@/components/MaintenanceGate';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata: Metadata = {
  title: 'SilverMaker — Albion Online Market Flip',
  description: 'Calculadora de flip e margens do mercado de Albion Online (Americas)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="preconnect" href="https://render.albiononline.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://render.albiononline.com" />
      </head>
      <body className="min-h-screen min-w-[1120px] bg-[#0B0F19] text-[#F8FAFC] antialiased">
        <MaintenanceGate>
          <SiteHeader />
          <main className="w-full min-w-[1120px] px-6 pb-10 pt-[152px]">{children}</main>
        </MaintenanceGate>
      </body>
    </html>
  );
}
