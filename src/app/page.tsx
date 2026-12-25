'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal } from '@/components/AuthModal';
import { CheckoutModal } from '@/components/CheckoutModal';
import { FlipFilterBar } from '@/components/FlipFilterBar';
import { FlipTable } from '@/components/FlipTable';
import { Header } from '@/components/Header';
import { ItemManagerModal } from '@/components/ItemManagerModal';
import { OverlayLauncher } from '@/components/OverlayLauncher';
import { PricingModal } from '@/components/PricingModal';
import { useAuthProfile } from '@/hooks/useAuthProfile';
import { calculateFlips, DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { formatMarginPercent, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchActiveMarketSnapshot, type ActiveMarketSnapshot } from '@/lib/marketApi';
import type { AuthModalTab } from '@/types/auth';
import type { BillingPlanId } from '@/types/billing';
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
  const [isPricingOpen, setIsPricingOpen] = useState<boolean>(false);
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlanId>('pro_quarterly');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState<BillingPlanId | null>(null);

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
    setPendingCheckoutPlan(null);
    setAuthModal({ open: true, tab });
  }, []);

  const handleOpenPricing = useCallback(() => {
    setIsPricingOpen(true);
  }, []);

  const handleSelectPlan = useCallback(
    (planId: BillingPlanId) => {
      setSelectedPlanId(planId);
      setIsPricingOpen(false);
      if (!user) {
        setPendingCheckoutPlan(planId);
        setAuthModal({ open: true, tab: 'signup' });
        return;
      }
      setIsCheckoutOpen(true);
    },
    [user]
  );

  const handleAuthSuccess = useCallback(() => {
    void refreshProfile();
    if (pendingCheckoutPlan) {
      setSelectedPlanId(pendingCheckoutPlan);
      setPendingCheckoutPlan(null);
      setIsCheckoutOpen(true);
    }
  }, [pendingCheckoutPlan, refreshProfile]);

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
      <PricingModal isOpen={isPricingOpen} isAuthenticated={Boolean(user)} isPro={isPro} initialPlanId={selectedPlanId} onClose={() => setIsPricingOpen(false)} onSelectPlan={handleSelectPlan} />
      <CheckoutModal isOpen={isCheckoutOpen} planId={selectedPlanId} onBackToPricing={() => { setIsCheckoutOpen(false); setIsPricingOpen(true); }} onClose={() => setIsCheckoutOpen(false)} onPaymentApproved={() => refreshProfile()} />
      <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onClose={() => { setPendingCheckoutPlan(null); setAuthModal((prev) => ({ ...prev, open: false })); }} onSuccess={handleAuthSuccess} />
    </div>
  );
}
