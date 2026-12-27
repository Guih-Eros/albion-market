'use client';

import { useState } from 'react';
import { CopyItemButton } from '@/components/CopyItemButton';
import { OverlayConfigDrawer } from '@/components/OverlayConfigDrawer';
import {
  formatMarginPercent,
  formatProfitSilver,
  formatRelativeTime,
  formatSilver,
  getQuoteAgeStyle,
} from '@/lib/formatters';
import { getAccessLimits } from '@/lib/planAccess';
import {
  BEST_CITY_ORIGIN,
  formatBuyCityLabel,
  type FlipFilterState,
  type FlipOpportunity,
} from '@/types/market';

export interface OverlayContentProps {
  filters: FlipFilterState;
  opportunities: FlipOpportunity[];
  totalRouteCount: number;
  totalHiddenCount?: number;
  isLoading?: boolean;
  isPopupFallback: boolean;
  isPremium: boolean;
  isOwnerUser?: boolean;
  onChangeFilters: (patch: Partial<FlipFilterState>) => void;
  onResetFilters: () => void;
  onRefresh?: () => void;
  onOpenPricing: () => void;
}

function ConfigSlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
      <line x1="4" y1="6" x2="20" y2="6" strokeLinecap="round" />
      <circle cx="9" cy="6" r="2" fill="currentColor" />
      <line x1="4" y1="12" x2="20" y2="12" strokeLinecap="round" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <line x1="4" y1="18" x2="20" y2="18" strokeLinecap="round" />
      <circle cx="10" cy="18" r="2" fill="currentColor" />
    </svg>
  );
}

/**
 * Interface interna da janela flutuante (`460x640`):
 * - `dono` / `admin` / `moderator` / `premium`: acesso completo com abinha `Config` ao vivo.
 * - Sem conta / `free`: no máximo 5 ofertas (30%–50%) e rodapé `Liberar Overlay Completo (Premium)`.
 */
