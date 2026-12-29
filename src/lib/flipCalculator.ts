import { getQuoteAlertLevel, parseUtcTimestamp } from '@/lib/formatters';
import {
  buildOutlierReferenceIndex,
  isReliableOpportunity,
  type OutlierReferenceIndex,
} from '@/lib/outlierFilter';
import {
  BEST_CITY_ORIGIN,
  REAL_CITIES,
  type CatalogItem,
  type FlipFilterState,
  type FlipOpportunity,
  type MarketPrice,
  type OrderSide,
  type RealCity,
} from '@/types/market';

const HOUR_IN_MS = 60 * 60 * 1000;
const REAL_CITY_SET = new Set<string>(REAL_CITIES);

export const DEFAULT_FLIP_FILTERS: FlipFilterState = {
  buyCity: BEST_CITY_ORIGIN,
  buySide: 'direct',
  sellCity: 'Black Market',
  sellSide: 'order',
  search: '',
  tier: 'all',
  enchantment: 'all',
  quality: 'q1-3',
  excludeHighQuality: true,
  minMargin: 0,
  maxMarginPercent: 200,
  antiOutlierEnabled: true,
  maxAgeHours: 'all',
};

function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function extractBuyQuote(row: MarketPrice, side: OrderSide): { price: number; date: string | null } {
  return side === 'direct'
    ? { price: row.sell_price_min, date: row.sell_price_min_date }
    : { price: row.buy_price_max, date: row.buy_price_max_date };
}

function extractSellQuote(row: MarketPrice, side: OrderSide): { price: number; date: string | null } {
  return side === 'direct'
    ? { price: row.buy_price_max, date: row.buy_price_max_date }
    : { price: row.sell_price_min, date: row.sell_price_min_date };
}

/** Identifica a cotação mais antiga do par (pior data entre compra e venda). */
export function pickOldestQuoteDate(
  buyDate: string | null,
  sellDate: string | null
): { oldestIso: string | null; oldestTimestampMs: number | null } {
  const buyTs = parseUtcTimestamp(buyDate);
  const sellTs = parseUtcTimestamp(sellDate);
  if (buyTs === null || sellTs === null) return { oldestIso: null, oldestTimestampMs: null };
  return buyTs <= sellTs
    ? { oldestIso: buyDate, oldestTimestampMs: buyTs }
    : { oldestIso: sellDate, oldestTimestampMs: sellTs };
}

/**
 * Cruza itens ativos (`is_active = true`, `is_hidden = false`) com `market_prices` em O(N),
 * avalia origem fixa ou `BEST_CITY` (7 Cidades Reais excluindo Black Market e o próprio destino),
 * aplica Filtrar Anomalias por cidade candidata e ordena pela maior margem decrescente.
 */
