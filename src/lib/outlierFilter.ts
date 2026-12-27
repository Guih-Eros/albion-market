import { REAL_CITIES, type MarketPrice, type RealCity, type SellCity } from '@/types/market';

const REAL_CITY_SET = new Set<string>(REAL_CITIES);

/** Multiplicador máximo permitido sobre a mediana das Cidades Reais (300%). */
export const MAX_REAL_CITY_MEDIAN_MULTIPLIER = 3;

/** Multiplicador máximo permitido para Q4/Q5 sobre a menor base Q1–Q3 da mesma cidade (250%). */
export const MAX_HIGH_QUALITY_BASE_MULTIPLIER = 2.5;

/**
 * Índices pré-calculados em O(N) para validação instantânea de Filtrar Anomalias por cidade candidata.
 */
export interface OutlierReferenceIndex {
  /** Mediana de `sell_price_min > 0` nas Cidades Reais por chave `${item_id}|${quality}`. */
  realCityMedianByItemQuality: Map<string, number>;
  /** Menor preço positivo entre qualidades 1..3 por chave `${item_id}|${city}`. */
  baseQualityMinByItemCity: Map<string, number>;
}

export interface ReliabilityCheckParams {
  itemId: string;
  quality: number;
  buyCity: RealCity;
  sellCity: SellCity;
  buyPrice: number;
  sellPrice: number;
  marginPercent: number;
  maxMarginPercent: number | null;
  antiOutlierEnabled: boolean;
  index: OutlierReferenceIndex;
}

/**
 * Calcula a mediana numérica exata de uma lista não vazia de preços positivos.
 */
export function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Extrai o menor preço positivo disponível em uma linha de `market_prices` para servir
 * de referência base nas qualidades Q1–Q3 da mesma cidade.
 */
function pickLowestValidRowPrice(row: MarketPrice): number | null {
  if (row.sell_price_min > 0 && row.buy_price_max > 0) {
    return Math.min(row.sell_price_min, row.buy_price_max);
  }
  if (row.sell_price_min > 0) return row.sell_price_min;
  if (row.buy_price_max > 0) return row.buy_price_max;
  return null;
}

/**
 * Constrói os mapas de mediana entre Cidades Reais e de preço base Q1–Q3 por cidade.
 */
export function buildOutlierReferenceIndex(
  marketPrices: readonly MarketPrice[],
  eligibleItemIds?: ReadonlySet<string>
): OutlierReferenceIndex {
  const realCityBuckets = new Map<string, number[]>();
  const baseQualityMinByItemCity = new Map<string, number>();

  for (const row of marketPrices) {
    if (eligibleItemIds && !eligibleItemIds.has(row.item_id)) continue;

    if (REAL_CITY_SET.has(row.city) && row.sell_price_min > 0) {
      const iqKey = `${row.item_id}|${row.quality}`;
      const list = realCityBuckets.get(iqKey);
      if (list) list.push(row.sell_price_min);
      else realCityBuckets.set(iqKey, [row.sell_price_min]);
    }

    if (row.quality >= 1 && row.quality <= 3) {
      const baseCandidate = pickLowestValidRowPrice(row);
      if (baseCandidate !== null) {
        const icKey = `${row.item_id}|${row.city}`;
        const prev = baseQualityMinByItemCity.get(icKey);
        if (prev === undefined || baseCandidate < prev) {
          baseQualityMinByItemCity.set(icKey, baseCandidate);
        }
      }
    }
  }

  const realCityMedianByItemQuality = new Map<string, number>();
  for (const [iqKey, prices] of realCityBuckets.entries()) {
    const median = computeMedian(prices);
    if (median !== null && median > 0) {
      realCityMedianByItemQuality.set(iqKey, median);
    }
  }

  return { realCityMedianByItemQuality, baseQualityMinByItemCity };
}

/**
 * Valida se uma oportunidade de Market Flip é confiável aplicando:
 * 1. Trava de Teto de Margem Máxima (`maxMarginPercent`, quando não nulo).
 * 2. Trava de Mediana das Cidades Reais (`<= 3x` para compra e venda, quando `antiOutlierEnabled`).
 * 3. Trava de Distorção Q4/Q5 vs menor preço Q1–Q3 na mesma cidade (`<= 2.5x`, quando `antiOutlierEnabled`).
 */
export function isReliableOpportunity(params: ReliabilityCheckParams): boolean {
  const {
    itemId,
    quality,
    buyCity,
    sellCity,
    buyPrice,
    sellPrice,
    marginPercent,
    maxMarginPercent,
    antiOutlierEnabled,
    index,
  } = params;

  // Trava 1: Teto de Margem Máxima (ex.: 200% padrão; null = sem limite)
  if (maxMarginPercent !== null && Number.isFinite(maxMarginPercent)) {
    if (marginPercent > maxMarginPercent) return false;
  }

  if (!antiOutlierEnabled) {
    return true;
  }

  // Trava 2: Comparação com a mediana de sell_price_min > 0 entre Cidades Reais
  const median = index.realCityMedianByItemQuality.get(`${itemId}|${quality}`);
  if (median !== undefined && median > 0) {
    const maxAllowedByMedian = median * MAX_REAL_CITY_MEDIAN_MULTIPLIER;
    if (buyPrice > maxAllowedByMedian || sellPrice > maxAllowedByMedian) {
      return false;
    }
  }

  // Trava 3: Distorção entre qualidades Q4/Q5 vs base Q1–Q3 na mesma cidade
  if (quality === 4 || quality === 5) {
    const buyBase = index.baseQualityMinByItemCity.get(`${itemId}|${buyCity}`);
    if (buyBase !== undefined && buyPrice > buyBase * MAX_HIGH_QUALITY_BASE_MULTIPLIER) {
      return false;
    }

    const sellBase = index.baseQualityMinByItemCity.get(`${itemId}|${sellCity}`);
    if (sellBase !== undefined && sellPrice > sellBase * MAX_HIGH_QUALITY_BASE_MULTIPLIER) {
      return false;
    }
  }

  return true;
}
