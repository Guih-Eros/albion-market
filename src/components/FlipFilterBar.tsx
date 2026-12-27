'use client';

import type { ReactNode } from 'react';
import {
  ALL_SELL_CITIES,
  BEST_CITY_ORIGIN,
  QUALITY_LABELS,
  REAL_CITIES,
  type BuyCityOption,
  type FlipFilterState,
  type OrderSide,
  type QualityFilterOption,
  type SellCity,
} from '@/types/market';

export interface FlipFilterBarProps {
  filters: FlipFilterState;
  isLoading: boolean;
  isPro: boolean;
  overlaySlot?: ReactNode;
  onChange: (patch: Partial<FlipFilterState>) => void;
  onReset: () => void;
  onRefresh: () => void;
  onOpenPricing: () => void;
}

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const ENCHANTS = [0, 1, 2, 3, 4] as const;
const QUALITIES = [1, 2, 3, 4, 5] as const;
const MAX_MARGIN_OPTIONS = [
  { label: '100%', value: '100' }, { label: '150%', value: '150' }, { label: '200%', value: '200' },
  { label: '300%', value: '300' }, { label: 'Sem limite', value: 'none' },
] as const;
const MAX_AGE_OPTIONS = [
  { label: 'Sem limite', value: 'all' },
  { label: 'Até 6h', value: 6 },
  { label: 'Até 12h', value: 12 },
  { label: 'Até 24h (1 dia)', value: 24 },
  { label: 'Até 48h (2 dias)', value: 48 },
] as const;

const FIELD_CLS = 'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';
const LABEL_CLS = 'flex items-center justify-between text-[11px] font-medium text-[#94A3B8]';
const ROUTE_LABEL_CLS = 'block text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]';

