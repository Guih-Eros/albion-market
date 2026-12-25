/**
 * Domínio de dados e contratos TypeScript do SilverMaker (Servidor Americas).
 * Mapeia as tabelas `items_catalog` e `market_prices` do Supabase e define
 * estruturas de cidades, lados de ordem, filtros e oportunidades de Market Flip.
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
 * - `fresh`: até 2 horas (#10B981).
 * - `warning`: acima de 2 horas e até 6 horas (#F97316).
 * - `stale`: acima de 6 horas ou sem timestamp válido (#EF4444).
 */
export type QuoteAlertLevel = 'fresh' | 'warning' | 'stale';

/** Filtro de qualidade da tabela de ofertas (`q1-3` oculta Excelente e Obra-prima). */
export type QualityFilterOption = 'all' | 'q1-3' | 1 | 2 | 3 | 4 | 5;

/** Opções de paginação de ofertas da tabela principal. */
export type FlipPageSize = 25 | 50 | 100;

/** Rótulos em português para os 5 níveis de qualidade do Albion Online. */
export const QUALITY_LABELS: Record<number, string> = {
  1: 'Normal',
  2: 'Bom',
  3: 'Excepcional',
  4: 'Excelente',
  5: 'Obra-prima',
};

/** Rótulos em português para as categorias do catálogo de itens. */
export const CATEGORY_LABELS: Record<string, string> = {
  weapons: 'Armas',
  armor: 'Armaduras',
  accessories: 'Acessórios',
  mounts: 'Montarias',
  consumables: 'Consumíveis',
  journals: 'Diários',
  artefacts: 'Artefatos',
  resources: 'Recursos',
  other: 'Outros',
};

/** Filtro de status do gerenciador de catálogo (`items_catalog`). */
export type CatalogStatusFilter = 'all' | 'active' | 'inactive' | 'hidden';

/** Registro da tabela `public.items_catalog` no Supabase. */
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
  is_hidden: boolean;
}

/** Registro da tabela `public.market_prices` no Supabase. */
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

/** Estado completo dos filtros da tabela principal de Market Flip e Anti-Outlier. */
export interface FlipFilterState {
  buyCity: RealCity;
  buySide: OrderSide;
  sellCity: SellCity;
  sellSide: OrderSide;
  search: string;
  tier: number | 'all';
  enchantment: number | 'all';
  quality: QualityFilterOption;
  excludeHighQuality: boolean;
  minMargin: number;
  maxMarginPercent: number | null;
  antiOutlierEnabled: boolean;
  maxAgeHours: number | 'all';
}

/** Oportunidade calculada de arbitragem (Market Flip) na v1.0 (sem taxas). */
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
  oldest_quote_date: string | null;
  buy_alert_level: QuoteAlertLevel;
  sell_alert_level: QuoteAlertLevel;
  oldest_alert_level: QuoteAlertLevel;
}

/** Resumo operacional de contagem da tabela `items_catalog`. */
export interface CatalogCountSummary {
  totalItems: number;
  activeItems: number;
  inactiveItems: number;
  isConfigured: boolean;
  fetchedAtIso: string;
  errorMessage: string | null;
}

import type { UserProfile } from '@/types/auth';

/** Tipagem completa do schema `public` compatível com `@supabase/supabase-js` v2. */
export type PublicDatabase = {
  public: {
    Tables: {
      items_catalog: {
        Row: CatalogItem & Record<string, unknown>;
        Insert: Partial<CatalogItem> &
          Pick<CatalogItem, 'item_id' | 'base_item_id' | 'name_pt' | 'name_en'> &
          Record<string, unknown>;
        Update: Partial<CatalogItem> & Record<string, unknown>;
        Relationships: [];
      };
      market_prices: {
        Row: MarketPrice & Record<string, unknown>;
        Insert: Partial<MarketPrice> &
          Pick<MarketPrice, 'item_id' | 'city' | 'quality'> &
          Record<string, unknown>;
        Update: Partial<MarketPrice> & Record<string, unknown>;
        Relationships: [];
      };
      profiles: {
        Row: UserProfile & Record<string, unknown>;
        Insert: Partial<UserProfile> & Pick<UserProfile, 'id' | 'email'> & Record<string, unknown>;
        Update: Partial<UserProfile> & Record<string, unknown>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
