'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatSilver } from '@/lib/formatters';
import { searchCatalogPage, setCatalogItemsActive } from '@/lib/marketApi';
import { CATEGORY_LABELS, type CatalogItem } from '@/types/market';

export interface ItemManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PAGE_SIZE = 50;
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const CATEGORIES = Object.keys(CATEGORY_LABELS);
const INPUT_CLS =
  'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';

export function ItemManagerModal({ isOpen, onClose }: ItemManagerModalProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | 'all'>('all');
  const [tier, setTier] = useState<number | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPage = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const res = await searchCatalogPage({
      search,
      category,
      tier,
      status,
      page,
      pageSize: PAGE_SIZE,
    });
    setItems(res.items);
    setTotalMatched(res.totalMatched);
    setErrorMsg(res.errorMessage);
    setIsLoading(false);
  }, [search, category, tier, status, page]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      void fetchPage();
    }, 180);
    return () => clearTimeout(timer);
  }, [isOpen, fetchPage]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalPages = Math.max(1, Math.ceil(totalMatched / PAGE_SIZE));

  const handleToggleSingle = async (item: CatalogItem) => {
    setIsSaving(true);
    setErrorMsg(null);
    const nextActive = !item.is_active;
    const err = await setCatalogItemsActive([item.item_id], nextActive);
    if (err) {
      setErrorMsg(err);
    } else {
      setItems((prev) =>
        prev.map((row) => (row.item_id === item.item_id ? { ...row, is_active: nextActive } : row))
      );
    }
    setIsSaving(false);
  };

  const handleBatchToggle = async (targetState: boolean) => {
    const targetIds = items.filter((i) => i.is_active !== targetState).map((i) => i.item_id);
    if (targetIds.length === 0) return;

    setIsSaving(true);
    setErrorMsg(null);
    const err = await setCatalogItemsActive(targetIds, targetState);
    if (err) {
      setErrorMsg(err);
    } else {
      setItems((prev) => prev.map((row) => ({ ...row, is_active: targetState })));
    }
    setIsSaving(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-item-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-8 backdrop-blur-sm"
    >
      <div className="sm-surface-card flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-[#1F2937] px-6 py-4">
          <div>
            <h2 id="modal-item-manager-title" className="text-base font-semibold text-[#F8FAFC]">
              Gerenciar Itens Ativos (items_catalog)
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Ative ou desative itens individualmente ou em lote. Alterações são salvas direto no Supabase.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#F59E0B]/60 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#1E293B]"
          >
            Concluir &amp; Recarregar
          </button>
        </header>

        <div className="grid grid-cols-12 items-end gap-3 border-b border-[#1F2937] bg-[#0B0F19]/40 px-6 py-3.5">
          <div className="col-span-4">
            <label className="block text-[11px] font-medium text-[#94A3B8]">Buscar (Nome PT / EN / ID)</label>
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Ex.: Bolsa, Bag, T6_MAIN_SWORD..."
              className={INPUT_CLS}
            />
          </div>
          <div className="col-span-3">
            <label className="block text-[11px] font-medium text-[#94A3B8]">Categoria</label>
            <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className={INPUT_CLS}>
              <option value="all">Todas as categorias</option>
              {CATEGORIES.map((cat) => <option key={cat} value={cat}>{CATEGORY_LABELS[cat] ?? cat}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-[#94A3B8]">Tier</label>
            <select value={String(tier)} onChange={(e) => { setTier(e.target.value === 'all' ? 'all' : Number(e.target.value)); setPage(1); }} className={INPUT_CLS}>
              <option value="all">Todos</option>
              {TIERS.map((t) => <option key={t} value={t}>T{t}</option>)}
            </select>
          </div>
          <div className="col-span-3">
            <label className="block text-[11px] font-medium text-[#94A3B8]">Status</label>
            <select value={status} onChange={(e) => { setStatus(e.target.value as 'all' | 'active' | 'inactive'); setPage(1); }} className={INPUT_CLS}>
              <option value="all">Todos</option>
              <option value="active">Somente Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-[#1F2937] px-6 py-2.5 text-xs">
          <span className="text-[#94A3B8] tabular-nums">
            Resultados: <strong className="text-[#F8FAFC]">{formatSilver(totalMatched)}</strong> • Página {page} de {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={isSaving || items.length === 0} onClick={() => handleBatchToggle(true)} className="rounded border border-[#10B981]/40 bg-[#0B0F19] px-3 py-1 font-medium text-[#10B981] hover:bg-[#1E293B] disabled:opacity-40">
              Ativar Página ({items.length})
            </button>
            <button type="button" disabled={isSaving || items.length === 0} onClick={() => handleBatchToggle(false)} className="rounded border border-[#1F2937] bg-[#0B0F19] px-3 py-1 font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-40">
              Desativar Página
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="border-b border-[#1F2937] bg-[#EF4444]/10 px-6 py-2 text-xs text-[#EF4444]">
            {errorMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#1F2937]">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-[#94A3B8]">Consultando items_catalog no Supabase...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#94A3B8]">Nenhum item encontrado para os filtros selecionados.</div>
          ) : (
            items.map((item) => (
              <div key={item.item_id} className="sm-interactive-row flex items-center justify-between px-6 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[#1F2937] bg-[#0B0F19] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#F8FAFC] tabular-nums">
                      T{item.tier}.{item.enchantment}
                    </span>
                    <span className="font-medium text-[#F8FAFC]">{item.name_pt}</span>
                    <span className="rounded bg-[#0B0F19] px-2 py-0.5 text-[11px] text-[#94A3B8]">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-[#94A3B8]">{item.name_en} • {item.item_id}</p>
                </div>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleToggleSingle(item)}
                  className={`rounded-md border px-3 py-1 font-semibold transition-colors ${
                    item.is_active
                      ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25'
                      : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.is_active ? 'Ativo' : 'Ativar'}
                </button>
              </div>
            ))
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-[#1F2937] bg-[#0B0F19]/60 px-6 py-3 text-xs">
          <button type="button" disabled={page <= 1 || isLoading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40">
            ← Página Anterior
          </button>
          <span className="font-mono text-[#94A3B8] tabular-nums">{page} / {totalPages}</span>
          <button type="button" disabled={page >= totalPages || isLoading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40">
            Próxima Página →
          </button>
        </footer>
      </div>
    </div>
  );
}
