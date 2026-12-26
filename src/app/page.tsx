'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthModal } from '@/components/AuthModal';
import { CheckoutModal } from '@/components/CheckoutModal';
import { FlipFilterBar } from '@/components/FlipFilterBar';
import { FlipTable } from '@/components/FlipTable';
import { Header } from '@/components/Header';
import { ItemManagerModal } from '@/components/ItemManagerModal';
import { MaintenanceScreen } from '@/components/MaintenanceScreen';
import { OverlayLauncher } from '@/components/OverlayLauncher';
import { PricingModal } from '@/components/PricingModal';
import { StaffPanelModal } from '@/components/StaffPanelModal';
import { useAuthAndMaintenance } from '@/hooks/useAuthAndMaintenance';
import { DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { formatMarginPercent, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchSecureOpportunities, type SecureOpportunitiesPayload } from '@/lib/marketApi';
import { enforcePlanAccess, resolveEffectiveFilters } from '@/lib/planAccess';
import type { AuthModalTab } from '@/types/auth';
import type { BillingPlanId } from '@/types/billing';
import type { FlipFilterState } from '@/types/market';

export default function HomePage() {
  const {
    user, profile, role, isOwnerUser, hasFullAccessUser, isStaffUser, loading: authLoading,
    maintenanceMode, maintenanceMessage, signInWithLoginOrEmail,
    signOut, refreshProfile, toggleMaintenanceMode,
  } = useAuthAndMaintenance();

  const [filters, setFilters] = useState<FlipFilterState>(DEFAULT_FLIP_FILTERS);
  const [serverPayload, setServerPayload] = useState<SecureOpportunitiesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isManagerOpen, setIsManagerOpen] = useState<boolean>(false);
  const [isStaffPanelOpen, setIsStaffPanelOpen] = useState<boolean>(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; tab: AuthModalTab }>({ open: false, tab: 'login' });
  const [isPricingOpen, setIsPricingOpen] = useState<boolean>(false);
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlanId>('premium_quarterly');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState<BillingPlanId | null>(null);

  const effectiveFilters = useMemo(() => resolveEffectiveFilters(filters, hasFullAccessUser), [filters, hasFullAccessUser]);

  const reloadOpportunities = useCallback(async (forceRefresh = true) => {
    setIsLoading(true);
    try { setServerPayload(await fetchSecureOpportunities(effectiveFilters, { forceRefresh })); }
    finally { setIsLoading(false); }
  }, [effectiveFilters]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      fetchSecureOpportunities(effectiveFilters, { signal: controller.signal })
        .then((next) => { if (!controller.signal.aborted) { setServerPayload(next); setIsLoading(false); } })
        .catch(() => { if (!controller.signal.aborted) setIsLoading(false); });
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [effectiveFilters, user?.id, role]);

  const enforcedView = useMemo(() => enforcePlanAccess(serverPayload?.opportunities ?? [], hasFullAccessUser), [serverPayload, hasFullAccessUser]);
  const visibleOpportunities = enforcedView.opportunities;
  const totalRouteCount = serverPayload ? Math.max(serverPayload.totalRouteCount, enforcedView.totalRouteCount) : 0;
  const totalHiddenCount = hasFullAccessUser ? 0 : Math.max(serverPayload?.totalHiddenCount ?? 0, enforcedView.totalHiddenCount);
  const filterResetToken = useMemo(() => JSON.stringify(effectiveFilters), [effectiveFilters]);
  const topMargin = visibleOpportunities.length > 0 ? visibleOpportunities[0].profit_margin : null;
  const activeCount = serverPayload?.activeItemCount ?? 0;
  const totalCatalog = serverPayload?.totalCatalogCount ?? 0;
  const userDisplayName = profile?.username || profile?.full_name || user?.email?.split('@')[0] || null;

  const handleOpenAuth = useCallback((tab: AuthModalTab) => { setPendingCheckoutPlan(null); setAuthModal({ open: true, tab }); }, []);
  const handleOpenPricing = useCallback(() => { if (!isOwnerUser) setIsPricingOpen(true); }, [isOwnerUser]);

  const handleSelectPlan = useCallback((planId: BillingPlanId) => {
    if (isOwnerUser) return;
    setSelectedPlanId(planId);
    setIsPricingOpen(false);
    if (!user) { setPendingCheckoutPlan(planId); setAuthModal({ open: true, tab: 'signup' }); return; }
    setIsCheckoutOpen(true);
  }, [isOwnerUser, user]);

  const handleAuthSuccess = useCallback(() => {
    void refreshProfile();
    if (pendingCheckoutPlan && !isOwnerUser) { setSelectedPlanId(pendingCheckoutPlan); setPendingCheckoutPlan(null); setIsCheckoutOpen(true); }
  }, [isOwnerUser, pendingCheckoutPlan, refreshProfile]);

  const handleFilterChange = useCallback((patch: Partial<FlipFilterState>) => setFilters((prev) => ({ ...prev, ...patch })), []);

  if (maintenanceMode && !isStaffUser) {
    return (
      <>
        <MaintenanceScreen message={maintenanceMessage} isAuthenticated={Boolean(user)} userDisplayName={userDisplayName} onOpenStaffLogin={() => handleOpenAuth('login')} onSignOut={() => void signOut()} />
        <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onSignIn={signInWithLoginOrEmail} onClose={() => setAuthModal((p) => ({ ...p, open: false }))} onSuccess={() => void refreshProfile()} />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <Header
        activeItemCount={activeCount}
        onOpenItemManager={() => (hasFullAccessUser ? setIsManagerOpen(true) : handleOpenPricing())}
        isAuthenticated={Boolean(user)}
        role={role}
        isOwnerUser={isOwnerUser}
        hasFullAccess={hasFullAccessUser}
        maintenanceMode={maintenanceMode}
        authLoading={authLoading}
        userDisplayName={userDisplayName}
        onOpenAuth={handleOpenAuth}
        onOpenPricing={handleOpenPricing}
        onOpenStaffPanel={() => setIsStaffPanelOpen(true)}
        onSignOut={() => void signOut()}
        overlaySlot={
          <OverlayLauncher
            filters={effectiveFilters}
            opportunities={visibleOpportunities}
            totalRouteCount={totalRouteCount}
            totalHiddenCount={totalHiddenCount}
            isLoading={isLoading}
            isPremium={hasFullAccessUser}
            isOwnerUser={isOwnerUser}
            onChangeFilters={handleFilterChange}
            onResetFilters={() => setFilters(DEFAULT_FLIP_FILTERS)}
            onRefresh={() => void reloadOpportunities(true)}
            onOpenPricing={handleOpenPricing}
          />
        }
      />

      <section aria-label="Resumo operacional SilverMaker" className="grid grid-cols-4 gap-4">
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Catálogo Total (items_catalog)</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">{serverPayload ? formatSilver(totalCatalog) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Itens T1–T8 registrados no servidor Americas</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Itens Ativos (is_active = true)</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">{serverPayload ? formatSilver(activeCount) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Processados via API segura /api/opportunities</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Flips Visíveis / Total Rota</span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">{isLoading ? '—' : `${formatSilver(visibleOpportunities.length)} / ${formatSilver(totalRouteCount)}`}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">{effectiveFilters.buyCity} → {effectiveFilters.sellCity}</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Melhor Margem Visível</span>
            <span className="font-mono text-[11px] text-[#94A3B8]">{serverPayload ? formatRelativeTime(serverPayload.fetchedAtIso) : ''}</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">{topMargin !== null ? formatMarginPercent(topMargin) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">{isOwnerUser ? 'Acesso Dono irrestrito ativo' : hasFullAccessUser ? 'Acesso completo a todas as margens' : 'Gratuito: 5 itens na faixa 30%–50%'}</p>
        </article>
      </section>

      <FlipFilterBar filters={effectiveFilters} isLoading={isLoading} isPro={hasFullAccessUser} onChange={handleFilterChange} onReset={() => setFilters(DEFAULT_FLIP_FILTERS)} onRefresh={() => void reloadOpportunities(true)} onOpenPricing={handleOpenPricing} />
      <FlipTable opportunities={visibleOpportunities} totalRouteCount={totalRouteCount} totalHiddenCount={totalHiddenCount} activeItemCount={activeCount} isLoading={isLoading} resetToken={filterResetToken} isPremium={hasFullAccessUser} isAuthenticated={Boolean(user)} onOpenItemManager={() => (hasFullAccessUser ? setIsManagerOpen(true) : handleOpenPricing())} onOpenAuth={handleOpenAuth} onOpenPricing={handleOpenPricing} />

      {hasFullAccessUser && <ItemManagerModal isOpen={isManagerOpen} onClose={() => { setIsManagerOpen(false); void reloadOpportunities(true); }} />}
      {isStaffUser && <StaffPanelModal isOpen={isStaffPanelOpen} role={role} userDisplayName={userDisplayName} maintenanceMode={maintenanceMode} maintenanceMessage={maintenanceMessage} onToggleMaintenance={toggleMaintenanceMode} onClose={() => setIsStaffPanelOpen(false)} />}
      {!isOwnerUser && <PricingModal isOpen={isPricingOpen} isAuthenticated={Boolean(user)} isPremium={hasFullAccessUser} initialPlanId={selectedPlanId} onClose={() => setIsPricingOpen(false)} onSelectPlan={handleSelectPlan} />}
      {!isOwnerUser && <CheckoutModal isOpen={isCheckoutOpen} planId={selectedPlanId} onBackToPricing={() => { setIsCheckoutOpen(false); setIsPricingOpen(true); }} onClose={() => setIsCheckoutOpen(false)} onPaymentApproved={() => refreshProfile()} />}
      <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onSignIn={signInWithLoginOrEmail} onClose={() => { setPendingCheckoutPlan(null); setAuthModal((p) => ({ ...p, open: false })); }} onSuccess={handleAuthSuccess} />
    </div>
  );
}
