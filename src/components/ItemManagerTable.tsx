'use client';
/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { CATEGORY_LABELS, type CatalogItem } from '@/types/market';

export interface ItemManagerTableProps {
  items: CatalogItem[];
  selectedIds: Set<string>;
  isHiddenView: boolean;
  isLoading: boolean;
  savingIds: Set<string>;
  isBatchSaving: boolean;
  onToggleSelect: (itemId: string) => void;
  onToggleSelectAllPage: () => void;
  onToggleActive: (item: CatalogItem) => void;
  onHideItem: (item: CatalogItem) => void;
  onUnhideItem: (item: CatalogItem) => void;
}

function CatalogItemIcon({ itemId, tier, enchantment, name }: {
  itemId: string;
  tier: number;
  enchantment: number;
  name: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#1F2937] bg-[#0B0F19] font-mono text-[10px] font-semibold text-[#94A3B8] tabular-nums">
        T{tier}.{enchantment}
      </div>
    );
  }

  return (
    <img
      src={`https://render.albiononline.com/v1/item/${encodeURIComponent(itemId)}.png?quality=1&size=64`}
      alt={name}
      width={36}
      height={36}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-9 w-9 shrink-0 rounded border border-[#1F2937] bg-[#0B0F19] object-contain p-0.5"
    />
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-6.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.85 21.85 0 0 1-2.16 3.19" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" strokeLinecap="round" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Tabela paginada do modal de gerenciamento de itens (`items_catalog`), com seleção
 * por checkbox, switch de `is_active` e ações individuais de `Ocultar` / `Reexibir`.
 */
export function ItemManagerTable({
  items,
  selectedIds,
  isHiddenView,
  isLoading,
  savingIds,
  isBatchSaving,
  onToggleSelect,
  onToggleSelectAllPage,
  onToggleActive,
  onHideItem,
  onUnhideItem,
}: ItemManagerTableProps) {
  const allSelected = items.length > 0 && items.every((item) => selectedIds.has(item.item_id));

  if (isLoading) {
    return (
      <div className="flex-1 divide-y divide-[#1F2937] overflow-y-auto">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="flex animate-pulse items-center justify-between px-6 py-3">
            <div className="flex items-center gap-3">
              <div className="h-4 w-4 rounded bg-[#1E293B]" />
              <div className="h-9 w-9 rounded bg-[#1E293B]" />
              <div className="space-y-1.5">
                <div className="h-3 w-48 rounded bg-[#1E293B]" />
                <div className="h-2.5 w-32 rounded bg-[#1F2937]" />
              </div>
            </div>
            <div className="h-6 w-28 rounded bg-[#1E293B]" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-center text-xs text-[#94A3B8]">
        {isHiddenView
          ? 'Nenhum item oculto encontrado para os filtros selecionados.'
          : 'Nenhum item encontrado para os filtros selecionados.'}
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 border-b border-[#1F2937] bg-[#0B0F19] text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
          <tr>
            <th className="w-10 px-4 py-2.5 text-center">
              <input type="checkbox" checked={allSelected} onChange={onToggleSelectAllPage} aria-label="Selecionar todos da página" className="h-4 w-4 cursor-pointer accent-[#F59E0B]" />
            </th>
            <th className="px-3 py-2.5">Item</th>
            <th className="w-32 px-3 py-2.5">Categoria</th>
            <th className="w-20 px-3 py-2.5 text-center">Tier</th>
            <th className="w-32 px-3 py-2.5 text-center">Monitoramento</th>
            <th className="w-28 px-4 py-2.5 text-right">Visibilidade</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#1F2937]">
          {items.map((item) => {
            const checked = selectedIds.has(item.item_id);
            const isRowBusy = isBatchSaving || savingIds.has(item.item_id);
            return (
              <tr key={item.item_id} className={`sm-interactive-row ${checked ? 'bg-[#1E293B]/60' : ''}`}>
                <td className="px-4 py-2.5 text-center">
                  <input type="checkbox" checked={checked} disabled={isRowBusy} onChange={() => onToggleSelect(item.item_id)} aria-label={`Selecionar ${item.name_pt}`} className="h-4 w-4 cursor-pointer accent-[#F59E0B] disabled:opacity-40" />
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-3">
                    <CatalogItemIcon itemId={item.item_id} tier={item.tier} enchantment={item.enchantment} name={item.name_pt} />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#F8FAFC]">{item.name_pt}</p>
                      <p className="truncate font-mono text-[10px] text-[#94A3B8]">{item.name_en} • {item.item_id}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-block rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 text-[11px] text-[#94A3B8]">
                    {CATEGORY_LABELS[item.category] ?? item.category}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span className="inline-block rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F8FAFC] tabular-nums">
                    T{item.tier}.{item.enchantment}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center">
                  {isHiddenView ? (
                    <span className="inline-block rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 text-[11px] text-[#94A3B8]">Oculto</span>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.is_active}
                      aria-label={`Alternar monitoramento de ${item.name_pt}`}
                      disabled={isRowBusy}
                      onClick={() => onToggleActive(item)}
                      className={`relative inline-flex h-5 w-10 items-center rounded-full border transition-colors disabled:opacity-40 ${
                        item.is_active ? 'border-[#10B981]/60 bg-[#10B981]/30' : 'border-[#1F2937] bg-[#0B0F19]'
                      }`}
                    >
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${item.is_active ? 'translate-x-5 bg-[#10B981]' : 'translate-x-0.5 bg-[#94A3B8]'}`} />
                    </button>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {isHiddenView ? (
                    <button type="button" disabled={isRowBusy} onClick={() => onUnhideItem(item)} className="inline-flex items-center gap-1.5 rounded border border-[#10B981]/40 bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-[#10B981] transition-colors hover:bg-[#1E293B] disabled:opacity-40">
                      <EyeIcon />
                      <span>Reexibir</span>
                    </button>
                  ) : (
                    <button type="button" disabled={isRowBusy} onClick={() => onHideItem(item)} title={`Ocultar ${item.name_pt}`} className="inline-flex items-center gap-1.5 rounded border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:border-[#F97316]/50 hover:bg-[#1E293B] hover:text-[#F97316] disabled:opacity-40">
                      <EyeOffIcon />
                      <span>Ocultar</span>
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
