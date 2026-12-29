'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  captureCroppedCanvasDataUrl,
  DEFAULT_MARKET_CROP,
  type CropBoxPercent,
} from '@/lib/canvasFrameCapture';
import { formatSilver } from '@/lib/formatters';
import {
  loadOcrCatalogIndex,
  parseOcrMarketText,
  sendCapturedPricesToApi,
  type CaptureMarketMode,
  type DetectedMarketItem,
} from '@/lib/screenOcrParser';
import { ALL_SELL_CITIES, QUALITY_LABELS, type SellCity } from '@/types/market';

export interface MarketScreenCaptureModalProps {
  isOpen: boolean;
  startSignal: number;
  defaultCity?: SellCity;
  onClose: () => void;
  onTrackingChange?: (active: boolean) => void;
  onPricesIngested?: () => void;
}

const SELECT_CLS =
  'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none';

/**
 * Rastreio de mercado pela janela do Albion Online (`getDisplayMedia` focado em janelas + OCR local).
 * Continua rastreando mesmo ao minimizar o modal; detecta se a janela escolhida é o Albion Online
 * e oferece troca rápida caso outra janela seja selecionada.
 */
export function MarketScreenCaptureModal({
  isOpen,
  startSignal,
  defaultCity = 'Black Market',
  onClose,
  onTrackingChange,
  onPricesIngested,
}: MarketScreenCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const handledSignalRef = useRef<number>(0);

  const [isSharing, setIsSharing] = useState(false);
  const [windowLabel, setWindowLabel] = useState<string>('');
  const [isAlbionDetected, setIsAlbionDetected] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [autoSend, setAutoSend] = useState(false);
  const [city, setCity] = useState<SellCity>(defaultCity);
  const [mode, setMode] = useState<CaptureMarketMode>('sell');
  const [lang, setLang] = useState<'por' | 'eng'>('por');
  const [defaultQuality, setDefaultQuality] = useState<number>(1);
  const [defaultEnchantment, setDefaultEnchantment] = useState<number>(0);
  const [crop, setCrop] = useState<CropBoxPercent>(DEFAULT_MARKET_CROP);
  const [detected, setDetected] = useState<DetectedMarketItem[]>([]);
  const [lastRawSnippet, setLastRawSnippet] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('Selecione a janela do Albion Online para iniciar o rastreio.');
  const [sending, setSending] = useState(false);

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

  useEffect(() => () => stopSharing(), [stopSharing]);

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
        setStatusMsg('Albion Online detectado! Rastreio contínuo iniciado — ajuste a moldura sobre a lista de preços.');
      } else {
        setAutoScan(false);
        setStatusMsg(
          `A janela selecionada${label ? ` ("${label}")` : ''} não parece ser o Albion Online. Clique em "Escolher Outra Janela" se quiser trocar.`
        );
      }
    } catch {
      setStatusMsg('Seleção cancelada. Clique em "Escolher Janela do Albion" para tentar novamente.');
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
      setStatusMsg(`Erro ao enviar: ${res.error}`);
      return;
    }
    setStatusMsg(`${res.updatedCount} preço(s) enviado(s) para ${city}! Tabela atualizada ao vivo.`);
    onPricesIngested?.();
  }, [city, mode, onPricesIngested]);

  const scanCurrentFrame = useCallback(async () => {
    if (!videoRef.current || !isSharing || busyRef.current) return;
    busyRef.current = true;
    setIsScanning(true);

    try {
      const dataUrl = captureCroppedCanvasDataUrl(videoRef.current, crop);
      if (!dataUrl) return;
      const [catalog, Tesseract] = await Promise.all([loadOcrCatalogIndex(), import('tesseract.js')]);
      const result = await Tesseract.recognize(dataUrl, lang);
      const rawText = result.data.text ?? '';
      setLastRawSnippet(rawText.slice(0, 320));

      const items = parseOcrMarketText(rawText, catalog, { mode, defaultQuality, defaultEnchantment });
      setDetected(items);

      if (items.length === 0) {
        setStatusMsg('Nenhum item reconhecido neste frame. Enquadre a moldura âmbar na lista de preços do mercado.');
      } else if (autoSend) {
        await handleSend(items);
      } else {
        setStatusMsg(`${items.length} item(ns) detectado(s)! Confira abaixo e clique em "Enviar para o Banco".`);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Erro no OCR: ${err.message}` : 'Falha ao ler a janela.');
    } finally {
      busyRef.current = false;
      setIsScanning(false);
    }
  }, [isSharing, crop, lang, mode, defaultQuality, defaultEnchantment, autoSend, handleSend]);

  useEffect(() => {
    if (!autoScan || !isSharing) return;
    const id = window.setInterval(() => { void scanCurrentFrame(); }, 4500);
    return () => window.clearInterval(id);
  }, [autoScan, isSharing, scanCurrentFrame]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rastreio de Mercado do Albion"
      className={`${isOpen ? 'fixed' : 'hidden'} inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs`}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#1F2937] bg-[#111827] shadow-2xl">
        <header className="flex items-center justify-between border-b border-[#1F2937] px-6 py-4">
          <div>
            <h2 className="text-base font-extrabold text-[#F8FAFC]">Rastreio de Mercado (Janela do Albion)</h2>
            <p className="text-xs text-[#94A3B8]">
              {isSharing
                ? `Assistindo: ${windowLabel || 'Janela selecionada'} ${isAlbionDetected ? '• Albion detectado' : '• Janela não identificada como Albion'}`
                : 'Escolha a janela do Albion Online para ler os preços em tempo real direto no navegador.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isSharing && (
              <button type="button" onClick={onClose} className="rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-1.5 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/20">
                Minimizar (Continuar rastreando)
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">✕ Fechar</button>
          </div>
        </header>

        <div className="grid flex-1 grid-cols-12 gap-5 overflow-y-auto p-6">
          <div className="col-span-7 space-y-4">
            {isSharing && !isAlbionDetected && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#F97316]/50 bg-[#F97316]/10 px-3.5 py-2.5 text-xs text-[#F97316]">
                <span>A janela escolhida não parece ser o Albion Online.</span>
                <button type="button" onClick={() => void startSharing()} className="shrink-0 rounded bg-[#F59E0B] px-2.5 py-1 font-bold text-[#0B0F19]">Escolher Outra Janela</button>
              </div>
            )}

            <div className="grid grid-cols-5 gap-2.5 text-xs">
              <label className="col-span-2 block">
                <span className="text-[11px] font-semibold text-[#94A3B8]">Cidade aberta no jogo</span>
                <select value={city} onChange={(e) => setCity(e.target.value as SellCity)} className={SELECT_CLS}>
                  {ALL_SELL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-[#94A3B8]">Aba</span>
                <select value={mode} onChange={(e) => setMode(e.target.value as CaptureMarketMode)} className={SELECT_CLS}>
                  <option value="sell">Venda (Comprar)</option>
                  <option value="buy">Compra (Vender)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-[#94A3B8]">Qualidade</span>
                <select value={defaultQuality} onChange={(e) => setDefaultQuality(Number(e.target.value))} className={SELECT_CLS}>
                  {[1, 2, 3, 4, 5].map((q) => <option key={q} value={q}>{QUALITY_LABELS[q]}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-[#94A3B8]">Encant. / Idioma</span>
                <div className="mt-1 flex gap-1">
                  <select value={defaultEnchantment} onChange={(e) => setDefaultEnchantment(Number(e.target.value))} className="h-9 w-1/2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-1.5 text-xs text-[#F8FAFC]">
                    {[0, 1, 2, 3, 4].map((en) => <option key={en} value={en}>.{en}</option>)}
                  </select>
                  <select value={lang} onChange={(e) => setLang(e.target.value as 'por' | 'eng')} className="h-9 w-1/2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-1.5 text-xs text-[#F8FAFC]">
                    <option value="por">PT</option>
                    <option value="eng">EN</option>
                  </select>
                </div>
              </label>
            </div>

            <div className="relative aspect-video overflow-hidden rounded-lg border border-[#1F2937] bg-[#0B0F19]">
              <video ref={videoRef} muted playsInline className="h-full w-full object-contain" />
              {!isSharing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-xs text-[#94A3B8]">Escolha a janela do Albion Online entre as janelas abertas.</p>
                  <button type="button" onClick={() => void startSharing()} className="rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#0B0F19] hover:opacity-90">
                    Escolher Janela do Albion
                  </button>
                </div>
              )}
              {isSharing && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border-2 border-[#F59E0B] bg-[#F59E0B]/10"
                  style={{ top: `${crop.top}%`, bottom: `${100 - crop.bottom}%`, left: `${crop.left}%`, right: `${100 - crop.right}%` }}
                />
              )}
            </div>

            <div className="grid grid-cols-4 gap-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3 text-[11px] text-[#94A3B8]">
              {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
                <label key={k} className="block">
                  <div className="flex justify-between"><span>{k === 'top' ? 'Topo' : k === 'bottom' ? 'Base' : k === 'left' ? 'Esquerda' : 'Direita'}</span><span className="font-mono text-[#F8FAFC]">{crop[k]}%</span></div>
                  <input type="range" min={0} max={100} value={crop[k]} onChange={(e) => setCrop((p) => ({ ...p, [k]: Number(e.target.value) }))} className="mt-1 w-full accent-[#F59E0B]" />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isSharing ? (
                  <>
                    <button type="button" onClick={() => void scanCurrentFrame()} disabled={isScanning} className="rounded-md bg-[#F59E0B] px-3.5 py-2 text-xs font-bold text-[#0B0F19] disabled:opacity-50">{isScanning ? 'Lendo...' : 'Ler Agora'}</button>
                    <button type="button" onClick={() => setAutoScan((p) => !p)} className={`rounded-md border px-3 py-2 text-xs font-semibold ${autoScan ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]' : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8]'}`}>{autoScan ? '● Contínuo: ON' : 'Contínuo: OFF'}</button>
                    <button type="button" onClick={() => void startSharing()} className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC]">Trocar Janela</button>
                    <button type="button" onClick={stopSharing} className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs font-semibold text-[#EF4444]">Parar</button>
                  </>
                ) : (
                  <button type="button" onClick={() => void startSharing()} className="rounded-md bg-[#F59E0B] px-3.5 py-2 text-xs font-bold text-[#0B0F19]">Escolher Janela</button>
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#94A3B8]">
                <input type="checkbox" checked={autoSend} onChange={(e) => setAutoSend(e.target.checked)} className="accent-[#10B981]" />
                <span>Enviar automaticamente</span>
              </label>
            </div>
          </div>

          <div className="col-span-5 flex flex-col rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
            <div className="flex items-center justify-between border-b border-[#1F2937] pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F59E0B]">Itens Detectados ({detected.length})</span>
              <button type="button" disabled={detected.length === 0 || sending} onClick={() => void handleSend(detected)} className="rounded-md bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#0B0F19] disabled:opacity-40">{sending ? 'Enviando...' : 'Enviar para o Banco'}</button>
            </div>
            <p className="mt-2.5 rounded border border-[#1F2937] bg-[#111827] px-3 py-2 text-[11px] text-[#94A3B8]">{statusMsg}</p>
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {detected.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#94A3B8]">Nenhum item lido ainda.</div>
              ) : (
                detected.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded-md border border-[#1F2937] bg-[#111827] px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#F8FAFC]">{item.name_pt} <span className="font-mono text-[11px] text-[#F59E0B]">T{item.tier}.{item.enchantment}</span></div>
                      <div className="text-[11px] text-[#94A3B8]">{QUALITY_LABELS[item.quality]} • {city}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono font-bold text-[#10B981] tabular-nums">{formatSilver(item.price)}</span>
                      <button type="button" onClick={() => setDetected((prev) => prev.filter((x) => x.id !== item.id))} className="text-[#94A3B8] hover:text-[#EF4444]">✕</button>
                    </div>
                  </div>
                ))
              )}
            </div>
            {lastRawSnippet && (
              <details className="mt-3 border-t border-[#1F2937] pt-2 text-[11px] text-[#94A3B8]">
                <summary className="cursor-pointer font-semibold hover:text-[#F8FAFC]">Ver texto bruto lido pelo OCR</summary>
                <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap rounded bg-[#111827] p-2 font-mono text-[10px]">{lastRawSnippet}</pre>
              </details>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
