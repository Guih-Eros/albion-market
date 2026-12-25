'use client';

import { useMemo, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react';
import { CopyItemButton } from '@/components/CopyItemButton';
import { TablePagination } from '@/components/TablePagination';
import { formatMarginPercent, formatProfitSilver, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { FREE_ACCESS_LIMITS } from '@/lib/planAccess';
import type { AuthModalTab } from '@/types/auth';
import type { FlipOpportunity, FlipPageSize, QuoteAlertLevel } from '@/types/market';

export type FlipColumnId = 'item' | 'buy' | 'margin' | 'sell' | 'profit';
type SortDirection = 'desc' | 'asc';

export interface FlipTableProps {
  opportunities: FlipOpportunity[];
  totalRouteCount: number;
  activeItemCount: number;
  isLoading: boolean;
  resetToken: string;
  isPremium: boolean;
  isAuthenticated: boolean;
  onOpenItemManager: () => void;
  onOpenAuth: (tab: AuthModalTab) => void;
  onOpenPricing: () => void;
}

const DEFAULT_COLUMNS: FlipColumnId[] = ['item', 'buy', 'margin', 'sell', 'profit'];
const DEFAULT_COLUMNS_JSON = JSON.stringify(DEFAULT_COLUMNS);
const STORAGE_KEY = 'silvermaker:flip-columns:v1';
const FREE_LIMIT = FREE_ACCESS_LIMITS.maxTableOffers ?? 5;
const COLUMN_LABELS: Record<FlipColumnId, string> = { item: 'Item', buy: 'Compra', margin: 'Margem', sell: 'Venda', profit: 'Lucro' };
const AGE_COLORS: Record<QuoteAlertLevel, { dot: string; text: string }> = {
  fresh: { dot: 'bg-[#10B981]', text: 'text-[#94A3B8]' },
  warning: { dot: 'bg-[#F97316]', text: 'text-[#F97316]' },
  stale: { dot: 'bg-[#EF4444]', text: 'text-[#EF4444]' },
};
const columnListeners = new Set<() => void>();
let fallbackColumnsJson: string | null = null;

function subscribeColumns(cb: () => void): () => void {
  columnListeners.add(cb);
  window.addEventListener('storage', cb);
  return () => { columnListeners.delete(cb); window.removeEventListener('storage', cb); };
}
function getColumnsSnapshot(): string {
  try { return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_COLUMNS_JSON; }
  catch { return fallbackColumnsJson ?? DEFAULT_COLUMNS_JSON; }
}
function parseColumns(raw: string): FlipColumnId[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 5 && new Set(parsed).size === 5 && DEFAULT_COLUMNS.every((c) => parsed.includes(c))) {
      return parsed as FlipColumnId[];
    }
  } catch { /* fallback */ }
  return DEFAULT_COLUMNS;
}
function persistColumns(next: FlipColumnId[]) {
  const serialized = JSON.stringify(next);
  fallbackColumnsJson = serialized;
  try { window.localStorage.setItem(STORAGE_KEY, serialized); } catch { /* noop */ }
  columnListeners.forEach((cb) => cb());
}
function compareRows(a: FlipOpportunity, b: FlipOpportunity, key: FlipColumnId): number {
  if (key === 'item') return a.name_pt.localeCompare(b.name_pt, 'pt-BR') || a.tier - b.tier || a.enchantment - b.enchantment || a.quality - b.quality;
  if (key === 'buy') return a.buy_price - b.buy_price;
  if (key === 'margin') return a.profit_margin - b.profit_margin || a.profit - b.profit;
  if (key === 'sell') return a.sell_price - b.sell_price;
  return a.profit - b.profit || a.profit_margin - b.profit_margin;
}
function renderCell(col: FlipColumnId, opp: FlipOpportunity): ReactNode {
  if (col === 'item') return <td key={col} className="px-5 py-3 text-left"><CopyItemButton itemName={opp.name_pt} itemId={opp.item_id} tier={opp.tier} enchantment={opp.enchantment} quality={opp.quality} /></td>;
  if (col === 'buy' || col === 'sell') {
    const isBuy = col === 'buy';
    const age = AGE_COLORS[isBuy ? opp.buy_alert_level : opp.sell_alert_level];
    return (
      <td key={col} className="px-4 py-3 text-center tabular-nums">
        <div className="font-mono text-sm font-semibold text-[#F8FAFC]">{formatSilver(isBuy ? opp.buy_price : opp.sell_price)}</div>
        <div className={`mt-1 inline-flex items-center justify-center gap-1.5 font-mono text-[11px] ${age.text}`}><span className={`h-1.5 w-1.5 rounded-full ${age.dot}`} /><span>{formatRelativeTime(isBuy ? opp.buy_price_date : opp.sell_price_date)}</span></div>
      </td>
    );
  }
  if (col === 'margin') return <td key={col} className="px-4 py-3 text-center tabular-nums"><span className="inline-block rounded border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 font-mono text-sm font-bold text-[#10B981]">{formatMarginPercent(opp.profit_margin)}</span></td>;
  return <td key={col} className="px-4 py-3 text-center font-mono text-sm font-bold text-[#10B981] tabular-nums">{formatProfitSilver(opp.profit)}</td>;
}

