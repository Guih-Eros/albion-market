import { getQuoteAlertLevel, parseUtcTimestamp } from '@/lib/formatters';
import type {
  CatalogItem,
  FlipFilterState,
  FlipOpportunity,
  MarketPrice,
  OrderSide,
} from '@/types/market';

const HOUR_IN_MS = 60 * 60 * 1000;

export const DEFAULT_FLIP_FILTERS: FlipFilterState = {
  buyCity: 'Caerleon',
  buySide: 'direct',
  sellCity: 'Black Market',
  sellSide: 'order',
  search: '',
  tier: 'all',
  enchantment: 'all',
  quality: 'all',
  minMargin: 0,
  maxAgeHours: 'all',
};

/** Remove acentos e converte texto para minúsculas para busca rápida. */
function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Extrai o preço e a data correspondentes ao lado de compra (`direct` ou `order`). */
function extractBuyQuote(row: MarketPrice, side: OrderSide): { price: number; date: string | null } {
  if (side === 'direct') {
    return { price: row.sell_price_min, date: row.sell_price_min_date };
  }
  return { price: row.buy_price_max, date: row.buy_price_max_date };
}

/** Extrai o preço e a data correspondentes ao lado de venda (`direct` ou `order`). */
function extractSellQuote(row: MarketPrice, side: OrderSide): { price: number; date: string | null } {
  if (side === 'direct') {
    return { price: row.buy_price_max, date: row.buy_price_max_date };
  }
  return { price: row.sell_price_min, date: row.sell_price_min_date };
}

/**
 * Identifica a cotação mais antiga do par (pior data entre compra e venda).
 * Se qualquer uma das datas estiver ausente ou inválida, retorna `null`.
 */
export function pickOldestQuoteDate(
  buyDate: string | null,
  sellDate: string | null
): { oldestIso: string | null; oldestTimestampMs: number | null } {
  const buyTs = parseUtcTimestamp(buyDate);
  const sellTs = parseUtcTimestamp(sellDate);

  if (buyTs === null || sellTs === null) {
    return { oldestIso: null, oldestTimestampMs: null };
  }

  return buyTs <= sellTs
    ? { oldestIso: buyDate, oldestTimestampMs: buyTs }
    : { oldestIso: sellDate, oldestTimestampMs: sellTs };
}

/**
 * Cruza itens ativos (`is_active = true`) com `market_prices`, calcula lucro unitário
 * bruto e margem percentual, aplica todos os filtros e ordena por maior margem decrescente.
 */
export function calculateFlipOpportunities(
  catalogItems: CatalogItem[],
  marketPrices: MarketPrice[],
  filters: FlipFilterState,
  nowMs: number = Date.now()
): FlipOpportunity[] {
  // Regra crítica de domínio: Black Market jamais pode operar como origem de compra
  if ((filters.buyCity as string) === 'Black Market') {
    return [];
  }

  const normalizedQuery = normalizeSearchText(filters.search);
  const minMarginValue = Number.isFinite(filters.minMargin) ? filters.minMargin : 0;

  const eligibleItems = new Map<string, CatalogItem>();
  for (const item of catalogItems) {
    if (!item.is_active || item.is_hidden) continue;
    if (filters.tier !== 'all' && item.tier !== filters.tier) continue;
    if (filters.enchantment !== 'all' && item.enchantment !== filters.enchantment) continue;

    if (normalizedQuery) {
      const haystack = normalizeSearchText(`${item.name_pt} ${item.name_en} ${item.item_id}`);
      if (!haystack.includes(normalizedQuery)) continue;
    }

    eligibleItems.set(item.item_id, item);
  }

  if (eligibleItems.size === 0) {
    return [];
  }

  const buyMap = new Map<string, MarketPrice>();
  const sellMap = new Map<string, MarketPrice>();

  for (const row of marketPrices) {
    if (!eligibleItems.has(row.item_id)) continue;
    if (filters.quality !== 'all' && row.quality !== filters.quality) continue;

    const compositeKey = `${row.item_id}|${row.quality}`;
    if (row.city === filters.buyCity) {
      buyMap.set(compositeKey, row);
    }
    if (row.city === filters.sellCity) {
      sellMap.set(compositeKey, row);
    }
  }

  const opportunities: FlipOpportunity[] = [];

  for (const [compositeKey, buyRow] of buyMap.entries()) {
    const sellRow = sellMap.get(compositeKey);
    if (!sellRow) continue;

    const item = eligibleItems.get(buyRow.item_id);
    if (!item) continue;

    const buyQuote = extractBuyQuote(buyRow, filters.buySide);
    const sellQuote = extractSellQuote(sellRow, filters.sellSide);

    if (buyQuote.price <= 0 || sellQuote.price <= 0) continue;

    const profit = sellQuote.price - buyQuote.price;
    if (profit <= 0) continue;

    const profitMargin = (profit / buyQuote.price) * 100;
    if (profitMargin < minMarginValue) continue;

    const { oldestIso, oldestTimestampMs } = pickOldestQuoteDate(buyQuote.date, sellQuote.date);

    if (filters.maxAgeHours !== 'all') {
      if (oldestTimestampMs === null) continue;
      const ageMs = Math.max(0, nowMs - oldestTimestampMs);
      if (ageMs > filters.maxAgeHours * HOUR_IN_MS) continue;
    }

    opportunities.push({
      id: `${item.item_id}:${buyRow.quality}:${filters.buyCity}:${filters.sellCity}:${filters.buySide}:${filters.sellSide}`,
      item_id: item.item_id,
      base_item_id: item.base_item_id,
      name_pt: item.name_pt,
      name_en: item.name_en,
      category: item.category,
      subcategory: item.subcategory,
      tier: item.tier,
      enchantment: item.enchantment,
      quality: buyRow.quality,
      buy_city: filters.buyCity,
      sell_city: filters.sellCity,
      buy_side: filters.buySide,
      sell_side: filters.sellSide,
      buy_price: buyQuote.price,
      sell_price: sellQuote.price,
      profit,
      profit_margin: profitMargin,
      buy_price_date: buyQuote.date,
      sell_price_date: sellQuote.date,
      oldest_quote_date: oldestIso,
      buy_alert_level: getQuoteAlertLevel(buyQuote.date, nowMs),
      sell_alert_level: getQuoteAlertLevel(sellQuote.date, nowMs),
      oldest_alert_level: getQuoteAlertLevel(oldestIso, nowMs),
    });
  }

  opportunities.sort((a, b) => b.profit_margin - a.profit_margin || b.profit - a.profit);
  return opportunities;
}
