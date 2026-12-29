import { sanitizeAlbionItemName } from '@/components/CopyItemButton';
import { getRuntimeSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { FlipOpportunity, SellCity } from '@/types/market';

export type CaptureMarketMode = 'sell' | 'buy';

/** Precisão mínima exigida (85%) para confirmar que o item na tela é o mesmo item copiado. */
export const MIN_MATCH_CONFIDENCE = 85;

export interface DetectedMarketItem {
  id: string;
  item_id: string;
  name_pt: string;
  tier: number;
  enchantment: number;
  quality: number;
  price: number | null;
  confidence: number;
  status: 'verified' | 'failed';
  reason: string;
  sent?: boolean;
  rawLine: string;
  checkedAtIso: string;
}

function normalizeAlpha(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bigrams(str: string): Map<string, number> {
  const map = new Map<string, number>();
  const compact = str.replace(/\s+/g, ' ');
  for (let i = 0; i < compact.length - 1; i++) {
    const bg = compact.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

/** Similaridade Dice-bigram (0..1) entre o nome esperado e o trecho lido pelo OCR. */
function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (b.includes(a)) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const mapA = bigrams(a);
  const mapB = bigrams(b);
  let overlap = 0;
  for (const [bg, countA] of mapA.entries()) {
    const countB = mapB.get(bg) ?? 0;
    overlap += Math.min(countA, countB);
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

/** Melhor similaridade (0..100) do nome alvo dentro de uma linha OCR (ignorando números/preços). */
function computeNameConfidence(targetNorm: string, ocrLineAlpha: string): number {
  if (!targetNorm || !ocrLineAlpha) return 0;
  if (ocrLineAlpha.includes(targetNorm)) return 100;

  const targetTokens = targetNorm.split(' ').filter((t) => t.length >= 2);
  const lineTokens = ocrLineAlpha.split(' ').filter((t) => t.length >= 2);
  if (targetTokens.length === 0 || lineTokens.length === 0) return 0;

  // Testa janelas deslizantes de tamanho semelhante ao nome alvo para não penalizar palavras extras na linha
  const winSize = Math.min(lineTokens.length, targetTokens.length + 1);
  let bestDice = diceSimilarity(targetNorm, ocrLineAlpha);
  for (let i = 0; i <= lineTokens.length - winSize; i++) {
    const windowStr = lineTokens.slice(i, i + winSize).join(' ');
    const d = diceSimilarity(targetNorm, windowStr);
    if (d > bestDice) bestDice = d;
  }

  let matchedTokens = 0;
  for (const tt of targetTokens) {
    const bestTok = Math.max(...lineTokens.map((lt) => diceSimilarity(tt, lt)));
    if (bestTok >= 0.78) matchedTokens += 1;
  }
  const tokenRatio = matchedTokens / targetTokens.length;

  return Math.round(Math.min(100, (bestDice * 0.65 + tokenRatio * 0.35) * 100));
}

function detectExplicitQuality(alphaLine: string): number | null {
  if (alphaLine.includes('obra prima') || alphaLine.includes('masterpiece')) return 5;
  if (alphaLine.includes('excelente') || alphaLine.includes('excellent')) return 4;
  if (alphaLine.includes('excepcional') || alphaLine.includes('outstanding')) return 3;
  if (/\bbom\b|\bgood\b/.test(alphaLine)) return 2;
  if (/\bnormal\b/.test(alphaLine)) return 1;
  return null;
}

function extractSilverPrice(line: string): number | null {
  const matches = line.match(/\b\d{1,3}(?:[.,\s]\d{3})+\b|\b\d{3,9}\b/g);
  if (!matches) return null;

  let best: number | null = null;
  for (const raw of matches) {
    const cleaned = Number(raw.replace(/[.,\s]/g, ''));
    if (Number.isFinite(cleaned) && cleaned >= 100 && cleaned <= 999_999_999) {
      if (best === null || cleaned > best) best = cleaned;
    }
  }
  return best;
}

/**
 * Compara o texto lido pelo OCR contra o item alvo copiado das ofertas.
 * Exige precisão >= 85% e preço válido; caso contrário retorna `status: 'failed'` (Falha na detecção).
 */
export function verifyTargetItemInOcr(
  rawText: string,
  target: Pick<FlipOpportunity, 'item_id' | 'name_pt' | 'name_en' | 'tier' | 'enchantment' | 'quality'>
): DetectedMarketItem {
  const checkedAtIso = new Date().toISOString();
  const cleanPt = sanitizeAlbionItemName(target.name_pt);
  const cleanEn = sanitizeAlbionItemName(target.name_en);
  const normPt = normalizeAlpha(cleanPt);
  const normEn = normalizeAlpha(cleanEn);

  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 2);
  let bestConfidence = 0;
  let bestPrice: number | null = null;
  let bestLine = '';
  let qualityMismatch = false;

  for (let i = 0; i < lines.length; i++) {
    const next1 = i + 1 < lines.length ? lines[i + 1] : '';
    const next2 = i + 2 < lines.length ? lines[i + 2] : '';
    const combined = next1 ? `${lines[i]} ${next1}` : lines[i];
    const alphaSingle = normalizeAlpha(lines[i]);
    const alphaCombined = normalizeAlpha(combined);

    const scorePt = Math.max(computeNameConfidence(normPt, alphaSingle), computeNameConfidence(normPt, alphaCombined));
    const scoreEn = Math.max(computeNameConfidence(normEn, alphaSingle), computeNameConfidence(normEn, alphaCombined));
    let score = Math.max(scorePt, scoreEn);

    const detectedQ = detectExplicitQuality(alphaCombined);
    const mismatch = detectedQ !== null && detectedQ !== target.quality;
    if (mismatch) score = Math.max(0, score - 25);

    const linePrice =
      extractSilverPrice(lines[i]) ??
      extractSilverPrice(combined) ??
      (next2 ? extractSilverPrice(next2) : null);

    if (score > bestConfidence || (score === bestConfidence && bestPrice === null && linePrice !== null)) {
      bestConfidence = score;
      bestPrice = linePrice;
      bestLine = lines[i];
      qualityMismatch = mismatch;
    }
  }

  const isVerified = bestConfidence >= MIN_MATCH_CONFIDENCE && bestPrice !== null;
  let reason = `Confirmado com ${bestConfidence}% de precisão`;
  if (!isVerified) {
    if (qualityMismatch) {
      reason = `Falha na detecção (${bestConfidence}%): qualidade na tela diverge do item copiado`;
    } else if (bestConfidence < MIN_MATCH_CONFIDENCE) {
      reason = `Falha na detecção: precisão ${bestConfidence}% (mínimo ${MIN_MATCH_CONFIDENCE}%)`;
    } else {
      reason = `Falha na detecção (${bestConfidence}%): preço em prata não localizado na tela`;
    }
  }

  return {
    id: `${target.item_id}|${target.quality}|${checkedAtIso}`,
    item_id: target.item_id,
    name_pt: cleanPt,
    tier: target.tier,
    enchantment: target.enchantment,
    quality: target.quality,
    price: bestPrice,
    confidence: bestConfidence,
    status: isVerified ? 'verified' : 'failed',
    reason,
    sent: false,
    rawLine: bestLine,
    checkedAtIso,
  };
}

/** Envia itens verificados (`status === 'verified'`) para `POST /api/ingest/prices` com Bearer JWT. */
export async function sendCapturedPricesToApi(
  items: readonly DetectedMarketItem[],
  city: SellCity,
  mode: CaptureMarketMode
): Promise<{ ok: boolean; updatedCount: number; error: string | null }> {
  const verified = items.filter((item) => item.status === 'verified' && item.price !== null && item.price > 0);
  if (verified.length === 0) {
    return { ok: false, updatedCount: 0, error: 'Nenhum item confirmado (≥ 85%) para envio.' };
  }

  const client = getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null);
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) return { ok: false, updatedCount: 0, error: 'Faça login na sua conta para enviar preços.' };

  const nowIso = new Date().toISOString();
  const payloadItems = verified.map((item) => ({
    item_id: item.item_id,
    city,
    quality: item.quality,
    sell_price_min: mode === 'sell' ? item.price! : 0,
    sell_price_min_date: mode === 'sell' ? nowIso : null,
    buy_price_max: mode === 'buy' ? item.price! : 0,
    buy_price_max_date: mode === 'buy' ? nowIso : null,
  }));

  const res = await fetch('/api/ingest/prices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ server: 'americas', source: 'screen_ocr', items: payloadItems }),
  });

  const json = (await res.json().catch(() => ({}))) as { updatedCount?: number; error?: string };
  if (!res.ok) return { ok: false, updatedCount: 0, error: json.error ?? `Erro HTTP ${res.status}` };
  return { ok: true, updatedCount: json.updatedCount ?? verified.length, error: null };
}

export interface AppTrackedMarketItem {
  item_id: string;
  city: SellCity;
  quality: number;
  sell_price_min: number;
  buy_price_max: number;
  fetchedAtIso: string;
}

/** Busca os últimos itens rastreados e enviados pelo Aplicativo Desktop (`GET /api/ingest/prices`). */
export async function fetchRecentAppTrackedItems(): Promise<AppTrackedMarketItem[]> {
  const client = getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null);
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) return [];

  try {
    const res = await fetch('/api/ingest/prices', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { items?: AppTrackedMarketItem[] };
    return Array.isArray(json.items) ? json.items : [];
  } catch {
    return [];
  }
}
