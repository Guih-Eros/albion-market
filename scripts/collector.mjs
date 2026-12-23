const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Variaveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes.');
}

const LOCATIONS = [
  'Bridgewatch',
  'Caerleon',
  'Fort Sterling',
  'Lymhurst',
  'Martlock',
  'Thetford',
  'Brecilien',
  'Black Market',
].join(',');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function toUtcIso(dateStr) {
  if (!dateStr || dateStr.startsWith('0001-01-01')) return null;
  return dateStr.endsWith('Z') ? dateStr : `${dateStr}Z`;
}

async function fetchAllItemIds() {
  const allIds = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/items_catalog?select=item_id&order=item_id.asc`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Range: `${from}-${to}`,
        },
      }
    );

    if (!res.ok) {
      throw new Error(`Erro ao ler items_catalog: HTTP ${res.status}`);
    }

    const rows = await res.json();
    for (const row of rows) {
      allIds.push(row.item_id);
    }

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return allIds;
}

async function fetchPricesBatch(itemIds) {
  const encodedIds = encodeURIComponent(itemIds.join(','));
  const encodedLocations = encodeURIComponent(LOCATIONS);
  const url = `https://west.albion-online-data.com/api/v2/stats/prices/${encodedIds}.json?locations=${encodedLocations}&qualities=1,2,3,4,5`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(url, {
      headers: {
        'Accept-Encoding': 'gzip',
        'User-Agent': 'AlbionMarketFlipCollector/1.0',
      },
    });

    if (res.status === 429 && attempt === 1) {
      console.warn('Limite temporario da API (429). Aguardando 15s...');
      await sleep(15000);
      continue;
    }

    if (!res.ok) {
      throw new Error(`Erro na API AODP: HTTP ${res.status}`);
    }

    return await res.json();
  }

  return [];
}

async function upsertPrices(rows) {
  if (rows.length === 0) return;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/upsert_market_prices`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_rows: rows }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao gravar precos no Supabase: ${res.status} - ${errText}`);
  }
}

async function run() {
  const itemIds = await fetchAllItemIds();
  console.log(`Itens carregados do catalogo: ${itemIds.length}`);

  if (itemIds.length === 0) {
    console.log('Catalogo vazio. Execute o seed_catalog primeiro.');
    return;
  }

  const batchSize = 150;
  let updatedCount = 0;

  for (let i = 0; i < itemIds.length; i += batchSize) {
    const batch = itemIds.slice(i, i + batchSize);
    const apiData = await fetchPricesBatch(batch);

    const deduped = new Map();
    for (const entry of apiData) {
      const sellMin = Number(entry.sell_price_min || 0);
      const buyMax = Number(entry.buy_price_max || 0);
      if (sellMin <= 0 && buyMax <= 0) continue;

      const key = `${entry.item_id}|${entry.city}|${entry.quality}`;
      deduped.set(key, {
        item_id: entry.item_id,
        city: entry.city,
        quality: Number(entry.quality || 1),
        sell_price_min: sellMin,
        sell_price_min_date: sellMin > 0 ? toUtcIso(entry.sell_price_min_date) : null,
        buy_price_max: buyMax,
        buy_price_max_date: buyMax > 0 ? toUtcIso(entry.buy_price_max_date) : null,
      });
    }

    const validRows = Array.from(deduped.values());
    await upsertPrices(validRows);
    updatedCount += validRows.length;

    console.log(
      `Lote ${Math.floor(i / batchSize) + 1}/${Math.ceil(itemIds.length / batchSize)} concluido (${validRows.length} registros validos)`
    );
    await sleep(1100);
  }

  console.log(`Coleta finalizada! Total de registros enviados: ${updatedCount}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
