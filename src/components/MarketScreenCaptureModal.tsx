'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppTrackedList } from '@/components/AppTrackedList';
import { CaptureOffersList } from '@/components/CaptureOffersList';
import { sanitizeAlbionItemName } from '@/components/CopyItemButton';
import {
  captureCroppedCanvasDataUrl,
  DEFAULT_MARKET_CROP,
  type CropBoxPercent,
} from '@/lib/canvasFrameCapture';
import { formatSilver } from '@/lib/formatters';
import {
  fetchRecentAppTrackedItems,
  MIN_MATCH_CONFIDENCE,
  sendCapturedPricesToApi,
  verifyTargetItemInOcr,
  type AppTrackedMarketItem,
  type CaptureMarketMode,
  type DetectedMarketItem,
} from '@/lib/screenOcrParser';
import {
  ALL_SELL_CITIES,
  QUALITY_LABELS,
  type FlipOpportunity,
  type SellCity,
} from '@/types/market';

export interface MarketScreenCaptureModalProps {
  isOpen: boolean;
  startSignal: number;
  opportunities: readonly FlipOpportunity[];
  appTrackedItems?: readonly AppTrackedMarketItem[];
  defaultCity?: SellCity;
  onClose: () => void;
  onTrackingChange?: (active: boolean) => void;
  onPricesIngested?: () => void;
}

const SELECT_CLS =
  'mt-1 h-8 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';

/**
 * Rastreio guiado de mercado:
 * 1. Usuário copia um item da lista de ofertas (com Tier, Encantamento e Qualidade) e cola no Albion.
 * 2. OCR verifica se o item na janela compartilhada é o mesmo copiado (exige >= 85% de precisão).
 * 3. Confirmado (>= 85%): atualiza no Supabase e dispara Realtime. Abaixo de 85%: exibe "Falha na detecção".
 */
