'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { OverlayContent } from '@/components/OverlayContent';
import { formatSilver } from '@/lib/formatters';
import { getAccessLimits } from '@/lib/planAccess';
import type { FlipFilterState, FlipOpportunity } from '@/types/market';

interface DocumentPictureInPictureApi {
  window: Window | null;
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}
type WindowWithPiP = Window & { documentPictureInPicture?: DocumentPictureInPictureApi };

export interface OverlayLauncherProps {
  filters: FlipFilterState;
  opportunities: FlipOpportunity[];
  totalRouteCount: number;
  totalHiddenCount?: number;
  isLoading?: boolean;
  isPremium: boolean;
  isOwnerUser?: boolean;
  onChangeFilters: (patch: Partial<FlipFilterState>) => void;
  onResetFilters: () => void;
  onRefresh?: () => void;
  onOpenPricing: () => void;
}

/**
 * Clona todas as folhas de estilo (`document.styleSheets`, `<style>` e `<link rel="stylesheet">`)
 * para o documento da janela flutuante e aplica o fundo Dark Mode `#0B0F19`.
 */
function clonePageStyles(targetDoc: Document) {
  targetDoc.title = 'SilverMaker Overlay — Americas';
  targetDoc.documentElement.className = document.documentElement.className;
  Object.assign(targetDoc.documentElement.style, { minWidth: '0', backgroundColor: '#0B0F19' });
  targetDoc.body.className = 'bg-[#0B0F19] font-sans text-[#F8FAFC] antialiased';
  Object.assign(targetDoc.body.style, {
    minWidth: '0',
    margin: '0',
    backgroundColor: '#0B0F19',
    color: '#F8FAFC',
  });

  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    targetDoc.head.appendChild(node.cloneNode(true));
  });

  Array.from(document.styleSheets).forEach((sheet) => {
    if (sheet.ownerNode) return;
    try {
      const cssText = Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n');
      if (cssText) {
        const inlineStyle = targetDoc.createElement('style');
        inlineStyle.textContent = cssText;
        targetDoc.head.appendChild(inlineStyle);
      }
    } catch { /* Ignora folhas externas bloqueadas por CORS já cobertas por <link> */ }
  });
}

/**
 * Gerenciador da janela flutuante (`460x640`) Always-on-Top via Document Picture-in-Picture API
 * com desbloqueio completo para `hasFullAccess` (Dono, Admin, Moderador e Premium).
 */
export function OverlayLauncher({
  filters,
  opportunities,
  totalRouteCount,
  totalHiddenCount,
  isLoading = false,
  isPremium,
  isOwnerUser = false,
  onChangeFilters,
  onResetFilters,
  onRefresh,
  onOpenPricing,
}: OverlayLauncherProps) {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [isPopupFallback, setIsPopupFallback] = useState(false);
  const overlayWinRef = useRef<Window | null>(null);
  const fullAccess = isOwnerUser || isPremium;
  const accessLimits = getAccessLimits(fullAccess, isOwnerUser);
  const overlayCount = isOwnerUser
    ? opportunities.length
    : Math.min(opportunities.length, accessLimits.maxOverlayOffers);

  useEffect(() => {
    return () => {
      if (overlayWinRef.current && !overlayWinRef.current.closed) {
        overlayWinRef.current.close();
      }
    };
  }, []);

  const handleToggleOverlay = async () => {
    if (overlayWinRef.current && !overlayWinRef.current.closed) {
      overlayWinRef.current.close();
      overlayWinRef.current = null;
      setPortalRoot(null);
      return;
    }

    const winWithPip = window as WindowWithPiP;
    let targetWin: Window | null = null;
    let usedFallback = false;

    if (winWithPip.documentPictureInPicture?.requestWindow) {
      try {
        targetWin = await winWithPip.documentPictureInPicture.requestWindow({ width: 460, height: 640 });
      } catch {
        targetWin = null;
      }
    }

    if (!targetWin) {
      targetWin = window.open('', 'SilverMakerOverlay', 'popup,width=460,height=640');
      usedFallback = true;
    }
    if (!targetWin) return;

    targetWin.document.head.innerHTML = '';
    targetWin.document.body.innerHTML = '';
    clonePageStyles(targetWin.document);
    const mount = targetWin.document.createElement('div');
    mount.id = 'silvermaker-overlay-root';
    targetWin.document.body.appendChild(mount);

    const handleClose = () => {
      overlayWinRef.current = null;
      setPortalRoot(null);
    };
    targetWin.addEventListener('pagehide', handleClose);
    targetWin.addEventListener('beforeunload', handleClose);

    overlayWinRef.current = targetWin;
    setIsPopupFallback(usedFallback);
    setPortalRoot(mount);
  };

  return (
    <>
      <button
        id="btn-open-overlay"
        type="button"
        onClick={handleToggleOverlay}
        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
          portalRoot
            ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25'
            : 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#F59E0B] hover:bg-[#F59E0B]/25'
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 shrink-0">
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <rect x="12" y="10" width="7" height="6" rx="1" fill="currentColor" fillOpacity="0.25" />
        </svg>
        <span>{portalRoot ? 'Fechar Overlay' : 'Overlay'}</span>
        <span className="font-mono text-[11px] text-[#10B981] tabular-nums">({formatSilver(overlayCount)})</span>
      </button>

      {portalRoot &&
        createPortal(
          <OverlayContent
            filters={filters}
            opportunities={opportunities}
            totalRouteCount={totalRouteCount}
            totalHiddenCount={totalHiddenCount}
            isLoading={isLoading}
            isPopupFallback={isPopupFallback}
            isPremium={fullAccess}
            isOwnerUser={isOwnerUser}
            onChangeFilters={onChangeFilters}
            onResetFilters={onResetFilters}
            onRefresh={onRefresh}
            onOpenPricing={() => {
              window.focus();
              onOpenPricing();
            }}
          />,
          portalRoot
        )}
    </>
  );
}
