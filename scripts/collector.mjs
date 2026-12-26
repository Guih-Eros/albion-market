const args = new Set(process.argv.slice(2));
const ACTIVE_ONLY = args.has('--active-only');
const DRY_RUN = args.has('--dry-run');

const SUPABASE_URL =
  process.env.SUPABASE_URL || (DRY_RUN ? process.env.NEXT_PUBLIC_SUPABASE_URL : undefined);
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  (DRY_RUN ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY : undefined);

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

const AODP_BASE = 'https://west.albion-online-data.com/api/v2/stats/prices/';
const AODP_SUFFIX = `.json?locations=${encodeURIComponent(LOCATIONS)}&qualities=1,2,3,4,5`;
const MAX_ITEMS_PER_BATCH = 160;
const MAX_AODP_URL_LENGTH = 4000; // Abaixo do limite de 4.096 caracteres da API AODP
const BATCH_DELAY_MS = 400; // Bem abaixo de 180 req/min e 300 req/5min
const UPSERT_FLUSH_THRESHOLD = 1500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function toUtcIso(dateStr) {
  if (!dateStr || dateStr.startsWith('0001-01-01')) return null;
  return dateStr.endsWith('Z') ? dateStr : `${dateStr}Z`;
}

function buildAodpUrl(itemIds) {
  return `${AODP_BASE}${encodeURIComponent(itemIds.join(','))}${AODP_SUFFIX}`;
}

async function fetchCatalogItems() {
  const items = [];
  const pageSize = 1000;
  let from = 0;

  // Completo: 100% do catálogo (ativos, inativos e ocultos). Rápido: apenas is_active = true.
  const filters = ['select=item_id,is_active'];
  if (ACTIVE_ONLY) filters.push('is_active=eq.true');
  filters.push('order=is_active.desc,item_id.asc');
  const query = filters.join('&');

  while (true) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/items_catalog?${query}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${from}-${from + pageSize - 1}`,
      },
    });
    if (!res.ok) throw new Error(`Erro ao ler items_catalog: HTTP ${res.status}`);

    const rows = await res.json();
    for (const row of rows) {
      items.push({ item_id: row.item_id, is_active: Boolean(row.is_active) });
    }
    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return items;
}

function buildRequestBatches(items) {
  const batches = [];
  let ids = [];
  let hasActive = false;

  for (const item of items) {
    const nextIds = [...ids, item.item_id];
    const overLimit =
      nextIds.length > MAX_ITEMS_PER_BATCH || buildAodpUrl(nextIds).length > MAX_AODP_URL_LENGTH;

    if (ids.length > 0 && overLimit) {
      batches.push({ ids, hasActive });
      ids = [item.item_id];
      hasActive = item.is_active;
    } else {
      ids = nextIds;
      hasActive = hasActive || item.is_active;
    }
  }
  if (ids.length > 0) batches.push({ ids, hasActive });
  return batches;
}

async function fetchPricesBatch(itemIds) {
  const url = buildAodpUrl(itemIds);
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(url, {
      headers: { 'Accept-Encoding': 'gzip', 'User-Agent': 'AlbionMarketFlipCollector/1.1' },
    });
    if (res.status === 429 && attempt === 1) {
      console.warn('Limite temporario da API AODP (429). Aguardando 15s...');
      await sleep(15000);
      continue;
    }
    if (!res.ok) throw new Error(`Erro na API AODP: HTTP ${res.status}`);
    return await res.json();
  }
  return [];
}

async function upsertPrices(rows) {
  if (rows.length === 0) return;
  if (DRY_RUN) {
    console.log(`[DRY-RUN] Upsert simulado de ${rows.length} registros no Supabase.`);
    return;
  }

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

function extractValidRows(apiData) {
  const deduped = new Map();
  for (const entry of apiData) {
    const sellMin = Number(entry.sell_price_min || 0);
    const buyMax = Number(entry.buy_price_max || 0);
    // Regra Zero = Nulo: ignora 0 e preserva precos validos anteriores na RPC do Supabase
    if (sellMin <= 0 && buyMax <= 0) continue;

    deduped.set(`${entry.item_id}|${entry.city}|${entry.quality}`, {
      item_id: entry.item_id,
      city: entry.city,
      quality: Number(entry.quality || 1),
      sell_price_min: sellMin,
      sell_price_min_date: sellMin > 0 ? toUtcIso(entry.sell_price_min_date) : null,
      buy_price_max: buyMax,
      buy_price_max_date: buyMax > 0 ? toUtcIso(entry.buy_price_max_date) : null,
    });
  }
  return Array.from(deduped.values());
}

async function run() {
  const startedAt = Date.now();
  console.log(
    `Iniciando coletor SilverMaker — Modo: ${ACTIVE_ONLY ? 'ACTIVE-ONLY' : 'COMPLETO'}${DRY_RUN ? ' [DRY-RUN]' : ''}`
  );

  const catalogItems = await fetchCatalogItems();
  const activeTotal = catalogItems.filter((item) => item.is_active).length;
  console.log(`Itens carregados: ${catalogItems.length} (ativos prioritarios: ${activeTotal})`);
  if (catalogItems.length === 0) return;

  const batches = buildRequestBatches(catalogItems);
  const pendingBuffer = new Map();
  let updatedCount = 0;

  const flushBuffer = async (reason) => {
    if (pendingBuffer.size === 0) return;
    const rows = Array.from(pendingBuffer.values());
    pendingBuffer.clear();
    await upsertPrices(rows);
    updatedCount += rows.length;
    console.log(`Flush Supabase (${reason}): ${rows.length} registros gravados.`);
  };

  for (let idx = 0; idx < batches.length; idx++) {
    const { ids, hasActive } = batches[idx];
    const validRows = extractValidRows(await fetchPricesBatch(ids));
    for (const row of validRows) {
      pendingBuffer.set(`${row.item_id}|${row.city}|${row.quality}`, row);
    }

    const nextHasActive = idx + 1 < batches.length ? batches[idx + 1].hasActive : false;
    console.log(`Lote ${idx + 1}/${batches.length} (${ids.length} itens) -> ${validRows.length} validos`);

    if (hasActive && !nextHasActive) await flushBuffer('prioridade itens ativos');
    else if (pendingBuffer.size >= UPSERT_FLUSH_THRESHOLD) await flushBuffer('lote agrupado');

    if (idx + 1 < batches.length) await sleep(BATCH_DELAY_MS);
  }

  await flushBuffer('lote final');
  console.log(`Coleta finalizada em ${((Date.now() - startedAt) / 1000).toFixed(1)}s! Total: ${updatedCount}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
