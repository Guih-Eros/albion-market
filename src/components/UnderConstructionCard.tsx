export interface UnderConstructionCardProps {
  title: string;
  subtitle?: string;
}

/**
 * Card centralizado e discreto para páginas internas ainda em construção
 * (`/` Início e `/tabela`), seguindo o Dark Mode fixo do SilverMaker.
 */
export function UnderConstructionCard({ title, subtitle = 'Em construção' }: UnderConstructionCardProps) {
  return (
    <section
      aria-label={`${title} — ${subtitle}`}
      className="flex min-h-[calc(100vh-220px)] items-center justify-center bg-[#0B0F19]"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#1F2937] bg-[#111827] px-10 py-12 text-center shadow-xl">
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3L4 9l8 12 8-12-8-6z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h16M12 3v18" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">{title}</h1>
        <p className="mt-2 text-sm text-[#94A3B8]">{subtitle}</p>
        <div className="mx-auto mt-6 h-1 w-16 rounded-full bg-[#F59E0B]/40" />
      </div>
    </section>
  );
}