export function MarketScreenCaptureModal({
  isOpen,
  startSignal,
  opportunities,
  appTrackedItems = [],
  defaultCity = 'Black Market',
  onClose,
  onTrackingChange,
  onPricesIngested,
}: MarketScreenCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<{ lang: string; instance: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> } | null>(null);
  const busyRef = useRef(false);
  const handledSignalRef = useRef<number>(0);

  const [isSharing, setIsSharing] = useState(false);
  const [windowLabel, setWindowLabel] = useState<string>('');
  const [isAlbionDetected, setIsAlbionDetected] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [autoSend, setAutoSend] = useState(true);
  const [city, setCity] = useState<SellCity>(defaultCity);
  const [mode, setMode] = useState<CaptureMarketMode>('sell');
  const [lang, setLang] = useState<'por' | 'eng'>('por');
  const [crop, setCrop] = useState<CropBoxPercent>(DEFAULT_MARKET_CROP);
  const [activeTarget, setActiveTarget] = useState<FlipOpportunity | null>(null);
  const [detected, setDetected] = useState<DetectedMarketItem[]>([]);
  const [rightTab, setRightTab] = useState<'ocr' | 'app'>('ocr');
  const [serverAppItems, setServerAppItems] = useState<AppTrackedMarketItem[]>([]);
  const [loadingAppItems, setLoadingAppItems] = useState(false);
  const [lastRawSnippet, setLastRawSnippet] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('Copie um item à esquerda e cole no mercado do Albion.');
  const [sending, setSending] = useState(false);

  const refreshAppItems = useCallback(async () => {
    setLoadingAppItems(true);
    try {
      setServerAppItems(await fetchRecentAppTrackedItems());
    } finally {
      setLoadingAppItems(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchRecentAppTrackedItems()
      .then((items) => { if (active) setServerAppItems(items); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [isOpen]);

  const mergedAppItems = useMemo(() => {
    const seen = new Set<string>();
    const combined: AppTrackedMarketItem[] = [];
    for (const it of [...appTrackedItems, ...serverAppItems]) {
      const k = `${it.item_id}|${it.city}|${it.quality}`;
      if (seen.has(k)) continue;
      seen.add(k);
      combined.push(it);
      if (combined.length >= 60) break;
    }
    return combined;
  }, [appTrackedItems, serverAppItems]);

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      void workerRef.current.instance.terminate();
      workerRef.current = null;
    }
  }, []);

  const stopSharing = useCallback(() => {
    setAutoScan(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsSharing(false);
    setWindowLabel('');
    setIsAlbionDetected(false);
    onTrackingChange?.(false);
  }, [onTrackingChange]);

  useEffect(() => () => { stopSharing(); terminateWorker(); }, [stopSharing, terminateWorker]);

  const startSharing = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatusMsg('Seu navegador não suporta captura de janela (use Chrome ou Edge).');
      return;
    }
    stopSharing();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'window', frameRate: 5 } as MediaTrackConstraints,
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      const label = track?.label ?? '';
      const looksLikeAlbion = label.toLowerCase().includes('albion');

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      track?.addEventListener('ended', () => stopSharing());

      setIsSharing(true);
      setWindowLabel(label);
      setIsAlbionDetected(looksLikeAlbion);
      onTrackingChange?.(true);

      if (looksLikeAlbion) {
        setAutoScan(true);
        setStatusMsg('Albion Online detectado! Copie um item à esquerda e cole na busca do mercado.');
      } else {
        setAutoScan(false);
        setStatusMsg(`Janela "${label || 'desconhecida'}" não parece ser o Albion Online. Clique em "Trocar Janela" se necessário.`);
      }
    } catch {
      setStatusMsg('Seleção cancelada. Clique em "Escolher Janela" para tentar novamente.');
    }
  }, [stopSharing, onTrackingChange]);

  useEffect(() => {
    if (startSignal > 0 && startSignal !== handledSignalRef.current) {
      handledSignalRef.current = startSignal;
      void startSharing();
    }
  }, [startSignal, startSharing]);

  const handleSend = useCallback(async (itemsToSend: DetectedMarketItem[]) => {
    setSending(true);
    const res = await sendCapturedPricesToApi(itemsToSend, city, mode);
    setSending(false);
    if (!res.ok) {
      setStatusMsg(`Erro ao atualizar banco: ${res.error}`);
      return false;
    }
    const sentIds = new Set(itemsToSend.filter((i) => i.status === 'verified').map((i) => i.id));
    setDetected((prev) => prev.map((it) => (sentIds.has(it.id) ? { ...it, sent: true } : it)));
    setStatusMsg(`${res.updatedCount} item(ns) confirmado(s) e atualizado(s) em ${city}!`);
    onPricesIngested?.();
    return true;
  }, [city, mode, onPricesIngested]);

  const ensureWorkerReady = useCallback(async () => {
    if (workerRef.current && workerRef.current.lang === lang) {
      return workerRef.current.instance;
    }
    terminateWorker();
    setStatusMsg(`Preparando motor OCR (${lang.toUpperCase()})... na 1ª vez pode levar alguns segundos.`);
    const { createWorker } = await import('tesseract.js');
    const instance = await createWorker(lang);
    workerRef.current = { lang, instance };
    return instance;
  }, [lang, terminateWorker]);

  useEffect(() => {
    if (!isOpen) return;
    void ensureWorkerReady().catch(() => undefined);
  }, [isOpen, ensureWorkerReady]);

  const scanCurrentFrame = useCallback(async () => {
    if (!videoRef.current || !isSharing || busyRef.current) return;
    if (!activeTarget) {
      setStatusMsg('Selecione e copie um item na lista "Ofertas" à esquerda antes de ler a tela.');
      return;
    }
    busyRef.current = true;
    setIsScanning(true);

    try {
      const dataUrl = captureCroppedCanvasDataUrl(videoRef.current, crop);
      if (!dataUrl) {
        setStatusMsg('Aguardando vídeo da janela do Albion (verifique se o jogo não está minimizado).');
        return;
      }
      const worker = await ensureWorkerReady();
      setStatusMsg(`Lendo "${sanitizeAlbionItemName(activeTarget.name_pt)}" na tela...`);
      const result = await worker.recognize(dataUrl);
      const rawText = result.data.text ?? '';
      setLastRawSnippet(rawText.slice(0, 320));

      const verifiedItem = verifyTargetItemInOcr(rawText, activeTarget);
      setDetected((prev) => [verifiedItem, ...prev.filter((x) => !(x.item_id === verifiedItem.item_id && x.quality === verifiedItem.quality))].slice(0, 30));

      if (verifiedItem.status === 'failed') {
        setStatusMsg(verifiedItem.reason);
      } else if (autoSend) {
        await handleSend([verifiedItem]);
      } else {
        setStatusMsg(`Confirmado (${verifiedItem.confidence}%)! Clique em "Enviar" para gravar no banco.`);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Erro no OCR: ${err.message}` : 'Falha ao ler a janela.');
    } finally {
      busyRef.current = false;
      setIsScanning(false);
    }
  }, [isSharing, activeTarget, crop, ensureWorkerReady, autoSend, handleSend]);

  useEffect(() => {
    if (!autoScan || !isSharing || !activeTarget) return;
    const id = window.setInterval(() => { void scanCurrentFrame(); }, 2500);
    return () => window.clearInterval(id);
  }, [autoScan, isSharing, activeTarget, scanCurrentFrame]);

  const handleSelectOffer = useCallback((opp: FlipOpportunity, copiedText: string) => {
    setActiveTarget(opp);
    const qLabel = QUALITY_LABELS[opp.quality] ?? `Q${opp.quality}`;
    setStatusMsg(`Copiado "${copiedText}" (T${opp.tier}.${opp.enchantment} • ${qLabel}). Cole no mercado do Albion!`);
  }, []);

  const pendingVerified = detected.filter((d) => d.status === 'verified' && !d.sent);

  return (
    <div role="dialog" aria-modal="true" aria-label="Rastreio Guiado de Mercado" className={`${isOpen ? 'fixed' : 'hidden'} inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs`}>
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#1F2937] bg-[#111827] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[#1F2937] px-5 py-3.5">
          <div>
            <h2 className="text-base font-extrabold text-[#F8FAFC]">Rastreio Guiado do Mercado (Precisão ≥ {MIN_MATCH_CONFIDENCE}%)</h2>
            <p className="text-xs text-[#94A3B8]">
              {isSharing
                ? `Assistindo: ${windowLabel || 'Janela selecionada'} ${isAlbionDetected ? '• Albion detectado' : '• Janela não identificada como Albion'}`
                : 'Copie um item da oferta, cole no mercado do Albion e o rastreio confirma e atualiza o banco.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isSharing && (
              <button type="button" onClick={onClose} className="rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-1.5 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/20">
                Minimizar (Continuar)
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">✕ Fechar</button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-12 gap-4 p-4">
          {/* Coluna 1: Ofertas filtradas para copiar */}
          <div className="col-span-4 min-h-0">
            <CaptureOffersList opportunities={opportunities} activeTargetId={activeTarget?.id ?? null} onSelectAndCopy={handleSelectOffer} />
          </div>

          {/* Coluna 2: Janela do Albion + Recorte + Controles */}
          <div className="col-span-4 flex min-h-0 flex-col gap-3 overflow-y-auto">
            {isSharing && !isAlbionDetected && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#F97316]/50 bg-[#F97316]/10 px-3 py-2 text-[11px] text-[#F97316]">
                <span>Janela não parece ser o Albion.</span>
                <button type="button" onClick={() => void startSharing()} className="shrink-0 rounded bg-[#F59E0B] px-2 py-0.5 font-bold text-[#0B0F19]">Trocar</button>
              </div>
            )}

            <div className="rounded-lg border border-[#F59E0B]/40 bg-[#0B0F19] px-3 py-2.5 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">Item Alvo Copiado</div>
              {activeTarget ? (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[#F8FAFC]">{sanitizeAlbionItemName(activeTarget.name_pt)}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[#F59E0B]">
                    T{activeTarget.tier}.{activeTarget.enchantment} • {QUALITY_LABELS[activeTarget.quality]}
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-[#94A3B8]">Clique em um item na lista à esquerda para copiar.</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="block">
                <span className="text-[10px] font-semibold text-[#94A3B8]">Cidade no jogo</span>
                <select value={city} onChange={(e) => setCity(e.target.value as SellCity)} className={SELECT_CLS}>
                  {ALL_SELL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-[#94A3B8]">Aba</span>
                <select value={mode} onChange={(e) => setMode(e.target.value as CaptureMarketMode)} className={SELECT_CLS}>
                  <option value="sell">Venda</option>
                  <option value="buy">Compra</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-[#94A3B8]">Idioma</span>
                <select value={lang} onChange={(e) => setLang(e.target.value as 'por' | 'eng')} className={SELECT_CLS}>
                  <option value="por">PT-BR</option>
                  <option value="eng">EN</option>
                </select>
              </label>
            </div>

            <div className="relative aspect-video shrink-0 overflow-hidden rounded-lg border border-[#1F2937] bg-[#0B0F19]">
              <video ref={videoRef} muted playsInline className="h-full w-full object-contain" />
              {!isSharing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
                  <p className="text-xs text-[#94A3B8]">Selecione a janela do Albion Online.</p>
                  <button type="button" onClick={() => void startSharing()} className="rounded-md bg-[#F59E0B] px-3.5 py-2 text-xs font-bold text-[#0B0F19]">Escolher Janela</button>
                </div>
              )}
              {isSharing && (
                <div aria-hidden="true" className="pointer-events-none absolute border-2 border-[#F59E0B] bg-[#F59E0B]/10" style={{ top: `${crop.top}%`, bottom: `${100 - crop.bottom}%`, left: `${crop.left}%`, right: `${100 - crop.right}%` }} />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-2.5 text-[10px] text-[#94A3B8]">
              {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
                <label key={k} className="block">
                  <div className="flex justify-between"><span>{k === 'top' ? 'Topo' : k === 'bottom' ? 'Base' : k === 'left' ? 'Esquerda' : 'Direita'}</span><span className="font-mono text-[#F8FAFC]">{crop[k]}%</span></div>
                  <input type="range" min={0} max={100} value={crop[k]} onChange={(e) => setCrop((p) => ({ ...p, [k]: Number(e.target.value) }))} className="mt-0.5 w-full accent-[#F59E0B]" />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isSharing ? (
                <>
                  <button type="button" onClick={() => void scanCurrentFrame()} disabled={isScanning || !activeTarget} className="rounded-md bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-[#0B0F19] disabled:opacity-40">{isScanning ? 'Lendo...' : 'Ler Agora'}</button>
                  <button type="button" onClick={() => setAutoScan((p) => !p)} className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${autoScan ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]' : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8]'}`}>{autoScan ? '● Auto: ON' : 'Auto: OFF'}</button>
                  <button type="button" onClick={() => void startSharing()} className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC]">Trocar</button>
                  <button type="button" onClick={stopSharing} className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-2.5 py-1.5 text-xs font-semibold text-[#EF4444]">Parar</button>
                </>
              ) : (
                <button type="button" onClick={() => void startSharing()} className="rounded-md bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-[#0B0F19]">Escolher Janela</button>
              )}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#94A3B8]">
              <input type="checkbox" checked={autoSend} onChange={(e) => setAutoSend(e.target.checked)} className="accent-[#10B981]" />
              <span>Atualizar banco automaticamente quando ≥ {MIN_MATCH_CONFIDENCE}%</span>
            </label>
          </div>

          {/* Coluna 3: Itens Detectados (OCR vs App Desktop) */}
          <div className="col-span-4 flex min-h-0 flex-col rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#1F2937] pb-2.5">
              <div className="grid grid-cols-2 rounded-md border border-[#1F2937] bg-[#111827] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setRightTab('ocr')}
                  className={`rounded px-2.5 py-1 transition-colors ${rightTab === 'ocr' ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
                >
                  OCR ({detected.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('app')}
                  className={`rounded px-2.5 py-1 transition-colors ${rightTab === 'app' ? 'bg-[#1E293B] text-[#10B981]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}
                >
                  App ({mergedAppItems.length})
                </button>
              </div>

              {rightTab === 'ocr' && (
                <div className="flex items-center gap-1.5">
                  {pendingVerified.length > 0 && (
                    <button type="button" disabled={sending} onClick={() => void handleSend(pendingVerified)} className="rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#0B0F19] disabled:opacity-40">
                      {sending ? '...' : `Enviar (${pendingVerified.length})`}
                    </button>
                  )}
                  {detected.length > 0 && (
                    <button type="button" onClick={() => setDetected([])} className="rounded border border-[#1F2937] px-2 py-1 text-[11px] text-[#94A3B8] hover:text-[#F8FAFC]">Limpar</button>
                  )}
                </div>
              )}
            </div>

            {rightTab === 'app' ? (
              <AppTrackedList
                items={mergedAppItems}
                opportunities={opportunities}
                isLoading={loadingAppItems}
                onRefresh={() => void refreshAppItems()}
              />
            ) : (
              <>
                <p className="mt-2 rounded border border-[#1F2937] bg-[#111827] px-2.5 py-2 text-[11px] text-[#94A3B8]">{statusMsg}</p>

                <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1">
                  {detected.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#94A3B8]">Nenhuma verificação feita ainda.</div>
                  ) : (
                    detected.map((item) => {
                      const isOk = item.status === 'verified';
                      return (
                        <div key={item.id} className={`rounded-md border p-2.5 text-xs ${isOk ? 'border-[#10B981]/40 bg-[#10B981]/5' : 'border-[#EF4444]/45 bg-[#EF4444]/8'}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-[#F8FAFC]">{item.name_pt}</div>
                              <div className="mt-0.5 text-[10px] text-[#94A3B8]">
                                T{item.tier}.{item.enchantment} • {QUALITY_LABELS[item.quality]} • {city}
                              </div>
                            </div>
                            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${isOk ? 'bg-[#10B981]/20 text-[#10B981]' : 'bg-[#EF4444]/20 text-[#EF4444]'}`}>
                              {isOk ? `${item.confidence}%` : `Falha • ${item.confidence}%`}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className={`text-[11px] ${isOk ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                              {isOk ? (item.sent ? '✓ Atualizado no banco' : 'Confirmado (pronto p/ envio)') : item.reason}
                            </span>
                            {item.price !== null && (
                              <span className="font-mono text-xs font-bold text-[#F8FAFC] tabular-nums">{formatSilver(item.price)}</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {lastRawSnippet && (
                  <details className="mt-2 border-t border-[#1F2937] pt-2 text-[11px] text-[#94A3B8]">
                    <summary className="cursor-pointer font-semibold hover:text-[#F8FAFC]">Ver texto bruto do OCR</summary>
                    <pre className="mt-1 max-h-20 overflow-auto whitespace-pre-wrap rounded bg-[#111827] p-2 font-mono text-[10px]">{lastRawSnippet}</pre>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
