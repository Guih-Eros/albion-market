import type { SupabaseClient } from '@supabase/supabase-js';
import { buildOutlierReferenceIndex, type OutlierReferenceIndex } from '@/lib/outlierFilter';
import { ALL_SELL_CITIES, type CatalogItem, type MarketPrice, type PublicDatabase } from '@/types/market';

/** Snapshot do catálogo ativo + preços, mantido em memória no servidor. */
export interface ServerMarketCache {
  expiresAtMs: number;
  loadedAtMs: number;
  fetchedAtIso: string;
  totalCatalogCount: number;
  activeItems: CatalogItem[];
  prices: MarketPrice[];
  /** Índice anti-anomalia pré-calculado uma vez por snapshot para acelerar filtros. */
  outlierIndex: OutlierReferenceIndex;
  /** Resultados já calculados por chave de filtros (o padrão fica pré-calculado). */
  results: Map<string, unknown>;
}

/** O coletor atualiza os preços periodicamente; 3 min de cache é seguro e rápido. */
const SNAPSHOT_TTL_MS = 180_000;
/** Intervalo mínimo entre recargas forçadas (botão Atualizar), evitando martelar o banco. */
const FORCE_REFRESH_MIN_MS = 30_000;
const PRICE_BATCH_SIZE = 22;
const CATALOG_COLUMNS = 'item_id,base_item_id,name_pt,name_en,category,subcategory,tier,enchantment,has_quality,is_active,is_hidden';
const PRICE_COLUMNS = 'item_id,city,quality,sell_price_min,sell_price_min_date,buy_price_max,buy_price_max_date,updated_at';

let cachedSnapshot: ServerMarketCache | null = null;
let inflight: Promise<ServerMarketCache> | null = null;

async function loadActiveItems(client: SupabaseClient<PublicDatabase>): Promise<CatalogItem[]> {
  const items: CatalogItem[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from('items_catalog').select(CATALOG_COLUMNS).eq('is_active', true).eq('is_hidden', false)
      .order('tier', { ascending: true }).order('item_id', { ascending: true }).range(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as CatalogItem[];
    items.push(...rows);
    if (rows.length < 1000) return items;
  }
}

async function loadPrices(client: SupabaseClient<PublicDatabase>, items: CatalogItem[]): Promise<MarketPrice[]> {
  const batches: string[][] = [];
  for (let i = 0; i < items.length; i += PRICE_BATCH_SIZE) {
    batches.push(items.slice(i, i + PRICE_BATCH_SIZE).map((item) => item.item_id));
  }
  const responses = await Promise.all(
    batches.map(async (ids) => {
      const { data, error } = await client
        .from('market_prices').select(PRICE_COLUMNS)
        .in('city', [...ALL_SELL_CITIES]).in('item_id', ids).limit(1000);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as MarketPrice[];
    })
  );
  return responses.flat();
}

async function buildSnapshot(client: SupabaseClient<PublicDatabase>): Promise<ServerMarketCache> {
  const nowMs = Date.now();
  const countPromise = client.from('items_catalog').select('item_id', { count: 'exact', head: true });
  const activeItems = await loadActiveItems(client);
  const [countRes, prices] = await Promise.all([countPromise, activeItems.length > 0 ? loadPrices(client, activeItems) : []]);
  if (countRes.error) throw new Error(countRes.error.message);
  return {
    expiresAtMs: nowMs + SNAPSHOT_TTL_MS,
    loadedAtMs: nowMs,
    fetchedAtIso: new Date(nowMs).toISOString(),
    totalCatalogCount: countRes.count ?? activeItems.length,
    activeItems,
    prices,
    outlierIndex: buildOutlierReferenceIndex(prices),
    results: new Map(),
  };
}

/**
 * Retorna o snapshot em cache. Requisições simultâneas compartilham a mesma carga,
 * e um snapshot expirado continua sendo servido enquanto o novo carrega em segundo plano.
 */
export async function getServerMarketSnapshot(client: SupabaseClient<PublicDatabase>, forceRefresh: boolean): Promise<ServerMarketCache> {
  const nowMs = Date.now();
  const canForce = forceRefresh && (!cachedSnapshot || nowMs - cachedSnapshot.loadedAtMs > FORCE_REFRESH_MIN_MS);
  if (cachedSnapshot && !canForce && cachedSnapshot.expiresAtMs > nowMs) return cachedSnapshot;

  if (!inflight) {
    inflight = buildSnapshot(client)
      .then((snap) => { cachedSnapshot = snap; return snap; })
      .finally(() => { inflight = null; });
  }
  // Stale-while-revalidate: sem forçar, responde já com o snapshot antigo.
  if (cachedSnapshot && !canForce) {
    inflight.catch(() => undefined);
    return cachedSnapshot;
  }
  return inflight;
}

/** Memoiza um cálculo dentro do snapshot atual pela chave de filtros/acesso. */
export function memoizeInSnapshot<T>(snapshot: ServerMarketCache, key: string, compute: () => T): T {
  const hit = snapshot.results.get(key);
  if (hit !== undefined) return hit as T;
  const value = compute();
  if (snapshot.results.size > 200) snapshot.results.clear();
  snapshot.results.set(key, value);
  return value;
}

/** Invalida o snapshot em memória após ingestão de preços em tempo real via App Desktop. */
export function invalidateServerMarketSnapshot(): void {
  cachedSnapshot = null;
}
