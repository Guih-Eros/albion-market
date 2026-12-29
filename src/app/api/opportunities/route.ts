import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { calculateFlips, DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import { enforcePlanAccess, normalizeSupabaseProfile, resolveEffectiveFilters } from '@/lib/planAccess';
import { getServerMarketSnapshot, memoizeInSnapshot } from '@/lib/serverMarketSnapshot';
import { hasFullAccess } from '@/types/auth';
import {
  ALL_SELL_CITIES, BEST_CITY_ORIGIN, REAL_CITIES, type BuyCityOption, type FlipFilterState,
  type OrderSide, type PublicDatabase, type RealCity, type SellCity,
} from '@/types/market';

function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function sanitizeIncomingFilters(payload: Record<string, unknown>): FlipFilterState {
  const nested = (payload.filters && typeof payload.filters === 'object' ? payload.filters : {}) as Partial<FlipFilterState>;
  const rawOrigin = String(payload.originCity ?? nested.buyCity ?? DEFAULT_FLIP_FILTERS.buyCity);
  const rawDest = String(payload.destCity ?? nested.sellCity ?? DEFAULT_FLIP_FILTERS.sellCity);
  const rawOriginSide = String(payload.originOrderType ?? nested.buySide ?? DEFAULT_FLIP_FILTERS.buySide);
  const rawDestSide = String(payload.destOrderType ?? nested.sellSide ?? DEFAULT_FLIP_FILTERS.sellSide);

  const buyCity: BuyCityOption =
    rawOrigin === BEST_CITY_ORIGIN
      ? BEST_CITY_ORIGIN
      : (REAL_CITIES as readonly string[]).includes(rawOrigin)
        ? (rawOrigin as RealCity)
        : DEFAULT_FLIP_FILTERS.buyCity;
  const sellCity: SellCity = (ALL_SELL_CITIES as readonly string[]).includes(rawDest) ? (rawDest as SellCity) : DEFAULT_FLIP_FILTERS.sellCity;
  const buySide: OrderSide = rawOriginSide === 'order' ? 'order' : 'direct';
  const sellSide: OrderSide = rawDestSide === 'direct' ? 'direct' : 'order';

  return {
    buyCity, buySide, sellCity, sellSide,
    search: typeof nested.search === 'string' ? nested.search.slice(0, 80) : '',
    tier: typeof nested.tier === 'number' && nested.tier >= 1 && nested.tier <= 8 ? nested.tier : 'all',
    enchantment: typeof nested.enchantment === 'number' && nested.enchantment >= 0 && nested.enchantment <= 4 ? nested.enchantment : 'all',
    quality: nested.quality ?? DEFAULT_FLIP_FILTERS.quality,
    excludeHighQuality: typeof nested.excludeHighQuality === 'boolean' ? nested.excludeHighQuality : DEFAULT_FLIP_FILTERS.excludeHighQuality,
    minMargin: typeof nested.minMargin === 'number' && Number.isFinite(nested.minMargin) ? Math.max(0, nested.minMargin) : 0,
    maxMarginPercent: nested.maxMarginPercent === null || typeof nested.maxMarginPercent === 'number' ? nested.maxMarginPercent : DEFAULT_FLIP_FILTERS.maxMarginPercent,
    antiOutlierEnabled: typeof nested.antiOutlierEnabled === 'boolean' ? nested.antiOutlierEnabled : DEFAULT_FLIP_FILTERS.antiOutlierEnabled,
    maxAgeHours: typeof nested.maxAgeHours === 'number' && nested.maxAgeHours > 0 ? nested.maxAgeHours : 'all',
  };
}

async function resolveServerFullAccess(req: NextRequest, supabaseUrl: string, supabaseAnonKey: string): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;

  const userClient = createClient<PublicDatabase>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: authData, error: authErr } = await userClient.auth.getUser(token);
  if (authErr || !authData.user) return false;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const profileReader: SupabaseClient<PublicDatabase> = serviceKey
    ? createClient<PublicDatabase>(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : userClient;

  const [profRes, ownerRpcRes] = await Promise.allSettled([
    profileReader.from('profiles').select('*').eq('id', authData.user.id).maybeSingle(),
    userClient.rpc('check_is_owner'),
  ]);

  const row = profRes.status === 'fulfilled' && !profRes.value.error && profRes.value.data
    ? (profRes.value.data as Record<string, unknown>)
    : null;
  const rpcOwner = ownerRpcRes.status === 'fulfilled' && !ownerRpcRes.value.error && ownerRpcRes.value.data === true;

  return hasFullAccess(normalizeSupabaseProfile(row, authData.user, rpcOwner));
}

let cachedAnonServerClient: SupabaseClient<PublicDatabase> | null = null;
function getAnonServerClient(url: string, anonKey: string): SupabaseClient<PublicDatabase> {
  if (!cachedAnonServerClient) {
    cachedAnonServerClient = createClient<PublicDatabase>(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedAnonServerClient;
}

/** `POST /api/opportunities` — calcula flips no servidor e aplica `enforcePlanAccess` antes da rede. */
export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json({
      opportunities: [], totalRouteCount: 0, totalHiddenCount: 0, activeItemCount: 0,
      totalCatalogCount: 0, hasFullAccess: false, fetchedAtIso: new Date().toISOString(),
      errorMessage: 'Variáveis do Supabase não configuradas no servidor.',
    });
  }

  let body: Record<string, unknown> = {};
  try { body = (await req.json()) as Record<string, unknown>; } catch { /* filtros padrão */ }

  try {
    const serverClient = getAnonServerClient(supabaseUrl, supabaseAnonKey);
    const [serverHasFullAccess, snapshot] = await Promise.all([
      resolveServerFullAccess(req, supabaseUrl, supabaseAnonKey),
      getServerMarketSnapshot(serverClient, Boolean(body.forceRefresh)),
    ]);

    const effectiveFilters = resolveEffectiveFilters(sanitizeIncomingFilters(body), serverHasFullAccess);
    const calcFilters = serverHasFullAccess ? effectiveFilters : { ...effectiveFilters, minMargin: 0 };
    const cacheKey = `${serverHasFullAccess ? 'full' : 'free'}:${JSON.stringify(calcFilters)}`;
    const enforced = memoizeInSnapshot(snapshot, cacheKey, () =>
      enforcePlanAccess(
        calculateFlips(snapshot.activeItems, snapshot.prices, calcFilters, Date.now(), snapshot.outlierIndex),
        serverHasFullAccess
      )
    );

    return NextResponse.json(
      {
        opportunities: enforced.opportunities,
        totalRouteCount: enforced.totalRouteCount,
        totalHiddenCount: enforced.totalHiddenCount,
        activeItemCount: snapshot.activeItems.length,
        totalCatalogCount: snapshot.totalCatalogCount,
        hasFullAccess: enforced.hasFullAccess,
        fetchedAtIso: snapshot.fetchedAtIso,
        errorMessage: null,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        opportunities: [], totalRouteCount: 0, totalHiddenCount: 0, activeItemCount: 0,
        totalCatalogCount: 0, hasFullAccess: false, fetchedAtIso: new Date().toISOString(),
        errorMessage: err instanceof Error ? err.message : 'Erro ao calcular oportunidades no servidor.',
      },
      { status: 500 }
    );
  }
}
