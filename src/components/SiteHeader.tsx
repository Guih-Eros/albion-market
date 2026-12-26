'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AuthModal } from '@/components/AuthModal';
import { CheckoutModal } from '@/components/CheckoutModal';
import { Header } from '@/components/Header';
import { PricingModal } from '@/components/PricingModal';
import { StaffPanelModal } from '@/components/StaffPanelModal';
import { useAuthAndMaintenance } from '@/hooks/useAuthAndMaintenance';
import type { AuthModalTab } from '@/types/auth';
import type { BillingPlanId } from '@/types/billing';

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

const NAV_ITEMS = [
  { href: '/', label: 'Início' },
  { href: '/ofertas', label: 'Ofertas' },
  { href: '/tabela', label: 'Tabela' },
] as const;

function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegação principal" className="ml-6 flex shrink-0 items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-1">
      {NAV_ITEMS.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${active ? 'bg-[#F59E0B]/15 text-[#F59E0B]' : 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Cabeçalho global (layout) com abas Início / Ofertas / Tabela e modais de conta e planos. */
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

  const openAuth = useCallback((tab: AuthModalTab) => { setPendingPlan(null); setAuthModal({ open: true, tab }); }, []);
  const openPricing = useCallback(() => { if (!isOwnerUser) setIsPricingOpen(true); }, [isOwnerUser]);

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
    if (!user) { setPendingPlan(planId); setAuthModal({ open: true, tab: 'signup' }); return; }
    setIsCheckoutOpen(true);
  };

  const handleAuthSuccess = () => {
    void refreshAll();
    if (pendingPlan && !isOwnerUser) { setSelectedPlanId(pendingPlan); setPendingPlan(null); setIsCheckoutOpen(true); }
  };

  return (
    <>
      <Header
        navSlot={<MainNav />}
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
      {isStaffUser && <StaffPanelModal isOpen={isStaffOpen} role={role} userDisplayName={userDisplayName} maintenanceMode={maintenanceMode} maintenanceMessage={maintenanceMessage} onToggleMaintenance={toggleMaintenanceMode} onClose={() => setIsStaffOpen(false)} />}
      {!isOwnerUser && <PricingModal isOpen={isPricingOpen} isAuthenticated={Boolean(user)} isPremium={hasFullAccessUser} initialPlanId={selectedPlanId} onClose={() => setIsPricingOpen(false)} onSelectPlan={handleSelectPlan} />}
      {!isOwnerUser && <CheckoutModal isOpen={isCheckoutOpen} planId={selectedPlanId} onBackToPricing={() => { setIsCheckoutOpen(false); setIsPricingOpen(true); }} onClose={() => setIsCheckoutOpen(false)} onPaymentApproved={() => refreshAll()} />}
      <AuthModal isOpen={authModal.open} initialTab={authModal.tab} onSignIn={signInWithLoginOrEmail} onClose={() => { setPendingPlan(null); setAuthModal((p) => ({ ...p, open: false })); }} onSuccess={handleAuthSuccess} />
    </>
  );
}
