'use client';
/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { CopyItemButton } from '@/components/CopyItemButton';
import { formatMarginPercent, formatProfitSilver, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { QUALITY_LABELS, type FlipOpportunity, type QuoteAlertLevel } from '@/types/market';

export interface FlipTableProps {
  opportunities: FlipOpportunity[];
  activeItemCount: number;
  isLoading: boolean;
  onOpenItemManager: () => void;
}

const ALERT_STYLES: Record<QuoteAlertLevel, { dot: string; text: string }> = {
  fresh: { dot: 'bg-[#10B981]', text: 'text-[#10B981]' },
  warning: { dot: 'bg-[#F97316]', text: 'text-[#F97316]' },
  stale: { dot: 'bg-[#EF4444]', text: 'text-[#EF4444]' },
};

const QUALITY_BADGES: Record<number, string> = {
  1: 'border-[#1F2937] text-[#94A3B8]',
  2: 'border-[#10B981]/30 text-[#10B981]',
  3: 'border-[#38BDF8]/30 text-[#38BDF8]',
  4: 'border-[#F59E0B]/40 text-[#F59E0B]',
  5: 'border-[#F59E0B] text-[#F59E0B] font-semibold',
};

function AlbionItemIcon({ itemId, quality, tier, enchantment, name }: {
  itemId: string;
  quality: number;
  tier: number;
  enchantment: number;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] font-mono text-[11px] font-semibold text-[#94A3B8] tabular-nums">
        T{tier}.{enchantment}
      </div>
    );
  }
  return (
    <img
      src={`https://render.albiononline.com/v1/item/${encodeURIComponent(itemId)}.png?quality=${quality}&size=64`}
      alt={name}
      width={44}
      height={44}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-md border border-[#1F2937] bg-[#0B0F19] object-contain p-0.5"
    />
  );
}

export function FlipTable({ opportunities, activeItemCount, isLoading, onOpenItemManager }: FlipTableProps) {
  if (isLoading) {
    return (
      <section aria-label="Carregando oportunidades" className="sm-surface-card divide-y divide-[#1F2937]">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex animate-pulse items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-md bg-[#1E293B]" />
              <div className="space-y-2">
                <div className="h-3.5 w-48 rounded bg-[#1E293B]" />
                <div className="h-2.5 w-32 rounded bg-[#1F2937]" />
              </div>
            </div>
            <div className="h-4 w-64 rounded bg-[#1E293B]" />
          </div>
        ))}
      </section>
    );
  }

  if (activeItemCount === 0) {
    return (
      <section className="sm-surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-base font-semibold text-[#F8FAFC]">Nenhum item ativo selecionado para monitoramento</p>
        <p className="mt-1.5 max-w-lg text-xs text-[#94A3B8]">
          Ative os itens desejados em <code className="font-mono text-[#F8FAFC]">items_catalog</code> para cruzar cotações de compra e venda na rota escolhida.
        </p>
        <button
          type="button"
          onClick={onOpenItemManager}
          className="mt-5 rounded-md border border-[#F59E0B]/60 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#1E293B]"
        >
          Gerenciar Itens Ativos
        </button>
      </section>
    );
  }

  if (opportunities.length === 0) {
    return (
      <section className="sm-surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-base font-semibold text-[#F8FAFC]">Nenhuma oportunidade lucrativa encontrada para os filtros atuais</p>
        <p className="mt-1.5 max-w-lg text-xs text-[#94A3B8]">
          Experimente alternar entre Compra/Venda Direta e Ordem, reduzir a margem mínima ou ampliar a idade máxima das cotações.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Tabela de oportunidades de Market Flip" className="sm-surface-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#1F2937] bg-[#0B0F19]/70 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <th className="px-5 py-3">Item (1-Clique p/ Copiar)</th>
              <th className="px-3 py-3 text-center">Tier</th>
              <th className="px-3 py-3 text-center">Qualidade</th>
              <th className="px-4 py-3 text-right">Compra (Origem)</th>
              <th className="px-4 py-3 text-right">Venda (Destino)</th>
              <th className="px-4 py-3 text-center">Pior Cotação</th>
              <th className="px-4 py-3 text-right">Lucro Bruto</th>
              <th className="px-5 py-3 text-right">Margem %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2937]">
            {opportunities.map((opp) => {
              const buyStyle = ALERT_STYLES[opp.buy_alert_level];
              const sellStyle = ALERT_STYLES[opp.sell_alert_level];
              const worstStyle = ALERT_STYLES[opp.oldest_alert_level];
              const qualityClass = QUALITY_BADGES[opp.quality] ?? QUALITY_BADGES[1];

              return (
                <tr key={opp.id} className="sm-interactive-row">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <AlbionItemIcon itemId={opp.item_id} quality={opp.quality} tier={opp.tier} enchantment={opp.enchantment} name={opp.name_pt} />
                      <CopyItemButton itemName={opp.name_pt} secondaryText={`${opp.name_en} • ${opp.item_id}`} />
                    </div>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className="inline-block rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums">
                      T{opp.tier}.{opp.enchantment}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className={`inline-block rounded border bg-[#0B0F19] px-2.5 py-0.5 text-[11px] ${qualityClass}`}>
                      {QUALITY_LABELS[opp.quality] ?? `Q${opp.quality}`}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="font-mono text-sm font-semibold text-[#F8FAFC]">{formatSilver(opp.buy_price)}</div>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
                      <span className="text-[#94A3B8]">{opp.buy_city}</span>
                      <span className={`font-mono ${buyStyle.text}`}>• {formatRelativeTime(opp.buy_price_date)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="font-mono text-sm font-semibold text-[#F8FAFC]">{formatSilver(opp.sell_price)}</div>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
                      <span className={opp.sell_city === 'Black Market' ? 'text-[#F59E0B]' : 'text-[#94A3B8]'}>{opp.sell_city}</span>
                      <span className={`font-mono ${sellStyle.text}`}>• {formatRelativeTime(opp.sell_price_date)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums">
                    <span className={`inline-flex items-center gap-1.5 rounded border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 font-mono text-[11px] ${worstStyle.text}`}>
                      <span className={`h-2 w-2 rounded-full ${worstStyle.dot}`} />
                      {formatRelativeTime(opp.oldest_quote_date)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-[#10B981] tabular-nums">
                    {formatProfitSilver(opp.profit)}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    <span className="inline-block rounded border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 font-mono text-sm font-bold text-[#10B981]">
                      {formatMarginPercent(opp.profit_margin)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