export function OverlayContent({
  filters,
  opportunities,
  totalRouteCount,
  totalHiddenCount,
  isLoading = false,
  isPopupFallback,
  isPremium,
  isOwnerUser = false,
  onChangeFilters,
  onResetFilters,
  onRefresh,
  onOpenPricing,
}: OverlayContentProps) {
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const fullAccess = isOwnerUser || isPremium;
  const limits = getAccessLimits(fullAccess, isOwnerUser);
  const isBestCityMode = filters.buyCity === BEST_CITY_ORIGIN;

  const buyModeLabel = filters.buySide === 'direct' ? 'Compra Direta' : 'Ordem de Compra';
  const sellModeLabel = filters.sellSide === 'direct' ? 'Venda Direta' : 'Ordem de Venda';
  const visibleOpportunities = isOwnerUser
    ? opportunities
    : opportunities.slice(0, limits.maxOverlayOffers);
  const hiddenCount = totalHiddenCount ?? Math.max(0, totalRouteCount - visibleOpportunities.length);

  return (
    <div className="flex h-screen flex-col bg-[#0B0F19] text-xs text-[#F8FAFC]">
      <header className="shrink-0 border-b border-[#1F2937] bg-[#111827] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-tight text-[#F8FAFC]">SILVER<span className="text-[#F59E0B]">MAKER</span></span>
            <span className="rounded border border-[#10B981]/35 bg-[#10B981]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#10B981] tabular-nums">
              {formatSilver(visibleOpportunities.length)}/{formatSilver(totalRouteCount)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onRefresh && (
              <button type="button" onClick={onRefresh} disabled={isLoading} title="Atualizar cotações" className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#1F2937] bg-[#0B0F19] text-xs text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] disabled:opacity-40">
                {isLoading ? '…' : '↻'}
              </button>
            )}
            {limits.canUseOverlayConfig ? (
              <button
                type="button"
                onClick={() => setIsConfigOpen((prev) => !prev)}
                aria-expanded={isConfigOpen}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-[11px] font-semibold transition-colors ${
                  isConfigOpen
                    ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B]'
                    : 'border-[#1F2937] bg-[#0B0F19] text-[#F8FAFC] hover:border-[#F59E0B]/50 hover:bg-[#1E293B]'
                }`}
              >
                <ConfigSlidersIcon />
                <span>Config</span>
              </button>
            ) : (
              <button type="button" onClick={onOpenPricing} title="Disponível no plano Premium" className="inline-flex h-7 items-center gap-1 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2 text-[10px] font-bold text-[#F59E0B] hover:bg-[#F59E0B]/25">
                <span>🔒 30%–50%</span>
              </button>
            )}
          </div>
        </div>

        <p className="mt-1.5 truncate text-[11px] text-[#94A3B8]">
          <strong className="text-[#F8FAFC]">{formatBuyCityLabel(filters.buyCity)}</strong> [{buyModeLabel}] →{' '}
          <strong className="text-[#F59E0B]">{filters.sellCity}</strong> [{sellModeLabel}]
        </p>

        {isPopupFallback && (
          <p className="mt-1.5 rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-1 text-[10px] text-[#94A3B8]">
            Fixar sempre no topo (PowerToys): <strong className="font-mono text-[#F59E0B]">Win + Ctrl + T</strong>
          </p>
        )}
      </header>

      {limits.canUseOverlayConfig && isConfigOpen && (
        <OverlayConfigDrawer filters={filters} isLoading={isLoading} hasFullAccess={fullAccess} onChange={onChangeFilters} onReset={onResetFilters} onClose={() => setIsConfigOpen(false)} onOpenPricing={onOpenPricing} />
      )}

      <div className="flex-1 divide-y divide-[#1F2937] overflow-y-auto">
        {isLoading && visibleOpportunities.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#94A3B8]">Carregando oportunidades...</div>
        ) : visibleOpportunities.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <p className="text-xs font-semibold text-[#F8FAFC]">
              {!fullAccess && hiddenCount > 0 ? 'Ofertas lucrativas fora da faixa Gratuita (30%–50%)' : 'Nenhuma oferta lucrativa para os filtros escolhidos'}
            </p>
            {!fullAccess && (
              <button type="button" onClick={onOpenPricing} className="mt-3 rounded bg-[#F59E0B] px-3 py-1.5 font-bold text-[#0B0F19] hover:opacity-90">
                Liberar Overlay Completo (Premium)
              </button>
            )}
          </div>
        ) : (
          <>
            {visibleOpportunities.map((opp) => {
              const buyAge = getQuoteAgeStyle(opp.buy_price_date);
              const sellAge = getQuoteAgeStyle(opp.sell_price_date);
              return (
                <article key={opp.id} className="px-3.5 py-2.5 transition-colors hover:bg-[#1E293B]/70">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <CopyItemButton itemName={opp.name_pt} itemId={opp.item_id} enchantment={opp.enchantment} tier={opp.tier} quality={opp.quality} />
                      {isBestCityMode && (
                        <div className="mt-1">
                          <span className="inline-block rounded border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-[#F59E0B]">
                            {opp.buy_city}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <span className="inline-block rounded border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-sm font-semibold text-[#10B981] tabular-nums">{formatMarginPercent(opp.profit_margin)}</span>
                      <div className="mt-1 text-sm font-semibold text-[#10B981] tabular-nums">{formatProfitSilver(opp.profit)}</div>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded border border-[#1F2937] bg-[#111827]/80 px-2.5 py-1.5 font-mono tabular-nums">
                    <div>
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[11px] text-[#94A3B8]">C:</span>
                        <span className="text-sm font-semibold text-[#F8FAFC] tabular-nums">{formatSilver(opp.buy_price)}</span>
                      </div>
                      <div className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] leading-tight ${buyAge.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${buyAge.dot}`} />
                        <span>{formatRelativeTime(opp.buy_price_date)}</span>
                      </div>
                    </div>
                    <div className="border-l border-[#1F2937] pl-2">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[11px] text-[#94A3B8]">V:</span>
                        <span className="text-sm font-semibold text-[#F8FAFC] tabular-nums">{formatSilver(opp.sell_price)}</span>
                      </div>
                      <div className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] leading-tight ${sellAge.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${sellAge.dot}`} />
                        <span>{formatRelativeTime(opp.sell_price_date)}</span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            {!fullAccess && (
              <div className="space-y-2 border-t border-[#F59E0B]/30 bg-[#111827] px-3.5 py-3 text-center text-[11px]">
                <p className="text-[#94A3B8] tabular-nums">Modo Gratuito: máx. <strong className="text-[#F8FAFC]">5 ofertas (30%–50%)</strong>{hiddenCount > 0 && ` • +${formatSilver(hiddenCount)} ocultas`}.</p>
                <button type="button" onClick={onOpenPricing} className="rounded bg-[#F59E0B] px-3.5 py-1.5 font-extrabold text-[#0B0F19] hover:opacity-90">
                  Liberar Overlay Completo (Premium)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
