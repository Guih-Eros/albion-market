import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { getServerMarketSnapshot } from '@/lib/serverMarketSnapshot';
import type { PublicDatabase } from '@/types/market';

interface CompactCatalogItem {
  pt: string;
  en: string;
  t: number;
  e: number;
}

interface CompactPriceEntry {
  s: number;
  b: number;
  sd: string | null;
  bd: string | null;
}

/**
 * `GET /api/collector/catalog`
 * Retorna o catálogo compacto de itens e os preços atuais em cache no servidor
 * para o Coletor CMD exibir nomes em português e comparar cada item capturado com a API.
 */
export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: 'Variáveis do Supabase não configuradas no servidor.' },
      { status: 500 }
    );
  }

  try {
    const client = createClient<PublicDatabase>(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const snapshot = await getServerMarketSnapshot(client, false);

    const items: Record<string, CompactCatalogItem> = {};
    for (const item of snapshot.activeItems) {
      items[item.item_id] = {
        pt: item.name_pt || item.name_en || item.item_id,
        en: item.name_en || item.item_id,
        t: item.tier,
        e: item.enchantment,
      };
    }

    const prices: Record<string, CompactPriceEntry> = {};
    for (const p of snapshot.prices) {
      prices[`${p.item_id}|${p.city}|${p.quality}`] = {
        s: p.sell_price_min,
        b: p.buy_price_max,
        sd: p.sell_price_min_date,
        bd: p.buy_price_max_date,
      };
    }

    return NextResponse.json(
      {
        fetchedAtIso: snapshot.fetchedAtIso,
        itemCount: snapshot.activeItems.length,
        priceCount: snapshot.prices.length,
        items,
        prices,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=60' } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar catálogo.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