function parseQualityValue(raw: string): Pick<FlipFilterState, 'quality' | 'excludeHighQuality'> {
  if (raw === 'q1-3') return { quality: 'q1-3', excludeHighQuality: true };
  if (raw === 'all') return { quality: 'all', excludeHighQuality: false };
  return { quality: Number(raw) as QualityFilterOption, excludeHighQuality: false };
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3 shrink-0 text-[#F59E0B]">
      <rect x="4" y="11" width="16" height="10" rx="2" /><path strokeLinecap="round" d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function ProTag() {
  return <span className="rounded bg-[#F59E0B]/15 px-1 py-0.5 text-[9px] font-bold text-[#F59E0B]">PREMIUM</span>;
}

function SideToggle({ value, directLabel, orderLabel, onSelect }: {
  value: OrderSide;
  directLabel: string;
  orderLabel: string;
  onSelect: (side: OrderSide) => void;
}) {
  return (
    <div className="grid grid-cols-2 rounded-md border border-[#1F2937] bg-[#0B0F19] p-0.5 text-xs">
      {(['direct', 'order'] as const).map((side) => (
        <button key={side} type="button" onClick={() => onSelect(side)} className={`rounded px-2.5 py-1.5 font-medium transition-colors ${value === side ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}>
          {side === 'direct' ? directLabel : orderLabel}
        </button>
      ))}
    </div>
  );
}

/**
 * Barra de filtros: inclui origem `Melhor Cidade`, proteção `Filtrar Anomalias`, botão `Overlay`
 * imediatamente ao lado e trava a faixa `30% – 50%` no Plano Gratuito.
 */
export function FlipFilterBar({ filters, isLoading, isPro, overlaySlot, onChange, onReset, onRefresh, onOpenPricing }: FlipFilterBarProps) {
  const qualityValue = filters.excludeHighQuality && filters.quality === 'all' ? 'q1-3' : String(filters.quality);
  const maxMarginValue = filters.maxMarginPercent === null ? 'none' : String(filters.maxMarginPercent);
  const guardPro = (patch: Partial<FlipFilterState>) => (isPro ? onChange(patch) : onOpenPricing());

  return (
    <section aria-label="Filtros de rota e arbitragem" className="sm-surface-card space-y-4 p-5">
      <div className="flex items-end justify-between gap-4 border-b border-[#1F2937] pb-4">
        <div className="flex items-end gap-4">
          <div className="flex items-end gap-2">
            <div className="w-44">
              <label htmlFor="select-buy-city" className={ROUTE_LABEL_CLS}>Origem</label>
              <select id="select-buy-city" value={filters.buyCity} onChange={(e) => onChange({ buyCity: e.target.value as BuyCityOption })} className={FIELD_CLS}>
                <option value={BEST_CITY_ORIGIN}>★ Melhor Cidade</option>
                {REAL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </div>
            <SideToggle value={filters.buySide} directLabel="Compra Direta" orderLabel="Ordem de Compra" onSelect={(buySide) => onChange({ buySide })} />
          </div>

          <span aria-hidden="true" className="pb-2 font-mono text-sm text-[#F59E0B]">→</span>

          <div className="flex items-end gap-2">
            <div className="w-44">
              <label htmlFor="select-sell-city" className={ROUTE_LABEL_CLS}>Destino</label>
              <select id="select-sell-city" value={filters.sellCity} onChange={(e) => onChange({ sellCity: e.target.value as SellCity })} className={FIELD_CLS}>
                {ALL_SELL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </div>
            <SideToggle value={filters.sellSide} directLabel="Venda Direta" orderLabel="Ordem de Venda" onSelect={(sellSide) => onChange({ sellSide })} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="btn-toggle-anti-outlier"
            type="button"
            aria-pressed={filters.antiOutlierEnabled}
            onClick={() => guardPro({ antiOutlierEnabled: !filters.antiOutlierEnabled })}
            className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-semibold transition-colors ${
              filters.antiOutlierEnabled
                ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25'
                : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${filters.antiOutlierEnabled ? 'bg-[#10B981]' : 'bg-[#94A3B8]/50'}`} />
            <span>{filters.antiOutlierEnabled ? 'Filtrar Anomalias: Ativo' : 'Filtrar Anomalias: Inativo'}</span>
            {!isPro && <ProTag />}
          </button>

          {overlaySlot}

          <button id="btn-refresh-prices" type="button" onClick={onRefresh} disabled={isLoading} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-50">
            <span>{isLoading ? '...' : '↻'}</span>
            <span>Atualizar</span>
          </button>
          <button id="btn-reset-filters" type="button" onClick={onReset} className="inline-flex h-9 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">
            Limpar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 items-end gap-3">
        <div className="col-span-3">
          <label htmlFor="input-flip-search" className={LABEL_CLS}><span>Buscar Item</span></label>
          <input id="input-flip-search" type="text" value={filters.search} onChange={(e) => onChange({ search: e.target.value })} placeholder="Ex.: Capuz de Clérigo, Cleric Cowl..." className={`${FIELD_CLS} placeholder-[#94A3B8]/60`} />
        </div>
        <div className="col-span-1">
          <label htmlFor="select-tier" className={LABEL_CLS}><span>Tier</span>{!isPro && <LockIcon />}</label>
          <select id="select-tier" value={String(filters.tier)} onClick={() => { if (!isPro) onOpenPricing(); }} onChange={(e) => guardPro({ tier: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            <option value="all">Todos</option>
            {TIERS.map((t) => <option key={t} value={t}>T{t}</option>)}
          </select>
        </div>
        <div className="col-span-1">
          <label htmlFor="select-enchantment" className={LABEL_CLS}><span>Encant.</span>{!isPro && <LockIcon />}</label>
          <select id="select-enchantment" value={String(filters.enchantment)} onClick={() => { if (!isPro) onOpenPricing(); }} onChange={(e) => guardPro({ enchantment: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            <option value="all">Todos</option>
            {ENCHANTS.map((enc) => <option key={enc} value={enc}>.{enc}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label htmlFor="select-quality" className={LABEL_CLS}><span>Qualidade</span>{!isPro && <ProTag />}</label>
          <select id="select-quality" value={qualityValue} onClick={() => { if (!isPro) onOpenPricing(); }} onChange={(e) => guardPro(parseQualityValue(e.target.value))} className={FIELD_CLS}>
            <option value="q1-3">Q1–Q3 (Padrão)</option>
            <option value="all">Todas (1–5)</option>
            {QUALITIES.map((q) => <option key={q} value={q}>{q} • {QUALITY_LABELS[q]}</option>)}
          </select>
        </div>

        {isPro ? (
          <>
            <div className="col-span-1">
              <label htmlFor="input-min-margin" className={LABEL_CLS}><span>Margem Mín %</span></label>
              <input id="input-min-margin" type="number" min={0} step={1} value={filters.minMargin} onChange={(e) => onChange({ minMargin: Math.max(0, Number(e.target.value) || 0) })} className={`${FIELD_CLS} tabular-nums`} />
            </div>
            <div className="col-span-2">
              <label htmlFor="select-max-margin" className={LABEL_CLS}><span>Margem Máx %</span></label>
              <select id="select-max-margin" value={maxMarginValue} onChange={(e) => onChange({ maxMarginPercent: e.target.value === 'none' ? null : Number(e.target.value) })} className={`${FIELD_CLS} tabular-nums`}>
                {MAX_MARGIN_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
          </>
        ) : (
          <div className="col-span-3">
            <span className={LABEL_CLS}><span>Margem Mín / Máx</span><ProTag /></span>
            <button type="button" onClick={onOpenPricing} title="Clique para desbloquear todas as margens no plano Premium" className="mt-1 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-[#F59E0B]/45 bg-[#0B0F19] px-2.5 text-xs font-semibold text-[#F59E0B] tabular-nums hover:bg-[#1E293B]">
              <LockIcon />
              <span>30% – 50% (Plano Gratuito)</span>
            </button>
          </div>
        )}

        <div className="col-span-2">
          <label htmlFor="select-max-age" className={LABEL_CLS}><span>Idade Máxima</span>{!isPro && <LockIcon />}</label>
          <select id="select-max-age" value={String(filters.maxAgeHours)} onClick={() => { if (!isPro) onOpenPricing(); }} onChange={(e) => guardPro({ maxAgeHours: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={FIELD_CLS}>
            {MAX_AGE_OPTIONS.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
          </select>
        </div>
      </div>
    </section>
  );
}
