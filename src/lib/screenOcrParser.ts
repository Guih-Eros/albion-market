import { getRuntimeSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { SellCity } from '@/types/market';

export type CaptureMarketMode = 'sell' | 'buy';

export interface OcrCatalogEntry {
  item_id: string;
  name_pt: string;
  name_en: string;
  normPt: string;
  normEn: string;
  tier: number;
  enchantment: number;
}

export interface DetectedMarketItem {
  id: string;
  item_id: string;
  name_pt: string;
  tier: number;
  enchantment: number;
  quality: number;
  price: number;
  rawLine: string;
}

let cachedCatalog: OcrCatalogEntry[] | null = null;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Carrega e indexa `items_catalog` (ativos) uma única vez na sessão para casar nomes lidos pelo OCR. */
export async function loadOcrCatalogIndex(): Promise<OcrCatalogEntry[]> {
  if (cachedCatalog) return cachedCatalog;
  const client = getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null);
  if (!client) return [];

  const all: OcrCatalogEntry[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from('items_catalog')
      .select('item_id,name_pt,name_en,tier,enchantment')
      .eq('is_active', true)
      .eq('is_hidden', false)
      .range(from, from + 999);

    if (error || !data) break;
    const rows = data as unknown as Array<{
      item_id: string;
      name_pt: string;
      name_en: string;
      tier: number;
      enchantment: number;
    }>;
    for (const r of rows) {
      all.push({
        item_id: r.item_id,
        name_pt: r.name_pt,
        name_en: r.name_en,
        normPt: normalizeText(r.name_pt),
        normEn: normalizeText(r.name_en),
        tier: r.tier,
        enchantment: r.enchantment,
      });
    }
    if (rows.length < 1000) break;
  }

  // Nomes mais longos primeiro para evitar falsos positivos com nomes curtos
  all.sort((a, b) => b.normPt.length - a.normPt.length);
  cachedCatalog = all;
  return all;
}

function detectQuality(normLine: string, fallbackQuality: number): number {
  if (normLine.includes('obra prima') || normLine.includes('masterpiece')) return 5;
  if (normLine.includes('excelente') || normLine.includes('excellent')) return 4;
  if (normLine.includes('excepcional') || normLine.includes('outstanding')) return 3;
  if (normLine.includes(' bom') || normLine.includes(' good')) return 2;
  if (normLine.includes('normal')) return 1;
  return fallbackQuality;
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

function detectTierEnchant(normLine: string): { tier: number | null; enchant: number | null } {
  const match = normLine.match(/\bt([4-8])(?:\.([0-4]))?\b/);
  if (!match) return { tier: null, enchant: null };
  return { tier: Number(match[1]), enchant: match[2] ? Number(match[2]) : null };
}

/**
 * Converte texto bruto do OCR em itens válidos do catálogo do SilverMaker,
 * aplicando deduplicação (`min` para venda, `max` para compra).
 */
export function parseOcrMarketText(
  rawText: string,
  catalog: readonly OcrCatalogEntry[],
  options: { mode: CaptureMarketMode; defaultQuality: number; defaultEnchantment: number }
): DetectedMarketItem[] {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 6);
  const found = new Map<string, DetectedMarketItem>();

  for (const line of lines) {
    const price = extractSilverPrice(line);
    if (price === null) continue;

    const norm = normalizeText(line);
    if (norm.length < 5) continue;

    const { tier, enchant } = detectTierEnchant(norm);
    const targetEnchant = enchant ?? options.defaultEnchantment;
    const quality = detectQuality(norm, options.defaultQuality);

    let matched: OcrCatalogEntry | null = null;
    for (const item of catalog) {
      if (tier !== null && item.tier !== tier) continue;
      if (item.enchantment !== targetEnchant) continue;
      if (
        (item.normPt.length >= 5 && norm.includes(item.normPt)) ||
        (item.normEn.length >= 5 && norm.includes(item.normEn))
      ) {
        matched = item;
        break;
      }
    }

    if (!matched) continue;
    const key = `${matched.item_id}|${quality}`;
    const prev = found.get(key);
    const shouldReplace =
      !prev || (options.mode === 'sell' ? price < prev.price : price > prev.price);

    if (shouldReplace) {
      found.set(key, {
        id: key,
        item_id: matched.item_id,
        name_pt: matched.name_pt,
        tier: matched.tier,
        enchantment: matched.enchantment,
        quality,
        price,
        rawLine: line,
      });
    }
  }

  return Array.from(found.values());
}

/** Envia os itens detectados via OCR para `POST /api/ingest/prices` autenticado com JWT do usuário. */
export async function sendCapturedPricesToApi(
  items: readonly DetectedMarketItem[],
  city: SellCity,
  mode: CaptureMarketMode
): Promise<{ ok: boolean; updatedCount: number; error: string | null }> {
  if (items.length === 0) return { ok: false, updatedCount: 0, error: 'Nenhum item selecionado para envio.' };
  const client = getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null);
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) return { ok: false, updatedCount: 0, error: 'Faça login na sua conta para enviar preços.' };

  const nowIso = new Date().toISOString();
  const payloadItems = items.map((item) => ({
    item_id: item.item_id,
    city,
    quality: item.quality,
    sell_price_min: mode === 'sell' ? item.price : 0,
    sell_price_min_date: mode === 'sell' ? nowIso : null,
    buy_price_max: mode === 'buy' ? item.price : 0,
    buy_price_max_date: mode === 'buy' ? nowIso : null,
  }));

  const res = await fetch('/api/ingest/prices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ server: 'americas', items: payloadItems }),
  });

  const json = (await res.json().catch(() => ({}))) as { updatedCount?: number; error?: string };
  if (!res.ok) {
    return { ok: false, updatedCount: 0, error: json.error ?? `Erro HTTP ${res.status}` };
  }
  return { ok: true, updatedCount: json.updatedCount ?? items.length, error: null };
}
