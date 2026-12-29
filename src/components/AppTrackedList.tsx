'use client';

import { useMemo } from 'react';
import { sanitizeAlbionItemName } from '@/components/CopyItemButton';
import { formatRelativeTime, formatSilver } from '@/lib/formatters';
import type { AppTrackedMarketItem } from '@/lib/screenOcrParser';
import { QUALITY_LABELS, type FlipOpportunity } from '@/types/market';

export interface AppTrackedListProps {
  items: readonly AppTrackedMarketItem[];
  opportunities: readonly FlipOpportunity[];
  isLoading: boolean;
  onRefresh: () => void;
}

/**
 * Exibe em tempo real os itens rastreados e enviados pelo Aplicativo Desktop (`SilverMaker-Windows.exe`)
 * para `POST /api/ingest/prices`, resolvendo o nome em português quando presente nas ofertas.
 */
export function AppTrackedList({
  items,
  opportunities,
  isLoading,
  onRefresh,
}: AppTrackedListProps) {
  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of opportunities) {
      if (!map.has(o.item_id)) map.set(o.item_id, sanitizeAlbionItemName(o.name_pt));
    }
    return map;
  }, [opportunities]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[#1F2937] bg-[#111827] px-2.5 py-1.5 text-[11px] text-[#94A3B8]">
        <span>Itens enviados pelo SilverMaker Desktop</span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 text-[10px] font-semibold text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-50"
        >
          {isLoading ? '...' : '↻ Atualizar'}
        </button>
      </div>

      <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1">
        {items.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#94A3B8]">
            Nenhum item recebido do Aplicativo Desktop ainda.
            <p className="mt-1.5 text-[11px] text-[#94A3B8]/75">
              Abra o <strong className="text-[#F8FAFC]">SilverMaker-Windows.exe</strong> com o Coletor Privado ativo.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const label = nameById.get(item.item_id) ?? item.item_id;
            const qLabel = QUALITY_LABELS[item.quality] ?? `Q${item.quality}`;
            return (
              <div
                key={`${item.item_id}|${item.city}|${item.quality}`}
                className="rounded-md border border-[#10B981]/35 bg-[#10B981]/5 p-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#F8FAFC]">{label}</div>
                    <div className="mt-0.5 text-[10px] text-[#94A3B8]">
                      {item.city} • {qLabel} • {formatRelativeTime(item.fetchedAtIso)}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#10B981]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#10B981]">
                    ● App
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-[#94A3B8]">
                    Venda: <strong className="text-[#F8FAFC]">{item.sell_price_min > 0 ? formatSilver(item.sell_price_min) : '—'}</strong>
                  </span>
                  <span className="text-[#94A3B8]">
                    Compra: <strong className="text-[#F8FAFC]">{item.buy_price_max > 0 ? formatSilver(item.buy_price_max) : '—'}</strong>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