export function calculateFlips(
  catalogItems: CatalogItem[],
  marketPrices: MarketPrice[],
  filters: FlipFilterState,
  nowMs: number = Date.now(),
  precomputedOutlierIndex?: OutlierReferenceIndex
): FlipOpportunity[] {
  if ((filters.buyCity as string) === 'Black Market') return [];
  const isBestCityMode = filters.buyCity === BEST_CITY_ORIGIN;
  const normalizedQuery = normalizeSearchText(filters.search);
  const minMarginValue = Number.isFinite(filters.minMargin) ? filters.minMargin : 0;
  const skipHighQuality = filters.excludeHighQuality || filters.quality === 'q1-3';

  const eligibleItems = new Map<string, CatalogItem>();
  const eligibleIds = new Set<string>();

  for (const item of catalogItems) {
    if (!item.is_active || item.is_hidden) continue;
    if (filters.tier !== 'all' && item.tier !== filters.tier) continue;
    if (filters.enchantment !== 'all' && item.enchantment !== filters.enchantment) continue;
    if (normalizedQuery && !normalizeSearchText(`${item.name_pt} ${item.name_en} ${item.item_id}`).includes(normalizedQuery)) {
      continue;
    }
    eligibleItems.set(item.item_id, item);
    eligibleIds.add(item.item_id);
  }

  if (eligibleItems.size === 0) return [];

  const outlierIndex = precomputedOutlierIndex ?? buildOutlierReferenceIndex(marketPrices, eligibleIds);
  const buyCandidatesMap = new Map<string, MarketPrice[]>();
  const sellMap = new Map<string, MarketPrice>();

  for (const row of marketPrices) {
    if (!eligibleIds.has(row.item_id)) continue;
    if (skipHighQuality && (row.quality === 4 || row.quality === 5)) continue;
    if (typeof filters.quality === 'number' && row.quality !== filters.quality) continue;

    const compositeKey = `${row.item_id}|${row.quality}`;
    if (row.city === filters.sellCity) sellMap.set(compositeKey, row);

    const canBeOrigin = isBestCityMode
      ? REAL_CITY_SET.has(row.city) && row.city !== filters.sellCity
      : row.city === filters.buyCity;
    if (canBeOrigin) {
      const list = buyCandidatesMap.get(compositeKey);
      if (list) list.push(row);
      else buyCandidatesMap.set(compositeKey, [row]);
    }
  }

  const opportunities: FlipOpportunity[] = [];

  for (const [compositeKey, sellRow] of sellMap.entries()) {
    const candidates = buyCandidatesMap.get(compositeKey);
    const item = candidates && candidates.length > 0 ? eligibleItems.get(sellRow.item_id) : undefined;
    if (!candidates || !item) continue;

    const sellQuote = extractSellQuote(sellRow, filters.sellSide);
    if (sellQuote.price <= 0) continue;

    let bestOpportunity: FlipOpportunity | null = null;

    for (const buyRow of candidates) {
      const candidateCity = buyRow.city as RealCity;
      const buyQuote = extractBuyQuote(buyRow, filters.buySide);
      if (buyQuote.price <= 0) continue;

      const profit = sellQuote.price - buyQuote.price;
      if (profit <= 0) continue;

      const profitMargin = (profit / buyQuote.price) * 100;
      if (profitMargin < minMarginValue) continue;

      const reliable = isReliableOpportunity({
        itemId: item.item_id,
        quality: buyRow.quality,
        buyCity: candidateCity,
        sellCity: filters.sellCity,
        buyPrice: buyQuote.price,
        sellPrice: sellQuote.price,
        marginPercent: profitMargin,
        maxMarginPercent: filters.maxMarginPercent,
        antiOutlierEnabled: filters.antiOutlierEnabled,
        index: outlierIndex,
      });
      if (!reliable) continue;

      const { oldestIso, oldestTimestampMs } = pickOldestQuoteDate(buyQuote.date, sellQuote.date);
      if (filters.maxAgeHours !== 'all') {
        if (oldestTimestampMs === null || Math.max(0, nowMs - oldestTimestampMs) > filters.maxAgeHours * HOUR_IN_MS) continue;
      }

      const isBetter =
        !bestOpportunity ||
        buyQuote.price < bestOpportunity.buy_price ||
        (buyQuote.price === bestOpportunity.buy_price &&
          (parseUtcTimestamp(buyQuote.date) ?? 0) > (parseUtcTimestamp(bestOpportunity.buy_price_date) ?? 0));

      if (isBetter) {
        bestOpportunity = {
          id: `${item.item_id}:${buyRow.quality}:${candidateCity}:${filters.sellCity}:${filters.buySide}:${filters.sellSide}`,
          item_id: item.item_id, base_item_id: item.base_item_id, name_pt: item.name_pt, name_en: item.name_en,
          category: item.category, subcategory: item.subcategory, tier: item.tier, enchantment: item.enchantment,
          quality: buyRow.quality, buy_city: candidateCity, sell_city: filters.sellCity,
          buy_side: filters.buySide, sell_side: filters.sellSide, buy_price: buyQuote.price, sell_price: sellQuote.price,
          profit, profit_margin: profitMargin, buy_price_date: buyQuote.date, sell_price_date: sellQuote.date,
          oldest_quote_date: oldestIso, buy_alert_level: getQuoteAlertLevel(buyQuote.date, nowMs),
          sell_alert_level: getQuoteAlertLevel(sellQuote.date, nowMs), oldest_alert_level: getQuoteAlertLevel(oldestIso, nowMs),
        };
      }
    }

    if (bestOpportunity) opportunities.push(bestOpportunity);
  }

  opportunities.sort((a, b) => b.profit_margin - a.profit_margin || b.profit - a.profit);
  return opportunities;
}

export const calculateFlipOpportunities = calculateFlips;