export function FlipTable({ opportunities, totalRouteCount, activeItemCount, isLoading, resetToken, isPremium, isAuthenticated, onOpenItemManager, onOpenAuth, onOpenPricing }: FlipTableProps) {
  const columnsRaw = useSyncExternalStore(subscribeColumns, getColumnsSnapshot, () => DEFAULT_COLUMNS_JSON);
  const columnOrder = useMemo(() => parseColumns(columnsRaw), [columnsRaw]);
  const [sortKey, setSortKey] = useState<FlipColumnId>('margin');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [pageSize, setPageSize] = useState<FlipPageSize>(50);
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const [dragCol, setDragCol] = useState<FlipColumnId | null>(null);
  const [overCol, setOverCol] = useState<FlipColumnId | null>(null);

  const scopeKey = `${resetToken}|${sortKey}|${sortDir}|${pageSize}`;
  const sortedRows = useMemo(() => {
    const copy = [...opportunities];
    copy.sort((a, b) => (sortDir === 'desc' ? -1 : 1) * compareRows(a, b, sortKey));
    return copy;
  }, [opportunities, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = pageState.key === scopeKey ? Math.min(pageState.page, totalPages) : 1;
  const visibleRows = useMemo(() => (!isPremium ? sortedRows.slice(0, FREE_LIMIT) : sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)), [sortedRows, currentPage, pageSize, isPremium]);
  const hiddenByPlanCount = isPremium ? 0 : Math.max(0, totalRouteCount - visibleRows.length);

  const handleSort = (col: FlipColumnId) => (col === sortKey ? setSortDir((p) => (p === 'desc' ? 'asc' : 'desc')) : (setSortKey(col), setSortDir('desc')));
  const handleDrop = (target: FlipColumnId) => {
    if (dragCol && dragCol !== target) {
      const next = [...columnOrder];
      next.splice(next.indexOf(dragCol), 1);
      next.splice(next.indexOf(target), 0, dragCol);
      persistColumns(next);
    }
    setDragCol(null);
    setOverCol(null);
  };

  if (isLoading) {
    return (
      <section aria-label="Carregando oportunidades" className="sm-surface-card divide-y divide-[#1F2937]">
        {[0, 1, 2, 3, 4].map((r) => (
          <div key={r} className="flex animate-pulse items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-3"><div className="h-11 w-11 rounded-md bg-[#1E293B]" /><div className="space-y-2"><div className="h-3.5 w-48 rounded bg-[#1E293B]" /><div className="h-3 w-28 rounded bg-[#1F2937]" /></div></div>
            <div className="h-4 w-72 rounded bg-[#1E293B]" />
          </div>
        ))}
      </section>
    );
  }
  if (activeItemCount === 0) {
    return (
      <section className="sm-surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-base font-semibold text-[#F8FAFC]">Nenhum item ativo selecionado para monitoramento</p>
        <p className="mt-1.5 max-w-lg text-xs text-[#94A3B8]">Ative itens em <code className="font-mono text-[#F8FAFC]">items_catalog</code> para listar as melhores ofertas.</p>
        <button type="button" onClick={isPremium ? onOpenItemManager : onOpenPricing} className="mt-5 rounded-md border border-[#F59E0B]/60 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#1E293B]">{isPremium ? 'Gerenciar Itens Ativos' : 'Assinar Premium para Gerenciar Itens'}</button>
      </section>
    );
  }
  if (visibleRows.length === 0) {
    return (
      <section className="sm-surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-base font-semibold text-[#F8FAFC]">{!isPremium && totalRouteCount > 0 ? `Existem ${formatSilver(totalRouteCount)} ofertas lucrativas nesta rota fora da faixa Gratuita (30%–50%)` : 'Nenhuma rota confiável gerou lucro positivo para os filtros atuais'}</p>
        <p className="mt-1.5 max-w-lg text-xs text-[#94A3B8]">{!isPremium && totalRouteCount > 0 ? 'Contas Gratuitas e visitantes visualizam apenas até 5 itens com margem entre 30% e 50%.' : 'Ajuste a margem mínima, modalidade de ordem ou cidade de origem/destino.'}</p>
        {!isPremium && <button type="button" onClick={onOpenPricing} className="mt-5 rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#0B0F19] hover:opacity-90">Assinar Premium e Liberar Todas as Margens</button>}
      </section>
    );
  }

  return (
    <section aria-label="Tabela de melhores ofertas" className="sm-surface-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1F2937] bg-[#0B0F19]/40 px-5 py-2.5 text-xs">
        <span className="text-[#94A3B8] tabular-nums">{isPremium ? <>Melhores Ofertas: <strong className="text-[#F8FAFC]">{formatSilver(sortedRows.length)}</strong></> : <>Modo Gratuito: <strong className="text-[#F59E0B]">{formatSilver(visibleRows.length)} itens</strong> (margem 30%–50%) • Total na rota: <strong className="text-[#F8FAFC]">{formatSilver(totalRouteCount)}</strong></>}</span>
        <button id="btn-restore-columns" type="button" onClick={() => persistColumns(DEFAULT_COLUMNS)} disabled={!columnOrder.some((c, i) => c !== DEFAULT_COLUMNS[i])} className="rounded border border-[#1F2937] bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-45">↺ Restaurar ordem padrão</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#1F2937] bg-[#0B0F19]/70 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              {columnOrder.map((col) => {
                const isActive = sortKey === col;
                const isOver = overCol === col && dragCol !== col;
                return (
                  <th key={col} draggable onDragStart={() => setDragCol(col)} onDragOver={(e: DragEvent<HTMLTableCellElement>) => e.preventDefault()} onDragEnter={() => setOverCol(col)} onDragEnd={() => { setDragCol(null); setOverCol(null); }} onDrop={() => handleDrop(col)} className={`select-none cursor-grab px-4 py-3 transition-colors active:cursor-grabbing ${col === 'item' ? 'px-5 text-left' : 'text-center'} ${isOver ? 'bg-[#1E293B] ring-1 ring-inset ring-[#F59E0B]/60' : 'hover:bg-[#1E293B]/60'}`}>
                    <button type="button" onClick={() => handleSort(col)} className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider focus:outline-none ${isActive ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}>
                      <span>{COLUMN_LABELS[col]}</span><span className={isActive ? 'text-[#F59E0B]' : 'text-[#94A3B8]/50'}>{isActive ? (sortDir === 'desc' ? '↓' : '↑') : '↕'}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2937]">{visibleRows.map((opp) => <tr key={opp.id} className="sm-interactive-row">{columnOrder.map((col) => renderCell(col, opp))}</tr>)}</tbody>
        </table>
      </div>
      {isPremium ? (
        <TablePagination currentPage={currentPage} pageSize={pageSize} totalItems={sortedRows.length} onPageChange={(page) => setPageState({ key: scopeKey, page })} onPageSizeChange={(size) => { setPageSize(size); setPageState({ key: `${resetToken}|${sortKey}|${sortDir}|${size}`, page: 1 }); }} />
      ) : (
        <div className="flex items-center justify-between gap-4 border-t border-[#1F2937] bg-[#0B0F19]/80 px-5 py-4 text-xs">
          <div>
            <p className="font-semibold text-[#F8FAFC] tabular-nums">Acesso Gratuito exibe até {FREE_LIMIT} ofertas com margem entre 30% e 50%{hiddenByPlanCount > 0 ? ` (+${formatSilver(hiddenByPlanCount)} ofertas ocultas nesta rota)` : ''}</p>
            <p className="mt-0.5 text-[#94A3B8]"><strong className="text-[#F59E0B]">Assine Premium</strong> para liberar todas as margens (&gt; 50% e &lt; 30%), ofertas ilimitadas, gerenciador de itens e Overlay completo.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isAuthenticated && <button type="button" onClick={() => onOpenAuth('signup')} className="h-9 rounded-md border border-[#1F2937] bg-[#111827] px-3.5 font-semibold text-[#F8FAFC] hover:bg-[#1E293B]">Criar Conta</button>}
            <button type="button" onClick={onOpenPricing} className="h-9 rounded-md bg-[#F59E0B] px-4 font-bold text-[#0B0F19] hover:opacity-90">Assinar Premium</button>
          </div>
        </div>
      )}
    </section>
  );
}
