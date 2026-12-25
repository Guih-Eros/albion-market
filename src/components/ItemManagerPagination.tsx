'use client';

import { formatSilver } from '@/lib/formatters';

/** Opções de itens por página disponíveis no Gerenciador de Itens Ativos. */
export const CATALOG_PAGE_SIZES = [25, 50, 100, 200] as const;

export type CatalogPageSize = (typeof CATALOG_PAGE_SIZES)[number];

export interface ItemManagerPaginationProps {
  page: number;
  pageSize: CatalogPageSize;
  totalCount: number;
  isLoading: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: CatalogPageSize) => void;
}

/**
 * Barra de paginação inferior do `ItemManagerModal` exibindo:
 * - Contador `Mostrando X–Y de Z itens` com `tabular-nums`
 * - Seletor Dark Mode `Itens por página` (`25`, `50`, `100`, `200`)
 * - Controles `Anterior` e `Próxima` com indicador `Página P de T`
 */
export function ItemManagerPagination({
  page,
  pageSize,
  totalCount,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: ItemManagerPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const displayStart = totalCount === 0 ? 0 : from + 1;
  const displayEnd = totalCount === 0 ? 0 : Math.min(to + 1, totalCount);

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-[#1F2937] bg-[#0B0F19]/60 px-6 py-3 text-xs tabular-nums">
      <div className="flex items-center gap-4">
        <span className="text-[#94A3B8]">
          Mostrando{' '}
          <strong className="font-mono text-[#F8FAFC]">
            {formatSilver(displayStart)}–{formatSilver(displayEnd)}
          </strong>{' '}
          de <strong className="font-mono text-[#F8FAFC]">{formatSilver(totalCount)}</strong> itens
        </span>

        <div className="flex items-center gap-2">
          <label htmlFor="mgr-page-size" className="text-[#94A3B8]">
            Itens por página
          </label>
          <select
            id="mgr-page-size"
            value={pageSize}
            disabled={isLoading}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as CatalogPageSize)}
            className="rounded-lg border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1.5 text-xs text-[#F8FAFC] tabular-nums focus:border-[#F59E0B] focus:outline-none disabled:opacity-50"
          >
            {CATALOG_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] transition-colors hover:bg-[#1E293B] disabled:opacity-40"
        >
          ← Anterior
        </button>

        <span className="font-mono text-[#94A3B8] tabular-nums">
          Página <strong className="text-[#F8FAFC]">{formatSilver(page)}</strong> de{' '}
          <strong className="text-[#F8FAFC]">{formatSilver(totalPages)}</strong>
        </span>

        <button
          type="button"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] transition-colors hover:bg-[#1E293B] disabled:opacity-40"
        >
          Próxima →
        </button>
      </div>
    </footer>
  );
}
