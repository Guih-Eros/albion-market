/**
 * Hierarquia de cargos (`admin`, `moderator`, `premium`, `free`), perfil de usuário,
 * configurações de Modo Manutenção e regras de acesso do SilverMaker.
 */

import type { FlipOpportunity } from '@/types/market';

/** Hierarquia oficial de cargos do SilverMaker (`dono` / `admin` > `moderator` > `premium` > `free`). */
export type UserRole = 'free' | 'premium' | 'moderator' | 'admin' | 'dono';

/** Abas disponíveis no modal de autenticação (`AuthModal`). */
export type AuthModalTab = 'login' | 'signup';

/** Registro da tabela `public.profiles` vinculada ao `auth.users` no Supabase. */
export interface UserProfile {
  id: string;
  username: string | null;
  email: string;
  full_name: string | null;
  role: UserRole;
  plan_expires_at: string | null;
  payment_provider?: string | null;
  subscription_id?: string | null;
}

/** Registro único (`id = 1`) da tabela `public.app_settings` no Supabase. */
export interface AppSettingsRow {
  id: number;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  updated_at?: string | null;
}

/** Limites operacionais e permissões de recursos conforme o nível de acesso. */
export interface AccessLimits {
  maxTableOffers: number | null;
  maxOverlayOffers: number;
  minAllowedMarginPercent: number | null;
  maxAllowedMarginPercent: number | null;
  canUseOverlayConfig: boolean;
  canManageActiveItems: boolean;
  canUseAdvancedFilters: boolean;
}

/** Item comparativo entre Conta Gratuita (`free`) e Assinatura `premium`. */
export interface PlanComparisonFeature {
  id: string;
  feature: string;
  freeDescription: string;
  proDescription: string;
}

export const DEFAULT_MAINTENANCE_MESSAGE =
  'Estamos atualizando os coletores e otimizando as rotas do Servidor Americas. Voltamos em instantes.';

/** Constantes da regra estrita para visitantes sem conta e contas `free`. */
export const FREE_ACCESS_LIMITS: AccessLimits = {
  maxTableOffers: 5,
  maxOverlayOffers: 5,
  minAllowedMarginPercent: 30,
  maxAllowedMarginPercent: 50,
  canUseOverlayConfig: false,
  canManageActiveItems: false,
  canUseAdvancedFilters: false,
};

/** Constantes de acesso completo para `premium`, `moderator`, `admin` e `dono`. */
export const PREMIUM_ACCESS_LIMITS: AccessLimits = {
  maxTableOffers: null,
  maxOverlayOffers: 40,
  minAllowedMarginPercent: null,
  maxAllowedMarginPercent: null,
  canUseOverlayConfig: true,
  canManageActiveItems: true,
  canUseAdvancedFilters: true,
};

/** Configuração visual dos badges de cargo exibidos no cabeçalho e painel staff. */
export const ROLE_BADGES: Record<UserRole, { label: string; className: string }> = {
  dono: {
    label: 'ADMIN MESTRE',
    className: 'border border-[#EF4444]/60 bg-[#EF4444]/15 text-[#F59E0B]',
  },
  admin: {
    label: 'ADMIN MESTRE',
    className: 'border border-[#EF4444]/60 bg-[#EF4444]/15 text-[#F59E0B]',
  },
  moderator: {
    label: 'MODERADOR',
    className: 'border border-purple-500/50 bg-purple-500/15 text-purple-300',
  },
  premium: {
    label: 'PREMIUM',
    className: 'border border-[#F59E0B]/50 bg-[#F59E0B]/20 text-[#F59E0B]',
  },
  free: {
    label: 'GRATUITO',
    className: 'border border-[#1F2937] bg-[#111827] text-[#94A3B8]',
  },
};

/** Tabela comparativa exibida no modal de assinatura Premium. */
export const PLAN_COMPARISON_FEATURES: readonly PlanComparisonFeature[] = [
  {
    id: 'margins',
    feature: 'Faixa de margem visível',
    freeDescription: 'Restrita entre +30% e +50%',
    proDescription: 'Todas as margens (incluindo > 50% e < 30%)',
  },
  {
    id: 'offers',
    feature: 'Ofertas por rota',
    freeDescription: 'Máximo de 5 itens por rota',
    proDescription: 'Ilimitadas com paginação completa',
  },
  {
    id: 'overlay',
    feature: 'Modo Overlay Flutuante',
    freeDescription: 'Limitado (5 itens 30%–50%, sem Config)',
    proDescription: 'Completo (top 40 itens + filtros ao vivo)',
  },
  {
    id: 'catalog',
    feature: 'Catálogo & Filtros Avançados',
    freeDescription: 'Bloqueados no modo Gratuito',
    proDescription: 'Gerenciar Itens Ativos + Anti-Outlier, Qualidade e Encant.',
  },
] as const;

/** Verifica se o cargo corresponde à conta mestra (`admin` ou `dono`), acima de todos os cargos. */
export function isMasterAdmin(role?: UserRole | null): boolean {
  return role === 'admin' || role === 'dono';
}

/** Verifica se o cargo pertence à equipe (`moderator`, `admin` ou `dono`) com acesso na manutenção. */
export function isStaff(role?: UserRole | null): boolean {
  return role === 'moderator' || role === 'admin' || role === 'dono';
}

/**
 * Verifica se o perfil possui acesso Premium ativo (`dono`, `admin`, `moderator` ou `premium` não expirado).
 * Evita avaliar `Date.now()` quando `profile` é nulo para preservar prerender no Next.js.
 */
export function hasPremiumAccess(profile: UserProfile | null, nowMs?: number): boolean {
  if (!profile) return false;
  if (profile.role === 'dono' || profile.role === 'admin' || profile.role === 'moderator') return true;
  if (profile.role !== 'premium') return false;
  if (!profile.plan_expires_at) return true;

  const expiresAtMs = Date.parse(profile.plan_expires_at);
  if (Number.isNaN(expiresAtMs)) return false;
  return expiresAtMs > (nowMs ?? Date.now());
}

/** Retorna os limites operacionais correspondentes ao status Premium/Staff. */
export function getAccessLimits(isPremium: boolean): AccessLimits {
  return isPremium ? PREMIUM_ACCESS_LIMITS : FREE_ACCESS_LIMITS;
}

/**
 * Aplica a regra de visibilidade de ofertas:
 * - Sem conta ou `free`: apenas até 5 itens cuja margem esteja entre 30% e 50%.
 * - `premium`, `moderator` e `admin`: lista completa sem corte de faixa.
 */
export function filterOpportunitiesForAccess(
  opportunities: FlipOpportunity[],
  isPremium: boolean
): FlipOpportunity[] {
  if (isPremium) return opportunities;
  return opportunities
    .filter((opp) => opp.profit_margin >= 30 && opp.profit_margin <= 50)
    .slice(0, FREE_ACCESS_LIMITS.maxTableOffers ?? 5);
}
