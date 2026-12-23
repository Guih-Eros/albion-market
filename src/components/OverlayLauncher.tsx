'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatMarginPercent, formatSilver } from '@/lib/formatters';
import { QUALITY_LABELS, type FlipFilterState, type FlipOpportunity } from '@/types/market';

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
  targetDoc.documentElement.style.minWidth = '0';
  targetDoc.documentElement.style.backgroundColor = '#0B0F19';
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

async function copyInsideWindow(targetWin: Window | null, value: string): Promise<boolean> {
  try {
    if (targetWin?.navigator?.clipboard?.writeText) {
      await targetWin.navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* fallback */ }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* fallback */ }
  try {
    const doc = targetWin?.document ?? document;
    const area = doc.createElement('textarea');
    area.value = value;
    Object.assign(area.style, { position: 'fixed', opacity: '0' });
    doc.body.appendChild(area);
    area.select();
    const ok = doc.execCommand('copy');
    doc.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function OverlayLauncher({ filters, opportunities }: OverlayLauncherProps) {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [isPopupFallback, setIsPopupFallback] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const overlayWinRef = useRef<Window | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (overlayWinRef.current && !overlayWinRef.current.closed) overlayWinRef.current.close();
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

  const handleCopyOverlayItem = async (opp: FlipOpportunity) => {
    const ok = await copyInsideWindow(overlayWinRef.current, opp.name_pt);
    if (!ok) return;
    setCopiedId(opp.id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
  };

  const buyModeLabel = filters.buySide === 'direct' ? 'Direta' : 'Ordem';
  const sellModeLabel = filters.sellSide === 'direct' ? 'Direta' : 'Ordem';

  return (
    <>
      <button
        id="btn-open-overlay"
        type="button"
        onClick={handleToggleOverlay}
        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3.5 text-xs font-semibold transition-colors ${
          portalRoot
            ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
            : 'border-[#1F2937] bg-[#0B0F19] text-[#F8FAFC] hover:border-[#F59E0B]/50 hover:bg-[#1E293B]'
        }`}
      >
        <span>{portalRoot ? 'Fechar Overlay' : 'Abrir Overlay'}</span>
        <span className="font-mono text-[11px] text-[#10B981] tabular-nums">({opportunities.length})</span>
      </button>

      {portalRoot &&
        createPortal(
          <div className="flex h-screen flex-col bg-[#0B0F19] text-xs text-[#F8FAFC]">
            <header className="border-b border-[#1F2937] bg-[#111827] px-3.5 py-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#F8FAFC]">Silver<span className="text-[#F59E0B]">Maker</span> • Americas</span>
                <span className="font-mono text-[11px] text-[#10B981] tabular-nums">{opportunities.length} flips</span>
              </div>
              <p className="mt-1 truncate text-[11px] text-[#94A3B8]">
                <strong className="text-[#F8FAFC]">{filters.buyCity}</strong> ({buyModeLabel}) → <strong className="text-[#F59E0B]">{filters.sellCity}</strong> ({sellModeLabel})
              </p>
              {isPopupFallback && (
                <p className="mt-1 rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-1 text-[10px] text-[#94A3B8]">
                  Fixar sobre o jogo (PowerToys): <strong className="font-mono text-[#F59E0B]">Win + Ctrl + T</strong>
                </p>
              )}
            </header>

            <div className="flex-1 divide-y divide-[#1F2937] overflow-y-auto">
              {opportunities.length === 0 ? (
                <div className="p-6 text-center text-[#94A3B8]">Nenhum flip ativo nesta rota para os filtros atuais.</div>
              ) : (
                opportunities.map((opp) => (
                  <button
                    key={opp.id}
                    type="button"
                    onClick={() => handleCopyOverlayItem(opp)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[#1E293B]"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-[#F8FAFC]">{opp.name_pt}</span>
                        {copiedId === opp.id && (
                          <span className="shrink-0 rounded border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                            Copiado!
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                        T{opp.tier}.{opp.enchantment} • {QUALITY_LABELS[opp.quality] ?? `Q${opp.quality}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#10B981]">{formatMarginPercent(opp.profit_margin)}</div>
                      <div className="mt-0.5 text-[10px] text-[#94A3B8]">
                        {formatSilver(opp.buy_price)} → <span className="text-[#F8FAFC]">{formatSilver(opp.sell_price)}</span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>,
          portalRoot
        )}
    </>
  );
}
