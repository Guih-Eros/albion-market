'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal } from '@/components/AuthModal';
import { FlipFilterBar } from '@/components/FlipFilterBar';
import { FlipTable } from '@/components/FlipTable';
import { Header } from '@/components/Header';
import { ItemManagerModal } from '@/components/ItemManagerModal';
import { OverlayLauncher } from '@/components/OverlayLauncher';
import { useAuthProfile } from '@/hooks/useAuthProfile';
import { calculateFlips, DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { formatMarginPercent, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchActiveMarketSnapshot, type ActiveMarketSnapshot } from '@/lib/marketApi';
import { PLAN_COMPARISON_FEATURES, type AuthModalTab } from '@/types/auth';
import type { FlipFilterState } from '@/types/market';

export default function HomePage() {
  const { user, profile, isPro, loading: authLoading, signOut, refreshProfile } = useAuthProfile();
  const [filters, setFilters] = useState<FlipFilterState>(DEFAULT_FLIP_FILTERS);
  const [snapshot, setSnapshot] = useState<ActiveMarketSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isManagerOpen, setIsManagerOpen] = useState<boolean>(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; tab: AuthModalTab }>({
    open: false,
    tab: 'login',
  });
  const [showPricingPreview, setShowPricingPreview] = useState<boolean>(false);

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    const result = await fetchActiveMarketSnapshot();
    setSnapshot(result);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetchActiveMarketSnapshot().then((result) => {
      if (!active) return;
      setSnapshot(result);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const effectiveFilters = useMemo<FlipFilterState>(() => {
    if (isPro) return filters;
    return {
      ...filters,
      enchantment: DEFAULT_FLIP_FILTERS.enchantment,
      quality: DEFAULT_FLIP_FILTERS.quality,
      excludeHighQuality: DEFAULT_FLIP_FILTERS.excludeHighQuality,
      maxMarginPercent: DEFAULT_FLIP_FILTERS.maxMarginPercent,
      antiOutlierEnabled: DEFAULT_FLIP_FILTERS.antiOutlierEnabled,
    };
  }, [filters, isPro]);

  const opportunities = useMemo(() => {
    if (!snapshot) return [];
    return calculateFlips(snapshot.activeItems, snapshot.prices, effectiveFilters);
  }, [snapshot, effectiveFilters]);

  const filterResetToken = useMemo(() => JSON.stringify(effectiveFilters), [effectiveFilters]);
  const topMargin = opportunities.length > 0 ? opportunities[0].profit_margin : null;
  const activeCount = snapshot?.activeItems.length ?? 0;
  const totalCatalog = snapshot?.totalCatalogCount ?? 0;
  const userDisplayName = profile?.full_name || user?.email?.split('@')[0] || null;

  const handleOpenAuth = useCallback((tab: AuthModalTab) => {
    setAuthModal({ open: true, tab });
  }, []);

  const handleOpenPricing = useCallback(() => {
    setShowPricingPreview(true);
  }, []);

  const handleFilterChange = useCallback((patch: Partial<FlipFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FLIP_FILTERS);
  }, []);

  const handleCloseManager = () => {
    setIsManagerOpen(false);
    void loadSnapshot();
  };

  return (
    <div className="space-y-6">
      <Header
        activeItemCount={activeCount}
        onOpenItemManager={() => (isPro ? setIsManagerOpen(true) : handleOpenPricing())}
        isAuthenticated={Boolean(user)}
        isPro={isPro}
        authLoading={authLoading}
        userDisplayName={userDisplayName}
        onOpenAuth={handleOpenAuth}
        onOpenPricing={handleOpenPricing}
        onSignOut={() => void signOut()}
        overlaySlot={
          <OverlayLauncher
            filters={effectiveFilters}
            opportunities={opportunities}
            isLoading={isLoading}
            isPro={isPro}
            onChangeFilters={handleFilterChange}
            onResetFilters={handleResetFilters}
            onRefresh={loadSnapshot}
            onOpenPricing={handleOpenPricing}
          />
        }
      />

      {showPricingPreview && !isPro && (
        <section role="region" aria-label="Plano SilverMaker PRO" className="sm-surface-card border-[#F59E0B]/50 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="rounded bg-[#F59E0B]/20 px-2 py-0.5 text-[11px] font-bold uppercase text-[#F59E0B]">SilverMaker PRO</span>
              <h2 className="mt-1.5 text-base font-bold text-[#F8FAFC]">Desbloqueie arbitragem ilimitada no Servidor Americas</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                {PLAN_COMPARISON_FEATURES.map((item) => (
                  <div key={item.id} className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-2">
                    <span className="font-semibold text-[#F59E0B]">{item.feature}:</span>{' '}
                    <span className="text-[#F8FAFC]">{item.proDescription}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!user && (
                <button type="button" onClick={() => { setShowPricingPreview(false); handleOpenAuth('signup'); }} className="h-9 rounded-md bg-[#F59E0B] px-3.5 text-xs font-bold text-[#0B0F19] hover:opacity-90">Criar Conta Agora</button>
              )}
              <button type="button" onClick={() => setShowPricingPreview(false)} className="h-9 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">Fechar</button>
            </div>
          </div>
        </section>
      )}

      <section aria-label="Resumo operacional SilverMaker" className="grid grid-cols-4 gap-4">
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Catálogo Total (items_catalog)</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">{snapshot ? formatSilver(totalCatalog) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Itens T1–T8 registrados no servidor Americas</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Itens Ativos (is_active = true)</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">{snapshot ? formatSilver(activeCount) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Cruzados em tempo real com market_prices</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Flips Confiáveis na Rota</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">{isLoading ? '—' : formatSilver(opportunities.length)}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">{effectiveFilters.buyCity} → {effectiveFilters.sellCity}</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Melhor Margem Bruta</span>
            <span className="font-mono text-[11px] text-[#94A3B8]">{snapshot ? formatRelativeTime(snapshot.fetchedAtIso) : ''}</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">{topMargin !== null ? formatMarginPercent(topMargin) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">{isPro ? 'Acesso PRO ilimitado ativo' : 'Modo Grátis: top 15 ofertas visíveis'}</p>
        </article>
      </section>

      {snapshot?.errorMessage && (
        <div role="status" className="sm-surface-card flex items-center justify-between px-5 py-3 text-xs">
          <div className="flex items-center gap-2.5"><span className="h-2 w-2 rounded-full bg-[#F97316]" /><span className="font-medium text-[#F8FAFC]">{snapshot.errorMessage}</span></div>
          <span className="font-mono text-[#94A3B8]">Servidor Americas • Supabase</span>
        </div>
      )}

      <FlipFilterBar filters={effectiveFilters} isLoading={isLoading} isPro={isPro} onChange={handleFilterChange} onReset={handleResetFilters} onRefresh={loadSnapshot} onOpenPricing={handleOpenPricing} />

      <FlipTable opportunities={opportunities} activeItemCount={activeCount} isLoading={isLoading} resetToken={filterResetToken} isPro={isPro} isAuthenticated={Boolean(user)} onOpenItemManager={() => (isPro ? setIsManagerOpen(true) : handleOpenPricing())} onOpenAuth={handleOpenAuth} onOpenPricing={handleOpenPricing} />

      {isPro && <ItemManagerModal isOpen={isManagerOpen} onClose={handleCloseManager} />}
      <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))} onSuccess={() => void refreshProfile()} />
    </div>
  );
}
