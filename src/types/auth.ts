/**
 * Hierarquia unificada de cargos (`dono`, `admin`, `moderator`, `premium`, `free`),
 * contratos de perfil e verificações de autoridade máxima da conta Dono (`leguihadm`).
 */

/** Hierarquia oficial de cargos do SilverMaker (`dono` > `admin` > `moderator` > `premium` > `free`). */
export type UserRole = 'free' | 'premium' | 'moderator' | 'dono' | 'admin';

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

/** Identidade mínima usada para reconhecer a conta Dono mesmo antes do carregamento completo. */
export interface AccountIdentityLike {
  role?: string | null;
  username?: string | null;
  email?: string | null;
}

/** Registro único (`id = 1`) da tabela `public.app_settings` no Supabase. */
export interface AppSettingsRow {
  id: number;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  updated_at?: string | null;
}

/** Limites operacionais e permissões de funcionalidades conforme o perfil do usuário. */
export interface AccessLimits {
  maxTableOffers: number | null;
  maxOverlayOffers: number;
  minAllowedMarginPercent: number | null;
  maxAllowedMarginPercent: number | null;
  canUseOverlayConfig: boolean;
  canManageActiveItems: boolean;
  canUseAdvancedFilters: boolean;
}

/** Linha da tabela comparativa exibida no `PricingModal`. */
export interface PlanComparisonFeature {
  id: string;
  feature: string;
  freeDescription: string;
  proDescription: string;
}

export const OWNER_LOGIN_USERNAME = 'leguihadm';
export const OWNER_LOGIN_EMAIL = 'leguihadm@silvermaker.com.br';

export const DEFAULT_MAINTENANCE_MESSAGE =
  'Estamos atualizando os coletores e otimizando as rotas do Servidor Americas. Voltamos em instantes.';

/** Configuração visual dos badges de cargo exibidos no cabeçalho e painel staff. */
export const ROLE_BADGES: Record<UserRole, { label: string; className: string }> = {
  dono: {
    label: 'DONO',
    className: 'border border-[#F59E0B] bg-[#F59E0B]/20 text-[#F59E0B]',
  },
  admin: {
    label: 'ADMIN',
    className: 'border border-[#EF4444]/60 bg-[#EF4444]/15 text-[#F59E0B]',
  },
  moderator: {
    label: 'MODERADOR',
    className: 'border border-purple-500/50 bg-purple-500/15 text-purple-300',
  },
  premium: {
    label: 'PREMIUM',
    className: 'border border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]',
  },
  free: {
    label: 'GRATUITO',
    className: 'border border-[#1F2937] bg-[#111827] text-[#94A3B8]',
  },
};

/** Tabela comparativa entre Conta Gratuita (`free`) e SilverMaker Premium. */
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
    proDescription: 'Completo (lista ampla + filtros ao vivo)',
  },
  {
    id: 'catalog',
    feature: 'Catálogo & Filtros Avançados',
    freeDescription: 'Bloqueados no modo Gratuito',
    proDescription: 'Gerenciar Itens Ativos + Anti-Outlier, Qualidade e Encant.',
  },
] as const;

/**
 * Verifica se o perfil ou identidade pertence à conta Dono / Admin Mestre
 * (`role === 'dono' | 'admin'`, `username === 'leguihadm'` ou `email === 'leguihadm@silvermaker.com.br'`).
 */
export function isOwner(identity?: AccountIdentityLike | null): boolean {
  if (!identity) return false;
  const normalizedRole = identity.role?.trim().toLowerCase();
  if (normalizedRole === 'dono' || normalizedRole === 'admin') return true;

  const normalizedUsername = identity.username?.trim().toLowerCase();
  if (normalizedUsername === OWNER_LOGIN_USERNAME) return true;

  const normalizedEmail = identity.email?.trim().toLowerCase();
  return normalizedEmail === OWNER_LOGIN_EMAIL;
}

/** Alias semântico de autoridade máxima compatível com `UserRole` ou `UserProfile`. */
export function isMasterAdmin(target?: UserRole | AccountIdentityLike | null): boolean {
  if (!target) return false;
  if (typeof target === 'string') return target === 'dono' || target === 'admin';
  return isOwner(target);
}

/** Verifica se o usuário faz parte da equipe (`dono`, `admin` ou `moderator`). */
export function isStaff(target?: UserRole | AccountIdentityLike | null): boolean {
  if (!target) return false;
  if (typeof target === 'string') {
    return target === 'dono' || target === 'admin' || target === 'moderator';
  }
  if (isOwner(target)) return true;
  return target.role?.trim().toLowerCase() === 'moderator';
}

/**
 * Verifica acesso irrestrito a todas as ferramentas do SilverMaker:
 * - Retorna `true` imediatamente para `isOwner(profile)` (`dono` / `admin` / `leguihadm`) e `moderator`,
 *   sem exigir `plan_expires_at`.
 * - Para `premium`, valida `plan_expires_at` apenas quando preenchido.
 */
export function hasFullAccess(profile?: UserProfile | null, nowMs?: number): boolean {
  if (!profile) return false;
  if (isOwner(profile) || profile.role === 'moderator') return true;
  if (profile.role !== 'premium') return false;
  if (!profile.plan_expires_at) return true;

  const expiresAtMs = Date.parse(profile.plan_expires_at);
  if (Number.isNaN(expiresAtMs)) return false;
  return expiresAtMs > (nowMs ?? Date.now());
}

/** Alias de compatibilidade para componentes que consultam `hasPremiumAccess`. */
export const hasPremiumAccess = hasFullAccess;
