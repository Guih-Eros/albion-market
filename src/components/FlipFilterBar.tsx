'use client';

import type { ReactNode } from 'react';
import {
  ALL_SELL_CITIES,
  QUALITY_LABELS,
  REAL_CITIES,
  type FlipFilterState,
  type OrderSide,
  type RealCity,
  type SellCity,
} from '@/types/market';

export interface FlipFilterBarProps {
  filters: FlipFilterState;
  activeItemCount: number;
  opportunityCount: number;
  isLoading: boolean;
  onChange: (patch: Partial<FlipFilterState>) => void;
  onReset: () => void;
  onRefresh: () => void;
  onOpenItemManager: () => void;
  onOpenOverlay?: () => void;
  overlaySlot?: ReactNode;
}

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const ENCHANTS = [0, 1, 2, 3, 4] as const;
const QUALITIES = [1, 2, 3, 4, 5] as const;
const MAX_AGE_OPTIONS = [
  { label: 'Qualquer idade', value: 'all' },
  { label: 'Até 1 h', value: 1 },
  { label: 'Até 2 h (fresh)', value: 2 },
  { label: 'Até 6 h', value: 6 },
  { label: 'Até 12 h', value: 12 },
  { label: 'Até 24 h', value: 24 },
] as const;

const FIELD_CLS =
  'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';

function SideToggle({ value, directLabel, orderLabel, onSelect }: {
  value: OrderSide;
  directLabel: string;
  orderLabel: string;
  onSelect: (side: OrderSide) => void;
}) {
  return (
    <div className="grid grid-cols-2 rounded-md border border-[#1F2937] bg-[#0B0F19] p-0.5 text-xs">
      {(['direct', 'order'] as const).map((side) => (
        <button
          key={side}
          type="button"
          onClick={() => onSelect(side)}
          className={`rounded px-2.5 py-1.5 font-medium transition-colors ${
            value === side ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          {side === 'direct' ? directLabel : orderLabel}
        </button>
      ))}
    </div>
  );
}

export function FlipFilterBar({
  filters,
  activeItemCount,
  opportunityCount,
  isLoading,
  onChange,
  onReset,
  onRefresh,
  onOpenItemManager,
  onOpenOverlay,
  overlaySlot,
}: FlipFilterBarProps) {
  return (
    <section aria-label="Filtros de rota e arbitragem" className="sm-surface-card space-y-4 p-5">
      <div className="flex items-center justify-between border-b border-[#1F2937] pb-4">
        <div className="flex items-center gap-5">
          <div className="flex items-end gap-2.5">
            <div className="w-44">
              <label htmlFor="select-buy-city" className="block text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Origem (7 Cidades Reais)
              </label>
              <select id="select-buy-city" value={filters.buyCity} onChange={(e) => onChange({ buyCity: e.target.value as RealCity })} className={FIELD_CLS}>
                {REAL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </div>
            <SideToggle value={filters.buySide} directLabel="Compra Direta" orderLabel="Ordem de Compra" onSelect={(buySide) => onChange({ buySide })} />
          </div>

          <span aria-hidden="true" className="pt-4 font-mono text-sm text-[#F59E0B]">→</span>

          <div className="flex items-end gap-2.5">
            <div className="w-48">
              <label htmlFor="select-sell-city" className="block text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Destino (Venda + Black Market)
              </label>
              <select id="select-sell-city" value={filters.sellCity} onChange={(e) => onChange({ sellCity: e.target.value as SellCity })} className={FIELD_CLS}>
                {ALL_SELL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </div>
            <SideToggle value={filters.sellSide} directLabel="Venda Direta" orderLabel="Ordem de Venda" onSelect={(sellSide) => onChange({ sellSide })} />
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-4">
          <button
            id="btn-manage-active-items"
            type="button"
            onClick={onOpenItemManager}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#F59E0B]/50 bg-[#0B0F19] px-3.5 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#1E293B]"
          >
            <span>Gerenciar Itens Ativos</span>
            <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">{activeItemCount}</span>
          </button>

          {overlaySlot ?? (
            <button
              id="btn-open-overlay"
              type="button"
              onClick={onOpenOverlay}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1E293B]"
            >
              <span>Abrir Overlay</span>
              <span className="font-mono text-[11px] text-[#10B981] tabular-nums">({opportunityCount})</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-12 items-end gap-3">
        <div className="col-span-3">
          <label htmlFor="input-flip-search" className="block text-[11px] font-medium text-[#94A3B8]">Buscar Item (PT / EN / ID)</label>
          <input id="input-flip-search" type="text" value={filters.search} onChange={(e) => onChange({ search: e.target.value })} placeholder="Ex.: Capuz de Clérigo, Cleric Cowl..." className={`${FIELD_CLS} placeholder-[#94A3B8]/60`} />
        </div>

        <div className="col-span-1">
          <label htmlFor="select-tier" className="block text-[11px] font-medium text-[#94A3B8]">Tier</label>
          <select id="select-tier" value={String(filters.tier)} onChange={(e) => onChange({ tier: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            <option value="all">Todos</option>
            {TIERS.map((t) => <option key={t} value={t}>T{t}</option>)}
          </select>
        </div>

        <div className="col-span-2">
          <label htmlFor="select-enchantment" className="block text-[11px] font-medium text-[#94A3B8]">Encantamento</label>
          <select id="select-enchantment" value={String(filters.enchantment)} onChange={(e) => onChange({ enchantment: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            <option value="all">Todos (.0–.4)</option>
            {ENCHANTS.map((enc) => <option key={enc} value={enc}>.{enc}</option>)}
          </select>
        </div>

        <div className="col-span-2">
          <label htmlFor="select-quality" className="block text-[11px] font-medium text-[#94A3B8]">Qualidade</label>
          <select id="select-quality" value={String(filters.quality)} onChange={(e) => onChange({ quality: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            <option value="all">Todas (1–5)</option>
            {QUALITIES.map((q) => <option key={q} value={q}>{q} • {QUALITY_LABELS[q]}</option>)}
          </select>
        </div>

        <div className="col-span-1">
          <label htmlFor="input-min-margin" className="block text-[11px] font-medium text-[#94A3B8]">Margem %</label>
          <input id="input-min-margin" type="number" min={0} step={1} value={filters.minMargin} onChange={(e) => onChange({ minMargin: Math.max(0, Number(e.target.value) || 0) })} className={`${FIELD_CLS} tabular-nums`} />
        </div>

        <div className="col-span-2">
          <label htmlFor="select-max-age" className="block text-[11px] font-medium text-[#94A3B8]">Idade Máx. Preço</label>
          <select id="select-max-age" value={String(filters.maxAgeHours)} onChange={(e) => onChange({ maxAgeHours: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            {MAX_AGE_OPTIONS.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
          </select>
        </div>

        <div className="col-span-1 flex items-center gap-1.5">
          <button id="btn-refresh-prices" type="button" onClick={onRefresh} disabled={isLoading} title="Atualizar preços" className="inline-flex h-9 flex-1 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] text-xs font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-50">
            {isLoading ? '...' : '↻'}
          </button>
          <button id="btn-reset-filters" type="button" onClick={onReset} title="Limpar filtros" className="inline-flex h-9 flex-1 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] text-xs font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">
            Limpar
          </button>
        </div>
      </div>
    </section>
  );
}
