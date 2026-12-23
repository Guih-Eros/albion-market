import { getRuntimeSupabaseClient } from '@/lib/supabase';
import type { CatalogItem, MarketPrice, RealCity, SellCity } from '@/types/market';

export interface ActiveMarketSnapshot {
  totalCatalogCount: number;
  activeItems: CatalogItem[];
  prices: MarketPrice[];
  isConfigured: boolean;
  fetchedAtIso: string;
  errorMessage: string | null;
}

export interface CatalogPageFilters {
  search: string;
  category: string | 'all';
  tier: number | 'all';
  status: 'all' | 'active' | 'inactive';
  page: number;
  pageSize?: number;
}

export interface CatalogPageResult {
  items: CatalogItem[];
  totalMatched: number;
  errorMessage: string | null;
}

/**
 * Busca todos os itens ativos (`is_active = true`) paginando de 1000 em 1000
 * e carrega os preços de `market_prices` para as cidades de compra e venda selecionadas.
 */
export async function fetchActiveMarketSnapshot(
  buyCity: RealCity,
  sellCity: SellCity
): Promise<ActiveMarketSnapshot> {
  const fetchedAtIso = new Date().toISOString();
  const client = getRuntimeSupabaseClient();

  if (!client) {
    return {
      totalCatalogCount: 0,
      activeItems: [],
      prices: [],
      isConfigured: false,
      fetchedAtIso,
      errorMessage:
        'Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY para carregar dados reais.',
    };
  }

  try {
    const countQuery = client
      .from('items_catalog')
      .select('*', { count: 'exact', head: true });

    const activeItems: CatalogItem[] = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await client
        .from('items_catalog')
        .select('*')
        .eq('is_active', true)
        .order('tier', { ascending: true })
        .order('item_id', { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw new Error(error.message);
      const rows = (data ?? []) as CatalogItem[];
      activeItems.push(...rows);
      if (rows.length < pageSize) break;
      from += pageSize;
    }

    const countResult = await countQuery;
    if (countResult.error) throw new Error(countResult.error.message);
    const totalCatalogCount = countResult.count ?? activeItems.length;

    if (activeItems.length === 0) {
      return {
        totalCatalogCount,
        activeItems: [],
        prices: [],
        isConfigured: true,
        fetchedAtIso,
        errorMessage: null,
      };
    }

    const cities = buyCity === sellCity ? [buyCity] : [buyCity, sellCity];
    const batchSize = 80;
    const batches: string[][] = [];
    for (let i = 0; i < activeItems.length; i += batchSize) {
      batches.push(activeItems.slice(i, i + batchSize).map((item) => item.item_id));
    }

    const batchResponses = await Promise.all(
      batches.map(async (itemIds) => {
        const { data, error } = await client
          .from('market_prices')
          .select('*')
          .in('city', cities)
          .in('item_id', itemIds)
          .limit(1000);

        if (error) throw new Error(error.message);
        return (data ?? []) as MarketPrice[];
      })
    );

    return {
      totalCatalogCount,
      activeItems,
      prices: batchResponses.flat(),
      isConfigured: true,
      fetchedAtIso,
      errorMessage: null,
    };
  } catch (err) {
    return {
      totalCatalogCount: 0,
      activeItems: [],
      prices: [],
      isConfigured: true,
      fetchedAtIso,
      errorMessage: err instanceof Error ? err.message : 'Erro ao consultar dados de mercado.',
    };
  }
}

/**
 * Busca paginada em `items_catalog` para o gerenciador de itens ativos (Marco 5).
 */
export async function searchCatalogPage(filters: CatalogPageFilters): Promise<CatalogPageResult> {
  const client = getRuntimeSupabaseClient();
  if (!client) {
    return { items: [], totalMatched: 0, errorMessage: 'Cliente Supabase não configurado.' };
  }

  const pageSize = filters.pageSize ?? 50;
  const from = Math.max(0, (filters.page - 1) * pageSize);
  const to = from + pageSize - 1;

  let query = client.from('items_catalog').select('*', { count: 'exact' });

  const term = filters.search.trim().replace(/[,%()]/g, ' ');
  if (term) {
    query = query.or(
      `name_pt.ilike.%${term}%,name_en.ilike.%${term}%,item_id.ilike.%${term}%`
    );
  }
  if (filters.category !== 'all') {
    query = query.eq('category', filters.category);
  }
  if (filters.tier !== 'all') {
    query = query.eq('tier', filters.tier);
  }
  if (filters.status === 'active') {
    query = query.eq('is_active', true);
  } else if (filters.status === 'inactive') {
    query = query.eq('is_active', false);
  }

  const { data, count, error } = await query
    .order('is_active', { ascending: false })
    .order('tier', { ascending: true })
    .order('enchantment', { ascending: true })
    .order('name_pt', { ascending: true })
    .range(from, to);

  if (error) {
    return { items: [], totalMatched: 0, errorMessage: error.message };
  }

  return {
    items: (data ?? []) as CatalogItem[],
    totalMatched: count ?? 0,
    errorMessage: null,
  };
}

/**
 * Atualiza `is_active` para um ou múltiplos itens em `items_catalog`.
 */
export async function setCatalogItemsActive(
  itemIds: string[],
  isActive: boolean
): Promise<string | null> {
  if (itemIds.length === 0) return null;
  const client = getRuntimeSupabaseClient();
  if (!client) return 'Cliente Supabase não configurado.';

  const { error } = await client
    .from('items_catalog')
    .update({ is_active: isActive })
    .in('item_id', itemIds);

  return error ? error.message : null;
}
