'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlipFilterBar } from '@/components/FlipFilterBar';
import { FlipTable } from '@/components/FlipTable';
import { calculateFlipOpportunities, DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { formatMarginPercent, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchActiveMarketSnapshot, type ActiveMarketSnapshot } from '@/lib/marketApi';
import type { FlipFilterState } from '@/types/market';

export default function HomePage() {
  const [filters, setFilters] = useState<FlipFilterState>(DEFAULT_FLIP_FILTERS);
  const [snapshot, setSnapshot] = useState<ActiveMarketSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSnapshot = useCallback(async (buyCity = filters.buyCity, sellCity = filters.sellCity) => {
    setIsLoading(true);
    const result = await fetchActiveMarketSnapshot(buyCity, sellCity);
    setSnapshot(result);
    setIsLoading(false);
  }, [filters.buyCity, filters.sellCity]);

  useEffect(() => {
    let active = true;
    fetchActiveMarketSnapshot(filters.buyCity, filters.sellCity).then((result) => {
      if (!active) return;
      setSnapshot(result);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [filters.buyCity, filters.sellCity]);

  const opportunities = useMemo(() => {
    if (!snapshot) return [];
    return calculateFlipOpportunities(snapshot.activeItems, snapshot.prices, filters);
  }, [snapshot, filters]);

  const topMargin = opportunities.length > 0 ? opportunities[0].profit_margin : null;
  const activeCount = snapshot?.activeItems.length ?? 0;
  const totalCatalog = snapshot?.totalCatalogCount ?? 0;

  const handleFilterChange = (patch: Partial<FlipFilterState>) => {
    if (patch.buyCity !== undefined || patch.sellCity !== undefined) {
      setIsLoading(true);
    }
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    if (
      filters.buyCity !== DEFAULT_FLIP_FILTERS.buyCity ||
      filters.sellCity !== DEFAULT_FLIP_FILTERS.sellCity
    ) {
      setIsLoading(true);
    }
    setFilters(DEFAULT_FLIP_FILTERS);
  };

  return (
    <div className="space-y-6">
      <section aria-label="Resumo operacional SilverMaker" className="grid grid-cols-4 gap-4">
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Catálogo Total (items_catalog)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
            {snapshot ? formatSilver(totalCatalog) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Itens T1–T8 registrados no servidor Americas</p>
        </article>

        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Itens Ativos (is_active = true)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">
            {snapshot ? formatSilver(activeCount) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Cruzados em tempo real com market_prices</p>
        </article>

        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Flips Lucrativos na Rota
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">
            {isLoading ? '—' : formatSilver(opportunities.length)}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            {filters.buyCity} → {filters.sellCity}
          </p>
        </article>

        <article className="sm-surface-card px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Melhor Margem Bruta
            </span>
            <span className="font-mono text-[11px] text-[#94A3B8]">
              {snapshot ? formatRelativeTime(snapshot.fetchedAtIso) : ''}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">
            {topMargin !== null ? formatMarginPercent(topMargin) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Sem desconto de taxas na v1.0</p>
        </article>
      </section>

      {snapshot?.errorMessage && (
        <div role="status" className="sm-surface-card flex items-center justify-between px-5 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[#F97316]" />
            <span className="font-medium text-[#F8FAFC]">{snapshot.errorMessage}</span>
          </div>
          <span className="font-mono text-[#94A3B8]">Servidor Americas • Supabase</span>
        </div>
      )}

      {notice && (
        <div role="status" className="sm-surface-card flex items-center justify-between px-5 py-2.5 text-xs text-[#F59E0B]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[#94A3B8] hover:text-[#F8FAFC]">
            Fechar
          </button>
        </div>
      )}

      <FlipFilterBar
        filters={filters}
        activeItemCount={activeCount}
        opportunityCount={opportunities.length}
        isLoading={isLoading}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
        onRefresh={() => loadSnapshot(filters.buyCity, filters.sellCity)}
        onOpenItemManager={() => setNotice('Abrindo gerenciador de itens ativos...')}
        onOpenOverlay={() => setNotice('Abrindo janela flutuante de overlay...')}
      />

      <FlipTable
        opportunities={opportunities}
        activeItemCount={activeCount}
        isLoading={isLoading}
        onOpenItemManager={() => setNotice('Abrindo gerenciador de itens ativos...')}
      />
    </div>
  );
}
