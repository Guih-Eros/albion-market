'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { useAuthAndMaintenance } from '@/hooks/useAuthAndMaintenance';
import type { AuthModalTab } from '@/types/auth';
import type { BillingPlanId } from '@/types/billing';

const AuthModal = dynamic(() => import('@/components/AuthModal').then((m) => m.AuthModal), { ssr: false });
const CheckoutModal = dynamic(() => import('@/components/CheckoutModal').then((m) => m.CheckoutModal), { ssr: false });
const PricingModal = dynamic(() => import('@/components/PricingModal').then((m) => m.PricingModal), { ssr: false });
const StaffPanelModal = dynamic(() => import('@/components/StaffPanelModal').then((m) => m.StaffPanelModal), { ssr: false });

/** Eventos globais para páginas internas abrirem modais do cabeçalho sem duplicá-los. */
export const SM_EVENTS = {
  openAuth: 'sm:open-auth',
  openPricing: 'sm:open-pricing',
  profileUpdated: 'sm:profile-updated',
} as const;

/** Id do contêiner onde cada página injeta suas ferramentas (via portal) no cabeçalho. */
export const HEADER_TOOLS_ID = 'sm-header-tools';

export function emitOpenAuth(tab: AuthModalTab) {
  window.dispatchEvent(new CustomEvent<AuthModalTab>(SM_EVENTS.openAuth, { detail: tab }));
}

export function emitOpenPricing() {
  window.dispatchEvent(new Event(SM_EVENTS.openPricing));
}

/** Cabeçalho global (layout) conectando sessão, modais compartilhados e delegando abas ao `Header`. */
export function SiteHeader() {
  const {
    user, profile, role, isOwnerUser, hasFullAccessUser, isStaffUser, loading,
    maintenanceMode, maintenanceMessage, signInWithLoginOrEmail, signOut, refreshProfile, toggleMaintenanceMode,
  } = useAuthAndMaintenance();

  const [authModal, setAuthModal] = useState<{ open: boolean; tab: AuthModalTab }>({ open: false, tab: 'login' });
  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [isStaffOpen, setIsStaffOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlanId>('premium_quarterly');
  const [pendingPlan, setPendingPlan] = useState<BillingPlanId | null>(null);
  const userDisplayName = profile?.username || profile?.full_name || user?.email?.split('@')[0] || null;

  const openAuth = useCallback((tab: AuthModalTab) => {
    setPendingPlan(null);
    setAuthModal({ open: true, tab });
  }, []);

  const openPricing = useCallback(() => {
    if (!isOwnerUser) setIsPricingOpen(true);
  }, [isOwnerUser]);

  const refreshAll = useCallback(async () => {
    await refreshProfile();
    window.dispatchEvent(new Event(SM_EVENTS.profileUpdated));
  }, [refreshProfile]);

  useEffect(() => {
    const onAuth = (e: Event) => openAuth((e as CustomEvent<AuthModalTab>).detail ?? 'login');
    window.addEventListener(SM_EVENTS.openAuth, onAuth);
    window.addEventListener(SM_EVENTS.openPricing, openPricing);
    return () => {
      window.removeEventListener(SM_EVENTS.openAuth, onAuth);
      window.removeEventListener(SM_EVENTS.openPricing, openPricing);
    };
  }, [openAuth, openPricing]);

  const handleSelectPlan = (planId: BillingPlanId) => {
    if (isOwnerUser) return;
    setSelectedPlanId(planId);
    setIsPricingOpen(false);
    if (!user) {
      setPendingPlan(planId);
      setAuthModal({ open: true, tab: 'signup' });
      return;
    }
    setIsCheckoutOpen(true);
  };

  const handleAuthSuccess = () => {
    void refreshAll();
    if (pendingPlan && !isOwnerUser) {
      setSelectedPlanId(pendingPlan);
      setPendingPlan(null);
      setIsCheckoutOpen(true);
    }
  };

  return (
    <>
      <Header
        toolsSlot={<div id={HEADER_TOOLS_ID} className="flex items-center gap-2" />}
        isAuthenticated={Boolean(user)}
        role={role}
        isOwnerUser={isOwnerUser}
        hasFullAccess={hasFullAccessUser}
        maintenanceMode={maintenanceMode}
        authLoading={loading}
        userDisplayName={userDisplayName}
        onOpenAuth={openAuth}
        onOpenPricing={openPricing}
        onOpenStaffPanel={() => setIsStaffOpen(true)}
        onSignOut={() => void signOut()}
      />
      {isStaffUser && isStaffOpen && <StaffPanelModal isOpen={isStaffOpen} role={role} userDisplayName={userDisplayName} maintenanceMode={maintenanceMode} maintenanceMessage={maintenanceMessage} onToggleMaintenance={toggleMaintenanceMode} onClose={() => setIsStaffOpen(false)} />}
      {!isOwnerUser && isPricingOpen && <PricingModal isOpen={isPricingOpen} isAuthenticated={Boolean(user)} isPremium={hasFullAccessUser} initialPlanId={selectedPlanId} onClose={() => setIsPricingOpen(false)} onSelectPlan={handleSelectPlan} />}
      {!isOwnerUser && isCheckoutOpen && <CheckoutModal isOpen={isCheckoutOpen} planId={selectedPlanId} onBackToPricing={() => { setIsCheckoutOpen(false); setIsPricingOpen(true); }} onClose={() => setIsCheckoutOpen(false)} onPaymentApproved={() => refreshAll()} />}
      {authModal.open && <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onSignIn={signInWithLoginOrEmail} onClose={() => { setPendingPlan(null); setAuthModal((p) => ({ ...p, open: false })); }} onSuccess={handleAuthSuccess} />}
    </>
  );
}
