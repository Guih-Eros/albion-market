'use client';

import { useMemo, useState } from 'react';
import { buildAlbionMarketCopyText, sanitizeAlbionItemName } from '@/components/CopyItemButton';
import { formatMarginPercent } from '@/lib/formatters';
import { QUALITY_LABELS, type FlipOpportunity } from '@/types/market';

export interface CaptureOffersListProps {
  opportunities: readonly FlipOpportunity[];
  activeTargetId: string | null;
  onSelectAndCopy: (opp: FlipOpportunity, copiedText: string) => void;
}

/**
 * Lista os itens das ofertas atuais (já respeitando os filtros base de `/ofertas`)
 * permitindo copiar o nome com encantamento e definir o item alvo para verificação OCR (>= 85%).
 */
export function CaptureOffersList({
  opportunities,
  activeTargetId,
  onSelectAndCopy,
}: CaptureOffersListProps) {
  const [quickFilter, setQuickFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    const list = q
      ? opportunities.filter((o) =>
          `${o.name_pt} ${o.name_en} t${o.tier}.${o.enchantment}`.toLowerCase().includes(q)
        )
      : opportunities;
    return list.slice(0, 60);
  }, [opportunities, quickFilter]);

  const handleCopyClick = async (opp: FlipOpportunity) => {
    const copyText = buildAlbionMarketCopyText(opp.name_pt, opp.enchantment);
    try {
      await navigator.clipboard.writeText(copyText);
    } catch {
      /* fallback silencioso */
    }
    setCopiedId(opp.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === opp.id ? null : prev)), 1500);
    onSelectAndCopy(opp, copyText);
  };

  return (
    <div className="flex h-full flex-col rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3.5">
      <div className="border-b border-[#1F2937] pb-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
            Ofertas ({opportunities.length})
          </span>
          <span className="text-[10px] text-[#94A3B8]">Clique para copiar e colar</span>
        </div>
        <input
          type="text"
          value={quickFilter}
          onChange={(e) => setQuickFilter(e.target.value)}
          placeholder="Filtrar item na lista..."
          className="mt-2 h-8 w-full rounded-md border border-[#1F2937] bg-[#111827] px-2.5 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none"
        />
      </div>

      <div className="mt-2.5 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#94A3B8]">
            Nenhuma oferta visível para os filtros atuais.
          </div>
        ) : (
          filtered.map((opp) => {
            const isTarget = opp.id === activeTargetId;
            const cleanName = sanitizeAlbionItemName(opp.name_pt);
            const qLabel = QUALITY_LABELS[opp.quality] ?? `Q${opp.quality}`;
            const isCopied = copiedId === opp.id;

            return (
              <button
                key={opp.id}
                type="button"
                onClick={() => void handleCopyClick(opp)}
                className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${
                  isTarget
                    ? 'border-[#F59E0B] bg-[#F59E0B]/12'
                    : 'border-[#1F2937] bg-[#111827] hover:border-[#F59E0B]/50 hover:bg-[#1E293B]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[#F8FAFC]">{cleanName}</span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#10B981] tabular-nums">
                    {formatMarginPercent(opp.profit_margin)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded border border-[#1F2937] bg-[#0B0F19] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#F8FAFC] tabular-nums">
                      T{opp.tier}.{opp.enchantment}
                    </span>
                    <span className="rounded border border-[#1F2937] bg-[#0B0F19] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                      {qLabel}
                    </span>
                  </div>
                  <span className={`text-[10px] font-bold ${isCopied ? 'text-[#10B981]' : isTarget ? 'text-[#F59E0B]' : 'text-[#94A3B8]'}`}>
                    {isCopied ? 'Copiado!' : isTarget ? '● Alvo ativo' : 'Copiar'}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
