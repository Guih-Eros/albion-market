'use client';

import { formatSilver } from '@/lib/formatters';
import type { FlipPageSize } from '@/types/market';

export interface TablePaginationProps {
  currentPage: number;
  pageSize: FlipPageSize;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: FlipPageSize) => void;
}

const PAGE_SIZE_OPTIONS: readonly FlipPageSize[] = [25, 50, 100];

/**
 * Gera uma lista compacta de páginas visíveis com reticências (`'ellipsis'`)
 * mantendo sempre a primeira, a última e a vizinhança da página ativa.
 */
function buildPageTokens(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const tokens: Array<number | 'ellipsis'> = [1];
  const windowStart = Math.max(2, current - 1);
  const windowEnd = Math.min(totalPages - 1, current + 1);

  if (windowStart > 2) {
    tokens.push('ellipsis');
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < totalPages - 1) {
    tokens.push('ellipsis');
  }

  tokens.push(totalPages);
  return tokens;
}

/**
 * Rodapé de paginação Dark Mode (`#111827`, borda `#1F2937`, `tabular-nums`) para a tabela
 * principal de ofertas, evitando renderização excessiva no DOM.
 */
export function TablePagination({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);
  const pageTokens = buildPageTokens(safePage, totalPages);

  return (
    <footer
      aria-label="Paginação da tabela de ofertas"
      className="flex items-center justify-between border-t border-[#1F2937] bg-[#111827] px-5 py-3 text-xs"
    >
      <div className="flex items-center gap-4">
        <label className="inline-flex items-center gap-2 text-[#94A3B8]">
          <span>Itens por página:</span>
          <select
            aria-label="Itens por página"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as FlipPageSize)}
            className="h-8 rounded border border-[#1F2937] bg-[#0B0F19] px-2 font-mono text-xs text-[#F8FAFC] tabular-nums focus:border-[#F59E0B] focus:outline-none"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        <span className="text-[#94A3B8] tabular-nums">
          Mostrando{' '}
          <strong className="font-mono text-[#F8FAFC]">
            {formatSilver(startIndex)}–{formatSilver(endIndex)}
          </strong>{' '}
          de <strong className="font-mono text-[#F8FAFC]">{formatSilver(totalItems)}</strong> ofertas
        </span>
      </div>

      <nav aria-label="Navegação de páginas" className="flex items-center gap-1.5 tabular-nums">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="h-8 rounded border border-[#1F2937] bg-[#0B0F19] px-3 font-medium text-[#F8FAFC] transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>

        {pageTokens.map((token, idx) =>
          token === 'ellipsis' ? (
            <span key={`ellipsis-${idx}`} className="px-1.5 font-mono text-[#94A3B8]">
              …
            </span>
          ) : (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={token === safePage ? 'page' : undefined}
              className={`h-8 min-w-8 rounded border px-2 font-mono text-xs font-semibold transition-colors ${
                token === safePage
                  ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#F59E0B]'
                  : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'
              }`}
            >
              {token}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="h-8 rounded border border-[#1F2937] bg-[#0B0F19] px-3 font-medium text-[#F8FAFC] transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Próxima
        </button>
      </nav>
    </footer>
  );
}
