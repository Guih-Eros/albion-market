'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CopyItemButton } from '@/components/CopyItemButton';
import { formatMarginPercent, formatSilver } from '@/lib/formatters';
import type { FlipFilterState, FlipOpportunity } from '@/types/market';

interface DocumentPictureInPictureApi {
  window: Window | null;
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}
type WindowWithPiP = Window & { documentPictureInPicture?: DocumentPictureInPictureApi };

export interface OverlayLauncherProps {
  filters: FlipFilterState;
  opportunities: FlipOpportunity[];
}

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
}

/**
 * Abre e sincroniza em tempo real a janela flutuante (`460x640`) sobre o jogo via
 * Document Picture-in-Picture (com fallback `window.open` + dica `Win + Ctrl + T`),
 * reutilizando `CopyItemButton` com sufixo de encantamento `.0` a `.4`.
 */
export function OverlayLauncher({ filters, opportunities }: OverlayLauncherProps) {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [isPopupFallback, setIsPopupFallback] = useState(false);
  const overlayWinRef = useRef<Window | null>(null);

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
        targetWin = await winWithPip.documentPictureInPicture.requestWindow({
          width: 460,
          height: 640,
        });
      } catch {
        targetWin = null;
      }
    }

    if (!targetWin) {
      targetWin = window.open('', 'SilverMakerOverlay', 'popup,width=460,height=640');
      usedFallback = true;
    }
    if (!targetWin) return;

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

  const buyModeLabel = filters.buySide === 'direct' ? 'Direta' : 'Ordem';
  const sellModeLabel = filters.sellSide === 'direct' ? 'Direta' : 'Ordem';

  return (
    <>
      <button
        id="btn-open-overlay"
        type="button"
        onClick={handleToggleOverlay}
        className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3.5 text-xs font-semibold transition-colors ${
          portalRoot
            ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
            : 'border-[#1F2937] bg-[#0B0F19] text-[#F8FAFC] hover:border-[#F59E0B]/50 hover:bg-[#1E293B]'
        }`}
      >
        <span>{portalRoot ? 'Fechar Overlay' : 'Abrir Overlay'}</span>
        <span className="font-mono text-[11px] text-[#10B981] tabular-nums">
          ({opportunities.length})
        </span>
      </button>

      {portalRoot &&
        createPortal(
          <div className="flex h-screen flex-col bg-[#0B0F19] text-xs text-[#F8FAFC]">
            <header className="border-b border-[#1F2937] bg-[#111827] px-3.5 py-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#F8FAFC]">
                  Silver<span className="text-[#F59E0B]">Maker</span> • Americas
                </span>
                <span className="font-mono text-[11px] text-[#10B981] tabular-nums">
                  {opportunities.length} flips
                </span>
              </div>
              <p className="mt-1 truncate text-[11px] text-[#94A3B8]">
                <strong className="text-[#F8FAFC]">{filters.buyCity}</strong> ({buyModeLabel}) →{' '}
                <strong className="text-[#F59E0B]">{filters.sellCity}</strong> ({sellModeLabel})
              </p>
              {isPopupFallback && (
                <p className="mt-1 rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-1 text-[10px] text-[#94A3B8]">
                  Fixar sobre o jogo (PowerToys):{' '}
                  <strong className="font-mono text-[#F59E0B]">Win + Ctrl + T</strong>
                </p>
              )}
            </header>

            <div className="flex-1 divide-y divide-[#1F2937] overflow-y-auto">
              {opportunities.length === 0 ? (
                <div className="p-6 text-center text-[#94A3B8]">
                  Nenhum flip ativo nesta rota para os filtros atuais.
                </div>
              ) : (
                opportunities.map((opp) => (
                  <div
                    key={opp.id}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 transition-colors hover:bg-[#1E293B]"
                  >
                    <div className="min-w-0 pr-2">
                      <CopyItemButton
                        itemName={opp.name_pt}
                        enchantment={opp.enchantment}
                        tier={opp.tier}
                        quality={opp.quality}
                      />
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#10B981]">
                        {formatMarginPercent(opp.profit_margin)}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#94A3B8]">
                        {formatSilver(opp.buy_price)} →{' '}
                        <span className="text-[#F8FAFC]">{formatSilver(opp.sell_price)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>,
          portalRoot
        )}
    </>
  );
}
