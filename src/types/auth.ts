/**
 * Contratos de autenticação, perfil de usuário e diferenciação de planos
 * (`free` vs `pro`) do SilverMaker (Supabase Auth + `public.profiles`).
 */

/** Plano de assinatura do usuário no SilverMaker. */
export type UserPlan = 'free' | 'pro';

/** Abas suportadas pelo modal de autenticação (`AuthModal`). */
export type AuthModalTab = 'login' | 'signup' | 'recovery';

/** Registro da tabela `public.profiles` vinculada ao `auth.users` no Supabase. */
export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  plan: UserPlan;
  plan_expires_at: string | null;
  payment_provider?: string | null;
  subscription_id?: string | null;
}

/** Limites operacionais e permissões de funcionalidades por plano. */
export interface PlanLimits {
  plan: UserPlan;
  label: string;
  badgeLabel: 'GRÁTIS' | 'PRO';
  /** Máximo de oportunidades exibidas na tabela principal (`null` = ilimitado). */
  maxTableOffers: number | null;
  /** Máximo de oportunidades exibidas na mini-janela flutuante (Overlay). */
  maxOverlayOffers: number;
  /** Permite abrir e editar filtros ao vivo dentro do Overlay Flutuante. */
  canUseOverlayConfig: boolean;
  /** Permite abrir o gerenciador paginado de itens ativos (`items_catalog`). */
  canManageActiveItems: boolean;
  /** Permite alterar filtros avançados (Anti-Outlier, Margem Máx, Qualidade, Encant.). */
  canUseAdvancedFilters: boolean;
}

/** Item comparativo entre os planos `free` e `pro`. */
export interface PlanComparisonFeature {
  id: string;
  feature: string;
  freeDescription: string;
  proDescription: string;
}

/** Regras e limites aplicados a visitantes e contas Gratuitas (`free`). */
export const FREE_PLAN_LIMITS: PlanLimits = {
  plan: 'free',
  label: 'Conta Gratuita',
  badgeLabel: 'GRÁTIS',
  maxTableOffers: 15,
  maxOverlayOffers: 5,
  canUseOverlayConfig: false,
  canManageActiveItems: false,
  canUseAdvancedFilters: false,
};

/** Regras e limites aplicados a assinantes ativos (`pro`). */
export const PRO_PLAN_LIMITS: PlanLimits = {
  plan: 'pro',
  label: 'Conta PRO',
  badgeLabel: 'PRO',
  maxTableOffers: null,
  maxOverlayOffers: 40,
  canUseOverlayConfig: true,
  canManageActiveItems: true,
  canUseAdvancedFilters: true,
};

/** Comparação oficial de funcionalidades entre Conta Gratuita (`free`) e Conta PRO (`pro`). */
export const PLAN_COMPARISON_FEATURES: readonly PlanComparisonFeature[] = [
  {
    id: 'offers',
    feature: 'Oportunidades por rota',
    freeDescription: 'Até as 15 primeiras ofertas',
    proDescription: 'Ilimitadas com paginação completa',
  },
  {
    id: 'filters',
    feature: 'Filtros de mercado',
    freeDescription: 'Básicos (Origem, Destino, Busca, Tier)',
    proDescription: 'Avançados (Anti-Outlier, Margem Máx, Qualidade, Encantamento)',
  },
  {
    id: 'overlay',
    feature: 'Modo Overlay Flutuante',
    freeDescription: 'Limitado (máx. 5 itens, sem abinha Config)',
    proDescription: 'Completo (top 40 itens + configurações ao vivo)',
  },
  {
    id: 'catalog',
    feature: 'Gerenciar Itens Ativos',
    freeDescription: 'Catálogo padrão do servidor',
    proDescription: 'Acesso total para ativar, desativar e ocultar itens',
  },
] as const;

/** Retorna os limites operacionais correspondentes ao status PRO atual. */
export function getPlanLimits(isPro: boolean): PlanLimits {
  return isPro ? PRO_PLAN_LIMITS : FREE_PLAN_LIMITS;
}

/**
 * Verifica se o perfil possui plano `pro` válido e não expirado.
 * Quando `plan_expires_at` é `null`, considera assinatura PRO ativa sem data de corte.
 */
export function isProProfileActive(
  profile: UserProfile | null,
  nowMs?: number
): boolean {
  if (!profile || profile.plan !== 'pro') {
    return false;
  }

  if (!profile.plan_expires_at) {
    return true;
  }

  const expiresAtMs = Date.parse(profile.plan_expires_at);
  if (Number.isNaN(expiresAtMs)) {
    return false;
  }

  const referenceMs = nowMs ?? Date.now();
  return expiresAtMs > referenceMs;
}
