/**
 * Domínio de dados e contratos TypeScript do SilverMaker (Servidor Americas).
 * Mapeia `items_catalog`, `market_prices`, `profiles`, `app_settings` e RPCs do Supabase.
 */

import type { AppSettingsRow, UserProfile } from '@/types/auth';

/** As 7 cidades reais onde jogadores podem comprar E vender itens (nunca Black Market na compra). */
export const REAL_CITIES = [
  'Bridgewatch',
  'Caerleon',
  'Fort Sterling',
  'Lymhurst',
  'Martlock',
  'Thetford',
  'Brecilien',
] as const;

/** Todas as localidades válidas como destino de venda, incluindo o Black Market. */
export const ALL_SELL_CITIES = [...REAL_CITIES, 'Black Market'] as const;

export const BEST_CITY_ORIGIN = 'BEST_CITY' as const;

/** Canal privado de Broadcast do Supabase Realtime para atualizações do App Desktop. */
export const REALTIME_MARKET_CHANNEL = 'silvermaker:market-live' as const;
export const REALTIME_PRICES_EVENT = 'prices_updated' as const;

export type RealCity = (typeof REAL_CITIES)[number];
export type BuyCityOption = RealCity | typeof BEST_CITY_ORIGIN;
export type SellCity = (typeof ALL_SELL_CITIES)[number];

/** Formata o rótulo amigável da cidade de origem selecionada (incluindo 'Melhor Cidade'). */
export function formatBuyCityLabel(buyCity: BuyCityOption): string {
  return buyCity === BEST_CITY_ORIGIN ? 'Melhor Cidade' : buyCity;
}

export type OrderSide = 'direct' | 'order';
export type QuoteAlertLevel = 'fresh' | 'warning' | 'stale';
export type QualityFilterOption = 'all' | 'q1-3' | 1 | 2 | 3 | 4 | 5;
export type FlipPageSize = 25 | 50 | 100;
export type CatalogStatusFilter = 'all' | 'active' | 'inactive' | 'hidden';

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

/** Estado completo dos filtros da tabela principal de Market Flip e Filtrar Anomalias. */
export interface FlipFilterState {
  buyCity: BuyCityOption;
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

/** Tipagem completa do schema `public` compatível com `@supabase/supabase-js` v2. */
export type PublicDatabase = {
  public: {
    Tables: {
      items_catalog: {
        Row: CatalogItem & Record<string, unknown>;
        Insert: Partial<CatalogItem> & Pick<CatalogItem, 'item_id' | 'base_item_id' | 'name_pt' | 'name_en'> & Record<string, unknown>;
        Update: Partial<CatalogItem> & Record<string, unknown>;
        Relationships: [];
      };
      market_prices: {
        Row: MarketPrice & Record<string, unknown>;
        Insert: Partial<MarketPrice> & Pick<MarketPrice, 'item_id' | 'city' | 'quality'> & Record<string, unknown>;
        Update: Partial<MarketPrice> & Record<string, unknown>;
        Relationships: [];
      };
      profiles: {
        Row: UserProfile & Record<string, unknown>;
        Insert: Partial<UserProfile> & Pick<UserProfile, 'id' | 'email'> & Record<string, unknown>;
        Update: Partial<UserProfile> & Record<string, unknown>;
        Relationships: [];
      };
      app_settings: {
        Row: AppSettingsRow & Record<string, unknown>;
        Insert: Partial<AppSettingsRow> & Pick<AppSettingsRow, 'id'> & Record<string, unknown>;
        Update: Partial<AppSettingsRow> & Record<string, unknown>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      resolve_login_email: { Args: { login_input: string }; Returns: string | null };
      check_is_owner: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
