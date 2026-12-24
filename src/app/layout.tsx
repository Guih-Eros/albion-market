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
  metadataBase: new URL('https://silvermaker.com.br'),
  title: {
    default: 'SilverMaker — Albion Online Market Flip (Servidor Americas)',
    template: '%s | SilverMaker',
  },
  description:
    'Ferramenta desktop de arbitragem (Market Flip) e Black Market para Albion Online no servidor Americas. Compare preços reais entre as 7 cidades e o Mercado Negro.',
  applicationName: 'SilverMaker',
  keywords: [
    'SilverMaker',
    'Albion Online',
    'Market Flip Albion',
    'Black Market Albion Online',
    'Mercado Negro Albion',
    'Arbitragem Albion Americas',
  ],
  alternates: {
    canonical: 'https://silvermaker.com.br',
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: 'https://silvermaker.com.br',
    siteName: 'SilverMaker',
    title: 'SilverMaker — Albion Online Market Flip (Servidor Americas)',
    description:
      'Terminal desktop de arbitragem entre as 7 cidades reais e o Black Market no servidor Americas do Albion Online.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

/**
 * Layout raiz desktop Dark Mode do SilverMaker.
 * O cabeçalho fixo (`Header`) é renderizado na página para receber estado ao vivo.
 */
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
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 pt-[156px] pb-12">
          {children}
        </main>

        <footer className="border-t border-[#1F2937] bg-[#111827]">
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-3.5 text-xs text-[#94A3B8]">
            <span>
              SilverMaker (silvermaker.com.br) • Dados via Albion Online Data Project (Americas)
            </span>
            <span className="font-mono">Desktop PC • Dark Mode #0B0F19</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
