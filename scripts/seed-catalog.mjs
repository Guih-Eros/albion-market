const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ITEMS_JSON_URL =
  'https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/formatted/items.json';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Variaveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes.');
}

function classifyItem(baseId) {
  if (/_(MAIN|2H|OFF)_/.test(baseId)) {
    return { category: 'weapons', has_quality: true };
  }
  if (/_(HEAD|ARMOR|SHOES)_/.test(baseId)) {
    return { category: 'armor', has_quality: true };
  }
  if (baseId.endsWith('_BAG') || baseId.includes('_CAPE')) {
    return { category: 'accessories', has_quality: true };
  }
  if (baseId.includes('_MOUNT_')) {
    return { category: 'mounts', has_quality: false };
  }
  if (/_(POTION|MEAL)_/.test(baseId)) {
    return { category: 'consumables', has_quality: false };
  }
  if (baseId.includes('_JOURNAL_')) {
    return { category: 'journals', has_quality: false };
  }
  if (baseId.includes('_ARTEFACT_')) {
    return { category: 'artefacts', has_quality: false };
  }
  if (/(WOOD|ORE|HIDE|FIBER|ROCK|PLANKS|METALBAR|LEATHER|CLOTH|STONEBLOCK)$/.test(baseId)) {
    return { category: 'resources', has_quality: false };
  }
  return { category: 'other', has_quality: false };
}

async function run() {
  console.log('Baixando catalogo oficial de itens do Albion...');
  const response = await fetch(ITEMS_JSON_URL);
  if (!response.ok) {
    throw new Error(`Falha ao baixar items.json: HTTP ${response.status}`);
  }

  const rawItems = await response.json();
  const catalogMap = new Map();

  for (const item of rawItems) {
    const uniqueName = item.UniqueName;
    if (!uniqueName || !item.LocalizedNames) continue;

    const tierMatch = uniqueName.match(/^T([1-8])_/);
    if (!tierMatch) continue;
    if (uniqueName.includes('_SKIN_') || uniqueName.includes('QUESTITEM')) continue;

    const namePt = item.LocalizedNames['PT-BR'] || item.LocalizedNames['EN-US'];
    const nameEn = item.LocalizedNames['EN-US'] || namePt;
    if (!namePt || !nameEn) continue;

    const enchantMatch = uniqueName.match(/@([1-4])$/);
    const enchantment = enchantMatch ? Number(enchantMatch[1]) : 0;
    const baseItemId = uniqueName.replace(/@[1-4]$/, '');
    const { category, has_quality } = classifyItem(baseItemId);

    catalogMap.set(uniqueName, {
      item_id: uniqueName,
      base_item_id: baseItemId,
      name_pt: namePt,
      name_en: nameEn,
      category,
      tier: Number(tierMatch[1]),
      enchantment,
      has_quality,
      is_active: false,
    });
  }

  const items = Array.from(catalogMap.values());
  console.log(`Total de itens validos encontrados: ${items.length}`);

  const chunkSize = 500;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/items_catalog?on_conflict=item_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates',
      },
      body: JSON.stringify(chunk),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao salvar lote ${i}: ${res.status} - ${errText}`);
    }
    console.log(`Salvos ${Math.min(i + chunkSize, items.length)} / ${items.length}`);
  }

  console.log('Catalogo populado com sucesso!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
