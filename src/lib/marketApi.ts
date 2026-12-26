import { getRuntimeSupabaseClient } from '@/lib/supabase';
import type {
  CatalogItem,
  CatalogStatusFilter,
  FlipFilterState,
  FlipOpportunity,
} from '@/types/market';

export interface SecureOpportunitiesPayload {
  opportunities: FlipOpportunity[];
  totalRouteCount: number;
  totalHiddenCount: number;
  activeItemCount: number;
  totalCatalogCount: number;
  hasFullAccess: boolean;
  fetchedAtIso: string;
  errorMessage: string | null;
}

export interface CatalogPageFilters {
  search: string;
  category: string | 'all';
  tier: number | 'all';
  status: CatalogStatusFilter;
  page: number;
  pageSize?: number;
}

export interface CatalogPageResult {
  items: CatalogItem[];
  totalMatched: number;
  errorMessage: string | null;
}

/**
 * Consulta as oportunidades calculadas e filtradas no servidor (`POST /api/opportunities`),
 * enviando o JWT da sessão atual quando o usuário estiver autenticado.
 * Impede a exposição direta da tabela completa `market_prices` no navegador.
 */
export async function fetchSecureOpportunities(
  filters: FlipFilterState,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<SecureOpportunitiesPayload> {
  const client = getRuntimeSupabaseClient();
  let accessToken: string | null = null;

  if (client) {
    try {
      const { data } = await client.auth.getSession();
      accessToken = data.session?.access_token ?? null;
    } catch {
      accessToken = null;
    }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  try {
    const response = await fetch('/api/opportunities', {
      method: 'POST',
      headers,
      cache: 'no-store',
      signal: options?.signal,
      body: JSON.stringify({
        originCity: filters.buyCity,
        originOrderType: filters.buySide,
        destCity: filters.sellCity,
        destOrderType: filters.sellSide,
        filters,
        forceRefresh: Boolean(options?.forceRefresh),
      }),
    });

    const data = (await response.json()) as SecureOpportunitiesPayload;
    return {
      opportunities: Array.isArray(data.opportunities) ? data.opportunities : [],
      totalRouteCount: typeof data.totalRouteCount === 'number' ? data.totalRouteCount : 0,
      totalHiddenCount: typeof data.totalHiddenCount === 'number' ? data.totalHiddenCount : 0,
      activeItemCount: typeof data.activeItemCount === 'number' ? data.activeItemCount : 0,
      totalCatalogCount: typeof data.totalCatalogCount === 'number' ? data.totalCatalogCount : 0,
      hasFullAccess: Boolean(data.hasFullAccess),
      fetchedAtIso: typeof data.fetchedAtIso === 'string' ? data.fetchedAtIso : new Date().toISOString(),
      errorMessage: data.errorMessage ?? (!response.ok ? 'Falha ao consultar ofertas.' : null),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    return {
      opportunities: [],
      totalRouteCount: 0,
      totalHiddenCount: 0,
      activeItemCount: 0,
      totalCatalogCount: 0,
      hasFullAccess: false,
      fetchedAtIso: new Date().toISOString(),
      errorMessage: err instanceof Error ? err.message : 'Falha de rede ao consultar oportunidades.',
    };
  }
}

/**
 * Busca paginada em `items_catalog` para o gerenciador de itens ativos (exclusivo Premium/Staff).
 * Fora do status `'hidden'`, aplica obrigatoriamente `.eq('is_hidden', false)`.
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
    query = query.or(`name_pt.ilike.%${term}%,name_en.ilike.%${term}%,item_id.ilike.%${term}%`);
  }
  if (filters.category !== 'all') query = query.eq('category', filters.category);
  if (filters.tier !== 'all') query = query.eq('tier', filters.tier);

  if (filters.status === 'hidden') {
    query = query.eq('is_hidden', true);
  } else {
    query = query.eq('is_hidden', false);
    if (filters.status === 'active') query = query.eq('is_active', true);
    else if (filters.status === 'inactive') query = query.eq('is_active', false);
  }

  const { data, count, error } = await query
    .order('is_active', { ascending: false })
    .order('tier', { ascending: true })
    .order('enchantment', { ascending: true })
    .order('name_pt', { ascending: true })
    .range(from, to);

  if (error) return { items: [], totalMatched: 0, errorMessage: error.message };
  return { items: (data ?? []) as CatalogItem[], totalMatched: count ?? 0, errorMessage: null };
}

/** Atualiza `is_active` e/ou `is_hidden` para um ou múltiplos itens em `items_catalog`. */
export async function updateCatalogItemsFlags(
  itemIds: string[],
  patch: { is_active?: boolean; is_hidden?: boolean }
): Promise<string | null> {
  if (itemIds.length === 0) return null;
  const client = getRuntimeSupabaseClient();
  if (!client) return 'Cliente Supabase não configurado.';

  const { error } = await client.from('items_catalog').update(patch).in('item_id', itemIds);
  return error ? error.message : null;
}
