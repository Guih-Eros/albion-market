'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { FlipFilterBar } from '@/components/FlipFilterBar';
import { FlipTable } from '@/components/FlipTable';
import { OverlayLauncher } from '@/components/OverlayLauncher';
import { HEADER_TOOLS_ID, SM_EVENTS, emitOpenAuth, emitOpenPricing } from '@/components/SiteHeader';
import { useAuthAndMaintenance } from '@/hooks/useAuthAndMaintenance';
import { useRealtimeMarket, type RealtimePricesPayload } from '@/hooks/useRealtimeMarket';
import { DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { formatMarginPercent, formatRelativeTime, formatSilver } from '@/lib/formatters';
import { fetchSecureOpportunities, type SecureOpportunitiesPayload } from '@/lib/marketApi';
import { enforcePlanAccess, resolveEffectiveFilters } from '@/lib/planAccess';
import type { AppTrackedMarketItem } from '@/lib/screenOcrParser';
import { isOwner } from '@/types/auth';
import { formatBuyCityLabel, type FlipFilterState } from '@/types/market';

const ItemManagerModal = dynamic(() => import('@/components/ItemManagerModal').then((m) => m.ItemManagerModal), { ssr: false });
const MarketScreenCaptureModal = dynamic(() => import('@/components/MarketScreenCaptureModal').then((m) => m.MarketScreenCaptureModal), { ssr: false });

const subscribeToolsTarget = (cb: () => void) => { const id = requestAnimationFrame(cb); return () => cancelAnimationFrame(id); };
const getToolsTarget = () => document.getElementById(HEADER_TOOLS_ID);

/** Página `/ofertas`: filtros, tabela de flips, overlay flutuante e gerenciador exclusivo do Dono. */
export default function OfertasPage() {
  const { user, profile, role, isOwnerUser, hasFullAccessUser, refreshProfile } = useAuthAndMaintenance();
  const toolsTarget = useSyncExternalStore(subscribeToolsTarget, getToolsTarget, () => null);
  const canManageCatalog = isOwner(profile);

  const [filters, setFilters] = useState<FlipFilterState>(DEFAULT_FLIP_FILTERS);
  const [serverPayload, setServerPayload] = useState<SecureOpportunitiesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isManagerOpen, setIsManagerOpen] = useState<boolean>(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState<boolean>(false);
  const [hasMountedCapture, setHasMountedCapture] = useState<boolean>(false);
  const [isTrackingActive, setIsTrackingActive] = useState<boolean>(false);
  const [captureStartSignal, setCaptureStartSignal] = useState<number>(0);
  const [appTrackedItems, setAppTrackedItems] = useState<AppTrackedMarketItem[]>([]);

  const hasFetchedOnce = useRef(false);
  const effectiveFilters = useMemo(() => resolveEffectiveFilters(filters, hasFullAccessUser), [filters, hasFullAccessUser]);

  const reloadOpportunities = useCallback(async (forceRefresh = true) => {
    setIsLoading(true);
    try { setServerPayload(await fetchSecureOpportunities(effectiveFilters, { forceRefresh })); }
    finally { setIsLoading(false); }
  }, [effectiveFilters]);

  const handleRealtimeUpdate = useCallback((payload: RealtimePricesPayload) => {
    if (payload.source === 'desktop_app' && Array.isArray(payload.items) && payload.items.length > 0) {
      setAppTrackedItems((prev) => {
        const merged = [...payload.items!, ...prev];
        const seen = new Set<string>();
        const deduped: AppTrackedMarketItem[] = [];
        for (const it of merged) {
          const k = `${it.item_id}|${it.city}|${it.quality}`;
          if (seen.has(k)) continue;
          seen.add(k);
          deduped.push(it);
          if (deduped.length >= 60) break;
        }
        return deduped;
      });
    }
    void fetchSecureOpportunities(effectiveFilters, { forceRefresh: false })
      .then((next) => setServerPayload(next))
      .catch(() => undefined);
  }, [effectiveFilters]);

  const { isLiveConnected } = useRealtimeMarket({
    enabled: hasFullAccessUser,
    onPricesUpdated: handleRealtimeUpdate,
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      fetchSecureOpportunities(effectiveFilters, { signal: controller.signal })
        .then((next) => { if (!controller.signal.aborted) { setServerPayload(next); setIsLoading(false); } })
        .catch(() => { if (!controller.signal.aborted) setIsLoading(false); });
    }, hasFetchedOnce.current ? 160 : 0);
    hasFetchedOnce.current = true;
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [effectiveFilters, user?.id, role]);

  useEffect(() => {
    const onProfileUpdated = () => { void refreshProfile(); };
    window.addEventListener(SM_EVENTS.profileUpdated, onProfileUpdated);
    return () => window.removeEventListener(SM_EVENTS.profileUpdated, onProfileUpdated);
  }, [refreshProfile]);

  const enforcedView = useMemo(() => enforcePlanAccess(serverPayload?.opportunities ?? [], hasFullAccessUser), [serverPayload, hasFullAccessUser]);
  const visibleOpportunities = enforcedView.opportunities;
  const totalRouteCount = serverPayload ? Math.max(serverPayload.totalRouteCount, enforcedView.totalRouteCount) : 0;
  const totalHiddenCount = hasFullAccessUser ? 0 : Math.max(serverPayload?.totalHiddenCount ?? 0, enforcedView.totalHiddenCount);
  const filterResetToken = useMemo(() => JSON.stringify(effectiveFilters), [effectiveFilters]);
  const topMargin = visibleOpportunities.length > 0 ? visibleOpportunities[0].profit_margin : null;
  const activeCount = serverPayload?.activeItemCount ?? 0;
  const totalCatalog = serverPayload?.totalCatalogCount ?? 0;

  const handleOpenPricing = useCallback(() => { if (!isOwnerUser) emitOpenPricing(); }, [isOwnerUser]);
  const handleFilterChange = useCallback((patch: Partial<FlipFilterState>) => setFilters((prev) => ({ ...prev, ...patch })), []);
  const openManager = useCallback(() => {
    if (canManageCatalog) setIsManagerOpen(true);
  }, [canManageCatalog]);

  const handleOpenTracking = useCallback(() => {
    setHasMountedCapture(true);
    setIsCaptureOpen(true);
    if (!isTrackingActive) setCaptureStartSignal((n) => n + 1);
  }, [isTrackingActive]);

  const overlayButton = (
    <div className="flex items-center gap-2">
      {hasFullAccessUser && (
        <button
          id="btn-open-screen-capture"
          type="button"
          onClick={handleOpenTracking}
          title="Iniciar rastreio da janela do Albion Online para atualizar preços em tempo real"
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
            isTrackingActive
              ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25'
              : 'border-[#F59E0B]/45 bg-[#F59E0B]/10 text-[#F59E0B] hover:bg-[#F59E0B]/20'
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${isTrackingActive ? 'bg-[#10B981]' : 'bg-[#F59E0B]'}`} />
          <span>{isTrackingActive ? 'Rastreio: ON' : 'Rastreio'}</span>
        </button>
      )}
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
    </div>
  );

  return (
    <div className="space-y-6">
      {canManageCatalog && toolsTarget && createPortal(
        <button id="btn-manage-active-items" type="button" onClick={openManager} title="Gerenciar catálogo de itens ativos (Exclusivo Dono)" className="inline-flex h-10 items-center gap-2 rounded-md border border-[#F59E0B]/50 bg-[#0B0F19] px-3 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#1E293B]">
          <span>Gerenciar Itens Ativos</span>
          <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">{formatSilver(activeCount)}</span>
        </button>,
        toolsTarget
      )}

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
          <p className="mt-1 text-[11px] text-[#94A3B8]">{formatBuyCityLabel(effectiveFilters.buyCity)} → {effectiveFilters.sellCity}</p>
        </article>
        <article className="sm-surface-card px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Melhor Margem Visível</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8]">
              {isLiveConnected && (
                <span title="Conectado ao canal em tempo real do App SilverMaker" className="inline-flex items-center gap-1 rounded border border-[#10B981]/35 bg-[#10B981]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  Ao vivo
                </span>
              )}
              <span>{serverPayload ? formatRelativeTime(serverPayload.fetchedAtIso) : ''}</span>
            </span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#10B981] tabular-nums">{topMargin !== null ? formatMarginPercent(topMargin) : '—'}</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">{isOwnerUser ? 'Acesso Dono irrestrito ativo' : hasFullAccessUser ? 'Acesso completo a todas as margens' : 'Gratuito: 5 itens na faixa 30%–50%'}</p>
        </article>
      </section>

      <FlipFilterBar filters={effectiveFilters} isLoading={isLoading} isPro={hasFullAccessUser} overlaySlot={overlayButton} onChange={handleFilterChange} onReset={() => setFilters(DEFAULT_FLIP_FILTERS)} onRefresh={() => void reloadOpportunities(true)} onOpenPricing={handleOpenPricing} />
      <FlipTable opportunities={visibleOpportunities} originCity={effectiveFilters.buyCity} totalRouteCount={totalRouteCount} totalHiddenCount={totalHiddenCount} activeItemCount={activeCount} isLoading={isLoading} resetToken={filterResetToken} isPremium={hasFullAccessUser} isOwnerUser={canManageCatalog} isAuthenticated={Boolean(user)} onOpenItemManager={openManager} onOpenAuth={emitOpenAuth} onOpenPricing={handleOpenPricing} />

      {canManageCatalog && isManagerOpen && <ItemManagerModal isOpen={isManagerOpen} canManage={canManageCatalog} onClose={() => { setIsManagerOpen(false); void reloadOpportunities(true); }} />}
      {hasFullAccessUser && hasMountedCapture && (
        <MarketScreenCaptureModal
          isOpen={isCaptureOpen}
          startSignal={captureStartSignal}
          opportunities={visibleOpportunities}
          appTrackedItems={appTrackedItems}
          defaultCity={effectiveFilters.sellCity}
          onClose={() => setIsCaptureOpen(false)}
          onTrackingChange={setIsTrackingActive}
          onPricesIngested={() => void reloadOpportunities(true)}
        />
      )}
    </div>
  );
}
