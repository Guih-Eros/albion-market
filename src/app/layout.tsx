import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const interSans = Inter({
  variable: '--font-sm-sans',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-sm-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SilverMaker — Albion Online Market Flip (Americas)',
  description:
    'Terminal desktop de arbitragem e monitoramento de catálogo de itens do Albion Online para o servidor Americas.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${interSans.variable} ${jetbrainsMono.variable} dark h-full`}
    >
      <body className="flex min-h-screen flex-col bg-[#0B0F19] font-sans text-[#F8FAFC] antialiased">
        <header
          id="silvermaker-top-header"
          className="fixed inset-x-0 top-0 z-50 h-16 min-w-[1120px] border-b border-[#1F2937] bg-[#111827]/95 backdrop-blur-md"
        >
          <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-8">
            <div className="flex items-center gap-3.5">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-5 w-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3L4 9l8 12 8-12-8-6z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 9h16M12 3v18"
                  />
                </svg>
              </div>

              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tracking-tight text-[#F8FAFC]">
                    Silver<span className="text-[#F59E0B]">Maker</span>
                  </span>
                  <span className="rounded border border-[#1F2937] bg-[#0B0F19] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    v1.0
                  </span>
                </div>
                <span className="text-[11px] text-[#94A3B8]">
                  Albion Online Market Flip • Desktop Terminal
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div
                id="badge-server-americas"
                className="flex items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs"
              >
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                <span className="text-[#94A3B8]">Servidor:</span>
                <strong className="font-semibold text-[#F8FAFC]">Americas</strong>
                <span className="font-mono text-[11px] text-[#94A3B8]">(West)</span>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs text-[#94A3B8]">
                <span>Origem Compra:</span>
                <strong className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                  7 Cidades
                </strong>
                <span className="text-[#1F2937]">|</span>
                <span>Venda:</span>
                <strong className="font-mono font-semibold text-[#F59E0B] tabular-nums">
                  +Black Market
                </strong>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-8 pt-24 pb-12">
          {children}
        </main>

        <footer className="border-t border-[#1F2937] bg-[#111827]">
          <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-8 py-3.5 text-xs text-[#94A3B8]">
            <span>
              SilverMaker • Dados via Albion Online Data Project (Americas) &amp; Supabase
            </span>
            <span className="font-mono">Desktop Only • Dark Mode #0B0F19</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
