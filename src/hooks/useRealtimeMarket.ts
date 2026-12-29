'use client';

import { useEffect, useRef, useState } from 'react';
import type { AppTrackedMarketItem } from '@/lib/screenOcrParser';
import { getRuntimeSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { REALTIME_MARKET_CHANNEL, REALTIME_PRICES_EVENT } from '@/types/market';

export interface RealtimePricesPayload {
  updatedCount?: number;
  cities?: string[];
  fetchedAtIso?: string;
  source?: 'desktop_app' | 'screen_ocr';
  items?: AppTrackedMarketItem[];
}

export interface UseRealtimeMarketOptions {
  enabled: boolean;
  throttleMs?: number;
  onPricesUpdated: (payload: RealtimePricesPayload) => void;
}

/**
 * Conecta a interface (`/ofertas` e Overlay) ao canal Broadcast do Supabase Realtime
 * disparado por `POST /api/ingest/prices`, agrupando eventos com buffer (`throttleMs = 2500ms`)
 * para atualizar a tabela em tempo real sem sobrecarregar o navegador.
 */
export function useRealtimeMarket({
  enabled,
  throttleMs = 2500,
  onPricesUpdated,
}: UseRealtimeMarketOptions): { isLiveConnected: boolean; lastLiveIso: string | null } {
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [lastLiveIso, setLastLiveIso] = useState<string | null>(null);
  const callbackRef = useRef(onPricesUpdated);
  const timerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<RealtimePricesPayload | null>(null);

  useEffect(() => {
    callbackRef.current = onPricesUpdated;
  }, [onPricesUpdated]);

  useEffect(() => {
    if (!enabled) return;
    const client = getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null);
    if (!client) return;

    const channel = client
      .channel(REALTIME_MARKET_CHANNEL)
      .on('broadcast', { event: REALTIME_PRICES_EVENT }, (msg) => {
        const payload = (msg?.payload ?? {}) as RealtimePricesPayload;
        pendingPayloadRef.current = payload;
        if (payload.fetchedAtIso) setLastLiveIso(payload.fetchedAtIso);

        if (timerRef.current !== null) return;
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const latest = pendingPayloadRef.current ?? {};
          pendingPayloadRef.current = null;
          callbackRef.current(latest);
        }, throttleMs);
      })
      .subscribe((status) => {
        setIsLiveConnected(status === 'SUBSCRIBED');
      });

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setIsLiveConnected(false);
      void client.removeChannel(channel);
    };
  }, [enabled, throttleMs]);

  return { isLiveConnected: enabled && isLiveConnected, lastLiveIso };
}
