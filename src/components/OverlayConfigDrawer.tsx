'use client';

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

export interface OverlayConfigDrawerProps {
  filters: FlipFilterState;
  isLoading?: boolean;
  hasFullAccess?: boolean;
  onChange: (patch: Partial<FlipFilterState>) => void;
  onReset: () => void;
  onClose: () => void;
  onOpenPricing?: () => void;
}

const TIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const ENCHANTS = [0, 1, 2, 3, 4] as const;
const QUALITIES = [1, 2, 3, 4, 5] as const;
const MAX_MARGIN_OPTIONS = [
  { label: '100%', value: '100' },
  { label: '150%', value: '150' },
  { label: '200%', value: '200' },
  { label: '300%', value: '300' },
  { label: 'Sem limite', value: 'none' },
] as const;
const MAX_AGE_OPTIONS = [
  { label: 'Sem limite', value: 'all' },
  { label: 'Até 6h', value: 6 },
  { label: 'Até 12h', value: 12 },
  { label: 'Até 24h (1 dia)', value: 24 },
  { label: 'Até 48h (2 dias)', value: 48 },
] as const;

const INPUT_CLS =
  'mt-1 h-8 w-full rounded border border-[#1F2937] bg-[#0B0F19] px-2 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';
const LABEL_CLS = 'block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]';

function parseQualityValue(raw: string): Pick<FlipFilterState, 'quality' | 'excludeHighQuality'> {
  if (raw === 'q1-3') return { quality: 'q1-3', excludeHighQuality: true };
  if (raw === 'all') return { quality: 'all', excludeHighQuality: false };
  return { quality: Number(raw) as QualityFilterOption, excludeHighQuality: false };
}

