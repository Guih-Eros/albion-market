/**
 * Domínio de dados e contratos TypeScript do SilverMaker (Servidor Americas).
 * Mapeia as tabelas `items_catalog` e `market_prices` do Supabase e define
 * estruturas de cidades, lados de ordem e oportunidades de Market Flip.
 */

/**
 * As 7 cidades reais onde jogadores podem comprar E vender itens no mercado.
 * Regra crítica: Black Market nunca entra como cidade de compra.
 */
export const REAL_CITIES = [
  'Bridgewatch',
  'Caerleon',
  'Fort Sterling',
  'Lymhurst',
  'Martlock',
  'Thetford',
  'Brecilien',
] as const;

/**
 * Todas as localidades válidas como destino de venda, incluindo o Black Market.
 */
export const ALL_SELL_CITIES = [...REAL_CITIES, 'Black Market'] as const;

/** Cidade válida para origem de compra (apenas as 7 cidades reais). */
export type RealCity = (typeof REAL_CITIES)[number];

/** Cidade válida para destino de venda (7 cidades reais + Black Market). */
export type SellCity = (typeof ALL_SELL_CITIES)[number];

/**
 * Modalidade de execução no mercado:
 * - `direct`: transação imediata contra oferta já aberta no livro.
 * - `order`: criação de pedido de compra ou pedido de venda aguardando execução.
 */
export type OrderSide = 'direct' | 'order';

/**
 * Nível de frescor/alerta temporal de uma cotação:
 * - `fresh`: até 2 horas.
 * - `warning`: acima de 2 horas e até 6 horas (#F97316).
 * - `stale`: acima de 6 horas ou sem timestamp válido (#EF4444).
 */
export type QuoteAlertLevel = 'fresh' | 'warning' | 'stale';

/**
 * Registro da tabela `public.items_catalog` no Supabase.
 */
export interface CatalogItem {
  item_id: string;
  base_item_id: string;
  name_pt: string;
  name_en: string;
  category: string;
  subcategory: string | null;
  tier: number;
  enchantment: number;
  has_quality: boolean;
  is_active: boolean;
}

/**
 * Registro da tabela `public.market_prices` no Supabase.
 */
export interface MarketPrice {
  item_id: string;
  city: SellCity;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string | null;
  buy_price_max: number;
  buy_price_max_date: string | null;
  updated_at: string;
}

/**
 * Oportunidade calculada de arbitragem (Market Flip) entre uma cidade de compra
 * (`RealCity`) e um destino de venda (`SellCity`, podendo ser `Black Market`).
 * Nota v1.0: valores brutos sem desconto de taxas de mercado.
 */
export interface FlipOpportunity {
  id: string;
  item_id: string;
  base_item_id: string;
  name_pt: string;
  name_en: string;
  category: string;
  subcategory: string | null;
  tier: number;
  enchantment: number;
  quality: number;
  buy_city: RealCity;
  sell_city: SellCity;
  buy_side: OrderSide;
  sell_side: OrderSide;
  buy_price: number;
  sell_price: number;
  profit: number;
  profit_margin: number;
  buy_price_date: string | null;
  sell_price_date: string | null;
  buy_alert_level: QuoteAlertLevel;
  sell_alert_level: QuoteAlertLevel;
}

/**
 * Resumo operacional de contagem da tabela `items_catalog`.
 */
export interface CatalogCountSummary {
  totalItems: number;
  activeItems: number;
  inactiveItems: number;
  isConfigured: boolean;
  fetchedAtIso: string;
  errorMessage: string | null;
}

/**
 * Tipagem enxuta do schema `public` para uso no cliente Supabase.
 */
export interface PublicDatabase {
  public: {
    Tables: {
      items_catalog: {
        Row: CatalogItem;
      };
      market_prices: {
        Row: MarketPrice;
      };
    };
  };
}
