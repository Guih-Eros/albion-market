const http = require('node:http');

const BRIDGE_HOST = '127.0.0.1';
const BRIDGE_PORT = 47821;
const FLUSH_INTERVAL_MS = 2000;

/** Mapeamento oficial de LocationId do Albion Online para as 8 cidades de mercado (Americas). */
const LOCATION_ID_TO_CITY = {
  3005: 'Caerleon',
  3003: 'Black Market',
  2004: 'Bridgewatch',
  4002: 'Fort Sterling',
  1002: 'Lymhurst',
  3008: 'Martlock',
  7: 'Thetford',
  5003: 'Brecilien',
};

const VALID_CITIES = new Set(Object.values(LOCATION_ID_TO_CITY));

function resolveCity(rawCity, rawLocationId) {
  if (typeof rawCity === 'string' && VALID_CITIES.has(rawCity.trim())) return rawCity.trim();
  const numericId = Number(rawLocationId);
  if (Number.isInteger(numericId) && LOCATION_ID_TO_CITY[numericId]) {
    return LOCATION_ID_TO_CITY[numericId];
  }
  return null;
}

/**
 * Normaliza exclusivamente dados de mercado (ordens de compra/venda).
 * Ignora qualquer dado pessoal, inventário, chat ou evento fora das 8 cidades de mercado.
 */
function extractMarketItems(payload) {
  const nowIso = new Date().toISOString();
  const byKey = new Map();

  // Formato 1: payload direto SilverMaker ({ server: 'americas', items: [...] })
  if (Array.isArray(payload?.items)) {
    for (const entry of payload.items) {
      const city = resolveCity(entry.city, entry.locationId);
      const itemId = typeof entry.item_id === 'string' ? entry.item_id.trim().toUpperCase() : '';
      const quality = Number(entry.quality || 1);
      const sellMin = Math.max(0, Math.floor(Number(entry.sell_price_min) || 0));
      const buyMax = Math.max(0, Math.floor(Number(entry.buy_price_max) || 0));
      if (!city || !itemId || quality < 1 || quality > 5 || (sellMin <= 0 && buyMax <= 0)) continue;
      byKey.set(`${itemId}|${city}|${quality}`, {
        item_id: itemId,
        city,
        quality,
        sell_price_min: sellMin,
        sell_price_min_date: sellMin > 0 ? nowIso : null,
        buy_price_max: buyMax,
        buy_price_max_date: buyMax > 0 ? nowIso : null,
      });
    }
    return Array.from(byKey.values());
  }

  // Formato 2: ordens brutas de mercado vindas de cliente passivo local (Orders[])
  const orders = Array.isArray(payload?.Orders) ? payload.Orders : Array.isArray(payload) ? payload : [];
  for (const order of orders) {
    const city = resolveCity(order.City ?? order.city, order.LocationId ?? order.locationId);
    const itemId = typeof (order.ItemTypeId ?? order.item_id) === 'string'
      ? String(order.ItemTypeId ?? order.item_id).trim().toUpperCase()
      : '';
    const quality = Number(order.QualityLevel ?? order.quality ?? 1);
    const rawUnitPrice = Number(order.UnitPriceSilver ?? 0);
    // No protocolo do Albion, UnitPriceSilver vem multiplicado por 10.000
    const silver = rawUnitPrice > 10000 ? Math.floor(rawUnitPrice / 10000) : Math.floor(rawUnitPrice);
    const auctionType = String(order.AuctionType ?? '').toLowerCase();

    if (!city || !itemId || quality < 1 || quality > 5 || silver <= 0) continue;

    const key = `${itemId}|${city}|${quality}`;
    const prev = byKey.get(key) ?? {
      item_id: itemId,
      city,
      quality,
      sell_price_min: 0,
      sell_price_min_date: null,
      buy_price_max: 0,
      buy_price_max_date: null,
    };

    if (auctionType === 'offer') {
      if (prev.sell_price_min === 0 || silver < prev.sell_price_min) {
        prev.sell_price_min = silver;
        prev.sell_price_min_date = nowIso;
      }
    } else if (auctionType === 'request') {
      if (silver > prev.buy_price_max) {
        prev.buy_price_max = silver;
        prev.buy_price_max_date = nowIso;
      }
    }
    byKey.set(key, prev);
  }

  return Array.from(byKey.values()).filter((r) => r.sell_price_min > 0 || r.buy_price_max > 0);
}

/**
 * Bridge local (`127.0.0.1:47821`) que recebe exclusivamente pacotes de mercado,
 * agrupa em buffer de 2s e envia autenticado para `POST /api/ingest/prices`.
 */
function createMarketBridge({ getApiBaseUrl, getAccessToken, onStatusChange }) {
  let server = null;
  let flushTimer = null;
  const buffer = new Map();
  const status = {
    running: false,
    port: BRIDGE_PORT,
    totalSent: 0,
    lastSentAt: null,
    lastError: null,
  };

  const emitStatus = () => onStatusChange?.({ ...status });

  const flush = async () => {
    if (buffer.size === 0) return;
    const rows = Array.from(buffer.values());
    buffer.clear();

    try {
      const token = await getAccessToken();
      if (!token) {
        status.lastError = 'Faça login no SilverMaker para enviar preços.';
        emitStatus();
        return;
      }
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/api/ingest/prices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ server: 'americas', source: 'desktop_app', items: rows }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        status.lastError = json.error || `HTTP ${res.status}`;
      } else {
        status.totalSent += Number(json.updatedCount || rows.length);
        status.lastSentAt = new Date().toISOString();
        status.lastError = null;
      }
    } catch (err) {
      status.lastError = err instanceof Error ? err.message : 'Falha de rede no envio.';
    }
    emitStatus();
  };

  const start = () => {
    if (server) return;
    server = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...status }));
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(200);
        res.end('ok');
        return;
      }
      // Escopo estrito: ignora qualquer rota que não seja de ordens de mercado
      if (req.url && !/market|ingest|prices|orders/i.test(req.url) && req.url !== '/') {
        res.writeHead(204);
        res.end();
        return;
      }

      let rawBody = '';
      req.on('data', (chunk) => {
        rawBody += chunk;
        if (rawBody.length > 2_000_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(rawBody);
          const items = extractMarketItems(parsed);
          for (const item of items) {
            buffer.set(`${item.item_id}|${item.city}|${item.quality}`, item);
          }
          res.writeHead(202, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ queued: items.length }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'JSON inválido' }));
        }
      });
    });

    server.listen(BRIDGE_PORT, BRIDGE_HOST, () => {
      status.running = true;
      status.lastError = null;
      emitStatus();
    });
    server.on('error', (err) => {
      status.running = false;
      status.lastError = err.message;
      emitStatus();
    });
    flushTimer = setInterval(() => { void flush(); }, FLUSH_INTERVAL_MS);
  };

  const stop = () => {
    if (flushTimer) { clearInterval(flushTimer); flushTimer = null; }
    if (server) { server.close(); server = null; }
    status.running = false;
    emitStatus();
  };

  return { start, stop, getStatus: () => ({ ...status }) };
}

module.exports = { createMarketBridge, BRIDGE_PORT };