function CompactSideSwitch({ value, directLabel, orderLabel, onSelect }: {
  value: OrderSide;
  directLabel: string;
  orderLabel: string;
  onSelect: (side: OrderSide) => void;
}) {
  return (
    <div className="mt-1 grid grid-cols-2 rounded border border-[#1F2937] bg-[#0B0F19] p-0.5 text-[11px]">
      {(['direct', 'order'] as const).map((side) => (
        <button key={side} type="button" onClick={() => onSelect(side)} className={`rounded px-1.5 py-1 font-medium transition-colors ${value === side ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}>
          {side === 'direct' ? directLabel : orderLabel}
        </button>
      ))}
    </div>
  );
}

/**
 * Abinha retrátil de configurações do Overlay (`460x640`), incluindo `Melhor Cidade` e `Filtrar Anomalias`,
 * aplicando bloqueio `30% – 50% (Plano Gratuito)` caso `hasFullAccess === false`.
 */
export function OverlayConfigDrawer({
  filters,
  isLoading = false,
  hasFullAccess = true,
  onChange,
  onReset,
  onClose,
  onOpenPricing,
}: OverlayConfigDrawerProps) {
  const qualityValue = filters.excludeHighQuality && filters.quality === 'all' ? 'q1-3' : String(filters.quality);
  const maxMarginValue = filters.maxMarginPercent === null ? 'none' : String(filters.maxMarginPercent);
  const guard = (patch: Partial<FlipFilterState>) => (hasFullAccess ? onChange(patch) : onOpenPricing?.());

  return (
    <section aria-label="Configurações e filtros do overlay" className="shrink-0 border-b border-[#1F2937] bg-[#111827] px-3.5 py-3 text-xs shadow-lg">
      <div className="flex items-center justify-between border-b border-[#1F2937] pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">Filtros &amp; Anomalias</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={filters.antiOutlierEnabled}
            onClick={() => guard({ antiOutlierEnabled: !filters.antiOutlierEnabled })}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
              filters.antiOutlierEnabled ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]' : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8]'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${filters.antiOutlierEnabled ? 'bg-[#10B981]' : 'bg-[#94A3B8]/50'}`} />
            <span>{filters.antiOutlierEnabled ? 'Filtrar Anomalias: Ativo' : 'Filtrar Anomalias: Inativo'}</span>
          </button>
          <button type="button" onClick={onReset} className="rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">Limpar</button>
          <button type="button" onClick={onClose} className="rounded border border-[#F59E0B]/50 bg-[#0B0F19] px-2 py-0.5 text-[11px] font-semibold text-[#F59E0B] hover:bg-[#1E293B]">Fechar</button>
        </div>
      </div>

      <div className="mt-2.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="ov-buy-city" className={LABEL_CLS}>Origem</label>
            <select id="ov-buy-city" value={filters.buyCity} onChange={(e) => onChange({ buyCity: e.target.value as BuyCityOption })} className={INPUT_CLS}>
              <option value={BEST_CITY_ORIGIN}>★ Melhor Cidade</option>
              {REAL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
            <CompactSideSwitch value={filters.buySide} directLabel="Compra Direta" orderLabel="Ordem Compra" onSelect={(buySide) => onChange({ buySide })} />
          </div>
          <div>
            <label htmlFor="ov-sell-city" className={LABEL_CLS}>Destino</label>
            <select id="ov-sell-city" value={filters.sellCity} onChange={(e) => onChange({ sellCity: e.target.value as SellCity })} className={INPUT_CLS}>
              {ALL_SELL_CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
            <CompactSideSwitch value={filters.sellSide} directLabel="Venda Direta" orderLabel="Ordem Venda" onSelect={(sellSide) => onChange({ sellSide })} />
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-6">
            <label htmlFor="ov-search" className={LABEL_CLS}>Buscar Item</label>
            <input id="ov-search" type="text" value={filters.search} onChange={(e) => onChange({ search: e.target.value })} placeholder="Ex.: Machado, Capuz..." className={`${INPUT_CLS} placeholder-[#94A3B8]/60`} />
          </div>
          <div className="col-span-3">
            <label htmlFor="ov-tier" className={LABEL_CLS}>Tier</label>
            <select id="ov-tier" disabled={!hasFullAccess} value={String(filters.tier)} onChange={(e) => guard({ tier: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={`${INPUT_CLS} disabled:opacity-50`}>
              <option value="all">Todos</option>
              {TIERS.map((t) => <option key={t} value={t}>T{t}</option>)}
            </select>
          </div>
          <div className="col-span-3">
            <label htmlFor="ov-enchant" className={LABEL_CLS}>Encant.</label>
            <select id="ov-enchant" disabled={!hasFullAccess} value={String(filters.enchantment)} onChange={(e) => guard({ enchantment: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={`${INPUT_CLS} disabled:opacity-50`}>
              <option value="all">Todos</option>
              {ENCHANTS.map((enc) => <option key={enc} value={enc}>.{enc}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-6">
            <label htmlFor="ov-quality" className={LABEL_CLS}>Qualidade</label>
            <select id="ov-quality" disabled={!hasFullAccess} value={qualityValue} onChange={(e) => guard(parseQualityValue(e.target.value))} className={`${INPUT_CLS} disabled:opacity-50`}>
              <option value="q1-3">Q1–Q3 (Sem Excelente/Obra-prima)</option>
              <option value="all">Todas (1–5)</option>
              {QUALITIES.map((q) => <option key={q} value={q}>{q} • {QUALITY_LABELS[q]}</option>)}
            </select>
          </div>
          {hasFullAccess ? (
            <>
              <div className="col-span-3">
                <label htmlFor="ov-margin" className={LABEL_CLS}>Mín %</label>
                <input id="ov-margin" type="number" min={0} step={1} value={filters.minMargin} onChange={(e) => onChange({ minMargin: Math.max(0, Number(e.target.value) || 0) })} className={`${INPUT_CLS} tabular-nums`} />
              </div>
              <div className="col-span-3">
                <label htmlFor="ov-max-margin" className={LABEL_CLS}>Margem Máx %</label>
                <select id="ov-max-margin" value={maxMarginValue} onChange={(e) => onChange({ maxMarginPercent: e.target.value === 'none' ? null : Number(e.target.value) })} className={`${INPUT_CLS} tabular-nums`}>
                  {MAX_MARGIN_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
            </>
          ) : (
            <div className="col-span-6">
              <span className={LABEL_CLS}>Margem Mín / Máx</span>
              <button type="button" onClick={onOpenPricing} className="mt-1 flex h-8 w-full items-center justify-center gap-1.5 rounded border border-[#F59E0B]/45 bg-[#0B0F19] px-2 text-[11px] font-semibold text-[#F59E0B] tabular-nums hover:bg-[#1E293B]">
                <span>🔒 30% – 50% (Plano Gratuito)</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-2 pt-1">
          <div className="flex-1">
            <label htmlFor="ov-age" className={LABEL_CLS}>Idade Máxima</label>
            <select id="ov-age" disabled={!hasFullAccess} value={String(filters.maxAgeHours)} onChange={(e) => guard({ maxAgeHours: e.target.value === 'all' ? 'all' : Number(e.target.value) })} className={`${INPUT_CLS} disabled:opacity-50`}>
              {MAX_AGE_OPTIONS.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
            </select>
          </div>
          <button type="button" onClick={onClose} className="h-8 rounded border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-3.5 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/25">
            {isLoading ? 'Atualizando...' : 'Concluir'}
          </button>
        </div>
      </div>
    </section>
  );
}
