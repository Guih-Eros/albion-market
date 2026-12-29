import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { invalidateServerMarketSnapshot } from '@/lib/serverMarketSnapshot';
import {
  ALL_SELL_CITIES,
  REALTIME_MARKET_CHANNEL,
  REALTIME_PRICES_EVENT,
  type SellCity,
} from '@/types/market';

const VALID_CITIES = new Set<string>(ALL_SELL_CITIES);
const MAX_BATCH_SIZE = 500;
const MAX_RECENT_ITEMS = 60;
const ITEM_ID_REGEX = /^[A-Z0-9_@]{3,80}$/;

type IngestSource = 'desktop_app' | 'screen_ocr';

interface RecentAppIngestItem {
  item_id: string;
  city: SellCity;
  quality: number;
  sell_price_min: number;
  buy_price_max: number;
  fetchedAtIso: string;
  source: IngestSource;
}

const recentAppIngests: RecentAppIngestItem[] = [];

function recordRecentAppItems(rows: SanitizedPriceRow[], source: IngestSource, fetchedAtIso: string) {
  if (source !== 'desktop_app') return;
  for (const r of rows) {
    const idx = recentAppIngests.findIndex(
      (x) => x.item_id === r.item_id && x.city === r.city && x.quality === r.quality
    );
    if (idx !== -1) recentAppIngests.splice(idx, 1);
    recentAppIngests.unshift({
      item_id: r.item_id,
      city: r.city,
      quality: r.quality,
      sell_price_min: r.sell_price_min,
      buy_price_max: r.buy_price_max,
      fetchedAtIso,
      source,
    });
  }
  if (recentAppIngests.length > MAX_RECENT_ITEMS) {
    recentAppIngests.length = MAX_RECENT_ITEMS;
  }
}

interface RawIngestItem {
  item_id?: unknown;
  city?: unknown;
  quality?: unknown;
  sell_price_min?: unknown;
  sell_price_min_date?: unknown;
  buy_price_max?: unknown;
  buy_price_max_date?: unknown;
}

interface SanitizedPriceRow {
  item_id: string;
  city: SellCity;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string | null;
  buy_price_max: number;
  buy_price_max_date: string | null;
}

function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function toSafeUtcIso(raw: unknown, fallbackIso: string): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.startsWith('0001-01-01')) return fallbackIso;
  const normalized = raw.endsWith('Z') ? raw : `${raw}Z`;
  return Number.isNaN(Date.parse(normalized)) ? fallbackIso : normalized;
}

function sanitizePriceRows(rawItems: unknown[], nowIso: string): SanitizedPriceRow[] {
  const deduped = new Map<string, SanitizedPriceRow>();

  for (const entry of rawItems.slice(0, MAX_BATCH_SIZE)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as RawIngestItem;
    const itemId = typeof item.item_id === 'string' ? item.item_id.trim().toUpperCase() : '';
    const city = typeof item.city === 'string' ? item.city.trim() : '';
    const quality = Number(item.quality);
    const sellMin = Math.max(0, Math.floor(Number(item.sell_price_min) || 0));
    const buyMax = Math.max(0, Math.floor(Number(item.buy_price_max) || 0));

    if (!ITEM_ID_REGEX.test(itemId)) continue;
    if (!VALID_CITIES.has(city)) continue;
    if (!Number.isInteger(quality) || quality < 1 || quality > 5) continue;
    // Regra Zero = Nulo: ignora entradas sem nenhum preço positivo
    if (sellMin <= 0 && buyMax <= 0) continue;

    deduped.set(`${itemId}|${city}|${quality}`, {
      item_id: itemId,
      city: city as SellCity,
      quality,
      sell_price_min: sellMin,
      sell_price_min_date: sellMin > 0 ? toSafeUtcIso(item.sell_price_min_date, nowIso) : null,
      buy_price_max: buyMax,
      buy_price_max_date: buyMax > 0 ? toSafeUtcIso(item.buy_price_max_date, nowIso) : null,
    });
  }

  return Array.from(deduped.values());
}

