'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ItemManagerTable } from '@/components/ItemManagerTable';
import { formatSilver } from '@/lib/formatters';
import { searchCatalogPage, updateCatalogItemsFlags } from '@/lib/marketApi';
import { CATEGORY_LABELS, type CatalogItem, type CatalogStatusFilter } from '@/types/market';

export interface ItemManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PAGE_SIZE = 50;
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const CATEGORIES = Object.keys(CATEGORY_LABELS);
const INPUT_CLS = 'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';
type Patch = { is_active?: boolean; is_hidden?: boolean };

export function ItemManagerModal({ isOpen, onClose }: ItemManagerModalProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | 'all'>('all');
  const [tier, setTier] = useState<number | 'all'>('all');
  const [status, setStatus] = useState<CatalogStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [isBatchSaving, setIsBatchSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'saving' | 'saved' | 'error'; text: string } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSaved = (text: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedback({ kind: 'saved', text });
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 2000);
  };

  const fetchPage = useCallback(async (targetPage = page) => {
    setIsLoading(true);
    const res = await searchCatalogPage({ search, category, tier, status, page: targetPage, pageSize: PAGE_SIZE });
    setItems(res.items);
    setTotalMatched(res.totalMatched);
    if (res.errorMessage) setFeedback({ kind: 'error', text: res.errorMessage });
    setIsLoading(false);
  }, [search, category, tier, status, page]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => { void fetchPage(page); }, 180);
    return () => clearTimeout(timer);
  }, [isOpen, fetchPage, page]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => () => { if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current); }, []);
  if (!isOpen) return null;

  const isHiddenView = status === 'hidden';
  const totalPages = Math.max(1, Math.ceil(totalMatched / PAGE_SIZE));
  const selectedCount = selectedIds.size;
  const resetFilterPage = () => { setPage(1); setSelectedIds(new Set()); };
  const handlePageChange = (nextPage: number) => { setPage(nextPage); setSelectedIds(new Set()); };
  const setRowBusy = (id: string, busy: boolean) => setSavingIds((p) => { const n = new Set(p); if (busy) n.add(id); else n.delete(id); return n; });
  const handleToggleSelect = (id: string) => setSelectedIds((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const handleToggleSelectAllPage = () => setSelectedIds((p) => (items.length > 0 && items.every((i) => p.has(i.item_id)) ? new Set() : new Set(items.map((i) => i.item_id))));

  const removeRowsAndMaybeRefetch = (removedIds: Set<string>) => {
    const nextTotal = Math.max(0, totalMatched - removedIds.size);
    const remaining = items.filter((r) => !removedIds.has(r.item_id));
    setItems(remaining);
    setTotalMatched(nextTotal);
    setSelectedIds((prev) => new Set([...prev].filter((id) => !removedIds.has(id))));
    if (remaining.length === 0 && nextTotal > 0) {
      const nextPage = Math.max(1, Math.min(page, Math.ceil(nextTotal / PAGE_SIZE)));
      if (nextPage !== page) setPage(nextPage); else void fetchPage(nextPage);
    }
  };

  const applySinglePatch = async (item: CatalogItem, patch: Patch, removeFromView: boolean, label: string) => {
    setRowBusy(item.item_id, true);
    setFeedback({ kind: 'saving', text: 'Salvando...' });
    const err = await updateCatalogItemsFlags([item.item_id], patch);
    setRowBusy(item.item_id, false);
    if (err) return setFeedback({ kind: 'error', text: err });
    if (removeFromView) removeRowsAndMaybeRefetch(new Set([item.item_id]));
    else setItems((prev) => prev.map((r) => (r.item_id === item.item_id ? { ...r, ...patch } : r)));
    showSaved(`✓ Salvo no Supabase (${label})`);
  };

  const applyBatchPatch = async (patch: Patch, removeFromView: boolean, label: string) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsBatchSaving(true);
    setFeedback({ kind: 'saving', text: 'Salvando...' });
    const err = await updateCatalogItemsFlags(ids, patch);
    setIsBatchSaving(false);
    if (err) return setFeedback({ kind: 'error', text: err });
    const idSet = new Set(ids);
    if (removeFromView) removeRowsAndMaybeRefetch(idSet);
    else { setItems((prev) => prev.map((r) => (idSet.has(r.item_id) ? { ...r, ...patch } : r))); setSelectedIds(new Set()); }
    showSaved(`✓ Salvo no Supabase (${ids.length} ${label})`);
  };

  const pillCls = feedback?.kind === 'saving' ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]' : feedback?.kind === 'saved' ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]' : 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]';

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="modal-item-manager-title" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-6 backdrop-blur-sm">
      <div className="sm-surface-card flex h-[84vh] w-full max-w-6xl flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-[#1F2937] px-6 py-4">
          <div>
            <h2 id="modal-item-manager-title" className="text-base font-semibold text-[#F8FAFC]">Gerenciar Itens Ativos (items_catalog)</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">Ative, desative ou oculte itens individualmente ou em lote direto no Supabase.</p>
          </div>
          <div className="flex items-center gap-3">
            {feedback && <span role="status" className={`rounded border px-2.5 py-1 text-xs font-medium ${pillCls}`}>{feedback.text}</span>}
            <button type="button" onClick={onClose} className="rounded-md border border-[#F59E0B]/60 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#1E293B]">Concluir &amp; Recarregar</button>
          </div>
        </header>

        <div className="grid grid-cols-12 items-end gap-3 border-b border-[#1F2937] bg-[#0B0F19]/40 px-6 py-3.5">
          <div className="col-span-4">
            <label htmlFor="mgr-search" className="block text-[11px] font-medium text-[#94A3B8]">Buscar (Nome PT / EN / ID)</label>
            <input id="mgr-search" type="text" value={search} onChange={(e) => { setSearch(e.target.value); resetFilterPage(); }} placeholder="Ex.: Bolsa, Bag, T6_MAIN_SWORD..." className={INPUT_CLS} />
          </div>
          <div className="col-span-3">
            <label htmlFor="mgr-category" className="block text-[11px] font-medium text-[#94A3B8]">Categoria</label>
            <select id="mgr-category" value={category} onChange={(e) => { setCategory(e.target.value); resetFilterPage(); }} className={INPUT_CLS}>
              <option value="all">Todas as categorias</option>
              {CATEGORIES.map((cat) => <option key={cat} value={cat}>{CATEGORY_LABELS[cat] ?? cat}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label htmlFor="mgr-tier" className="block text-[11px] font-medium text-[#94A3B8]">Tier</label>
            <select id="mgr-tier" value={String(tier)} onChange={(e) => { setTier(e.target.value === 'all' ? 'all' : Number(e.target.value)); resetFilterPage(); }} className={INPUT_CLS}>
              <option value="all">Todos</option>
              {TIERS.map((t) => <option key={t} value={t}>T{t}</option>)}
            </select>
          </div>
          <div className="col-span-3">
            <label htmlFor="mgr-status" className="block text-[11px] font-medium text-[#94A3B8]">Status</label>
            <select id="mgr-status" value={status} onChange={(e) => { setStatus(e.target.value as CatalogStatusFilter); resetFilterPage(); }} className={INPUT_CLS}>
              <option value="all">Todos</option>
              <option value="active">Somente Ativos</option>
              <option value="inactive">Inativos</option>
              <option value="hidden">Ocultos</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-[#1F2937] px-6 py-2.5 text-xs">
          <div className="flex items-center gap-3 text-[#94A3B8] tabular-nums">
            <span>Itens filtrados: <strong className="text-[#F8FAFC]">{formatSilver(totalMatched)}</strong></span>
            <span className="text-[#1F2937]">|</span>
            <span>Selecionados: <strong className="text-[#F59E0B]">{formatSilver(selectedCount)}</strong></span>
          </div>
          <div className="flex items-center gap-2">
            {isHiddenView ? (
              <button type="button" disabled={isBatchSaving || selectedCount === 0} onClick={() => applyBatchPatch({ is_hidden: false }, true, 'reexibidos')} className="rounded border border-[#10B981]/40 bg-[#0B0F19] px-3 py-1 font-medium text-[#10B981] hover:bg-[#1E293B] disabled:opacity-40">Reexibir selecionados</button>
            ) : (
              <>
                <button type="button" disabled={isBatchSaving || selectedCount === 0} onClick={() => applyBatchPatch({ is_active: true }, status === 'inactive', 'ativados')} className="rounded border border-[#10B981]/40 bg-[#0B0F19] px-3 py-1 font-medium text-[#10B981] hover:bg-[#1E293B] disabled:opacity-40">Ativar selecionados</button>
                <button type="button" disabled={isBatchSaving || selectedCount === 0} onClick={() => applyBatchPatch({ is_active: false }, status === 'active', 'desativados')} className="rounded border border-[#1F2937] bg-[#0B0F19] px-3 py-1 font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-40">Desativar selecionados</button>
                <button type="button" disabled={isBatchSaving || selectedCount === 0} onClick={() => applyBatchPatch({ is_hidden: true, is_active: false }, true, 'ocultados')} className="rounded border border-[#F97316]/40 bg-[#0B0F19] px-3 py-1 font-medium text-[#F97316] hover:bg-[#1E293B] disabled:opacity-40">Ocultar selecionados</button>
              </>
            )}
          </div>
        </div>

        <ItemManagerTable
          items={items}
          selectedIds={selectedIds}
          isHiddenView={isHiddenView}
          isLoading={isLoading}
          savingIds={savingIds}
          isBatchSaving={isBatchSaving}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAllPage={handleToggleSelectAllPage}
          onToggleActive={(item) => void applySinglePatch(item, { is_active: !item.is_active }, (!item.is_active && status === 'inactive') || (item.is_active && status === 'active'), item.is_active ? 'desativado' : 'ativado')}
          onHideItem={(item) => void applySinglePatch(item, { is_hidden: true, is_active: false }, true, 'ocultado')}
          onUnhideItem={(item) => void applySinglePatch(item, { is_hidden: false }, true, 'reexibido')}
        />

        <footer className="flex items-center justify-between border-t border-[#1F2937] bg-[#0B0F19]/60 px-6 py-3 text-xs">
          <button type="button" disabled={page <= 1 || isLoading} onClick={() => handlePageChange(Math.max(1, page - 1))} className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40">← Anterior</button>
          <span className="font-mono text-[#94A3B8] tabular-nums">Página {page} de {totalPages}</span>
          <button type="button" disabled={page >= totalPages || isLoading} onClick={() => handlePageChange(Math.min(totalPages, page + 1))} className="rounded border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40">Próxima →</button>
        </footer>
      </div>
    </div>
  );
}