async function broadcastMarketUpdate(
  supabaseUrl: string,
  serviceKey: string,
  rows: SanitizedPriceRow[],
  source: IngestSource,
  cities: string[],
  fetchedAtIso: string
): Promise<void> {
  try {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            topic: REALTIME_MARKET_CHANNEL,
            event: REALTIME_PRICES_EVENT,
            payload: {
              updatedCount: rows.length,
              cities,
              fetchedAtIso,
              source,
              items: rows.slice(0, 40).map((r) => ({
                item_id: r.item_id,
                city: r.city,
                quality: r.quality,
                sell_price_min: r.sell_price_min,
                buy_price_max: r.buy_price_max,
                fetchedAtIso,
                source,
              })),
            },
          },
        ],
      }),
    });
  } catch {
    /* Broadcast é best-effort; não falha a gravação dos preços */
  }
}

/** `GET /api/ingest/prices` — retorna os últimos itens rastreados pelo App Desktop para o painel Rastreio. */
export async function GET(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json({ items: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json({ error: 'Token de autenticação ausente.' }, { status: 401 });
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authErr } = await authClient.auth.getUser(token);
  if (authErr || !authData.user) {
    return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }

  return NextResponse.json(
    { items: recentAppIngests },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

const COLLECTOR_HEADER = 'x-silvermaker-collector';
const COLLECTOR_CLIENT_ID = 'silvermaker-collector-cmd';
const COLLECTOR_RATE_WINDOW_MS = 60_000;
const COLLECTOR_MAX_REQ_PER_MIN = 60;
const collectorRateMap = new Map<string, { count: number; resetAt: number }>();

function checkCollectorRateLimit(req: NextRequest): boolean {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    'unknown';
  const now = Date.now();
  const entry = collectorRateMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    collectorRateMap.set(ip, { count: 1, resetAt: now + COLLECTOR_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= COLLECTOR_MAX_REQ_PER_MIN) return false;
  entry.count += 1;
  return true;
}

/**
 * `POST /api/ingest/prices`
 * Porta de entrada exclusiva do Coletor SilverMaker (escopo estrito: apenas dados de mercado Americas).
 * Aceita envio direto do Coletor CMD (sem login) ou sessões autenticadas via JWT, grava via RPC
 * `upsert_market_prices`, invalida o cache SWR e dispara Broadcast Realtime.
 */
export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey || !serviceKey) {
    return NextResponse.json(
      { error: 'Variáveis do Supabase (URL, Anon ou Service Role) não configuradas no servidor.' },
      { status: 500 }
    );
  }

  const isCollectorClient = req.headers.get(COLLECTOR_HEADER)?.trim() === COLLECTOR_CLIENT_ID;
  if (isCollectorClient) {
    if (!checkCollectorRateLimit(req)) {
      return NextResponse.json(
        { error: 'Limite de envios por minuto excedido. Aguarde alguns segundos.' },
        { status: 429 }
      );
    }
  } else {
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: 'Token de autenticação ausente.' }, { status: 401 });
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authErr } = await authClient.auth.getUser(token);
    if (authErr || !authData.user) {
      return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
    }
  }

  let body: { server?: unknown; items?: unknown; source?: unknown };
  try {
    body = (await req.json()) as { server?: unknown; items?: unknown; source?: unknown };
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const server = typeof body.server === 'string' ? body.server.trim().toLowerCase() : '';
  if (server !== 'americas') {
    return NextResponse.json({ error: 'Apenas o servidor "americas" é aceito.' }, { status: 400 });
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'Informe um array "items" não vazio.' }, { status: 400 });
  }

  const source: IngestSource = body.source === 'screen_ocr' ? 'screen_ocr' : 'desktop_app';
  const nowIso = new Date().toISOString();
  const rows = sanitizePriceRows(body.items, nowIso);
  if (rows.length === 0) {
    return NextResponse.json({ updatedCount: 0, fetchedAtIso: nowIso, message: 'Nenhum preço válido no lote.' });
  }

  const upsertRes = await fetch(`${supabaseUrl}/rest/v1/rpc/upsert_market_prices`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_rows: rows }),
  });

  if (!upsertRes.ok) {
    const errText = await upsertRes.text();
    return NextResponse.json(
      { error: `Falha ao gravar preços no Supabase: ${upsertRes.status} - ${errText}` },
      { status: 502 }
    );
  }

  invalidateServerMarketSnapshot();
  recordRecentAppItems(rows, source, nowIso);
  const cities = Array.from(new Set(rows.map((r) => r.city)));
  await broadcastMarketUpdate(supabaseUrl, serviceKey, rows, source, cities, nowIso);

  return NextResponse.json(
    { updatedCount: rows.length, cities, source, fetchedAtIso: nowIso },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
