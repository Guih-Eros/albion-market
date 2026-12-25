/**
 * Motor puro de controle de acesso e normalização de perfis (`src/lib/planAccess.ts`).
 * Garante desbloqueio 100% irrestrito para `hasFullAccess` (`dono`, `admin`, `moderator`, `premium`)
 * e aplica o modo de demonstração (`5` itens na faixa `30%–50%`) apenas para visitantes e `free`.
 */

import type { User } from '@supabase/supabase-js';
import { DEFAULT_FLIP_FILTERS } from '@/lib/flipCalculator';
import {
  OWNER_LOGIN_USERNAME,
  hasFullAccess,
  isOwner,
  type AccessLimits,
  type UserProfile,
  type UserRole,
} from '@/types/auth';
import type { FlipFilterState, FlipOpportunity } from '@/types/market';

const VALID_ROLES = new Set<UserRole>(['free', 'premium', 'moderator', 'dono', 'admin']);

/** Limites estritos aplicados exclusivamente a visitantes deslogados e contas `free`. */
export const FREE_ACCESS_LIMITS: AccessLimits = {
  maxTableOffers: 5,
  maxOverlayOffers: 5,
  minAllowedMarginPercent: 30,
  maxAllowedMarginPercent: 50,
  canUseOverlayConfig: false,
  canManageActiveItems: false,
  canUseAdvancedFilters: false,
};

/** Acesso completo para `premium`, `moderator` e `admin`. */
export const FULL_ACCESS_LIMITS: AccessLimits = {
  maxTableOffers: null,
  maxOverlayOffers: 60,
  minAllowedMarginPercent: null,
  maxAllowedMarginPercent: null,
  canUseOverlayConfig: true,
  canManageActiveItems: true,
  canUseAdvancedFilters: true,
};

/** Acesso máximo sem cortes operacionais para a conta Dono (`role === 'dono'` / `leguihadm`). */
export const OWNER_ACCESS_LIMITS: AccessLimits = {
  maxTableOffers: null,
  maxOverlayOffers: 100,
  minAllowedMarginPercent: null,
  maxAllowedMarginPercent: null,
  canUseOverlayConfig: true,
  canManageActiveItems: true,
  canUseAdvancedFilters: true,
};

/** Constrói perfil inicial imediato a partir do `User` do Supabase Auth (reconhecendo `leguihadm` como `dono`). */
export function buildInitialUserProfile(authUser: User): UserProfile {
  const metaName = authUser.user_metadata?.full_name;
  const metaUser = authUser.user_metadata?.username;
  const metaRole = authUser.user_metadata?.role;
  const email = authUser.email ?? '';
  const username =
    typeof metaUser === 'string' && metaUser.trim()
      ? metaUser.trim()
      : email.toLowerCase().startsWith(`${OWNER_LOGIN_USERNAME}@`)
        ? OWNER_LOGIN_USERNAME
        : null;
  const ownerDetected = isOwner({
    role: typeof metaRole === 'string' ? metaRole : null,
    username,
    email,
  });

  return {
    id: authUser.id,
    username,
    email,
    full_name: typeof metaName === 'string' && metaName.trim() ? metaName.trim() : null,
    role: ownerDetected ? 'dono' : 'free',
    plan_expires_at: null,
  };
}

/** Normaliza o registro de `public.profiles` cruzado com a RPC `check_is_owner`. */
export function normalizeSupabaseProfile(
  row: Record<string, unknown> | null,
  authUser: User,
  rpcConfirmedOwner: boolean
): UserProfile {
  const base = buildInitialUserProfile(authUser);
  const rawRole = typeof row?.role === 'string' ? row.role.trim().toLowerCase() : '';
  const username =
    typeof row?.username === 'string' && row.username.trim() ? row.username.trim() : base.username;
  const email = typeof row?.email === 'string' && row.email.trim() ? row.email.trim() : base.email;
  const fullName =
    typeof row?.full_name === 'string' && row.full_name.trim() ? row.full_name.trim() : base.full_name;

  let role: UserRole = VALID_ROLES.has(rawRole as UserRole)
    ? (rawRole as UserRole)
    : row?.plan === 'pro'
      ? 'premium'
      : base.role;

  if (rpcConfirmedOwner || rawRole === 'dono' || isOwner({ username, email })) {
    role = 'dono';
  } else if (isOwner({ role })) {
    role = role === 'admin' ? 'admin' : 'dono';
  }

  return {
    id: typeof row?.id === 'string' ? row.id : authUser.id,
    username,
    email,
    full_name: fullName,
    role,
    plan_expires_at: typeof row?.plan_expires_at === 'string' ? row.plan_expires_at : null,
  };
}

/** Retorna os limites operacionais exatos com base na flag de acesso completo e status de Dono. */
export function getAccessLimits(fullAccess: boolean, ownerAccount = false): AccessLimits {
  if (ownerAccount) return OWNER_ACCESS_LIMITS;
  return fullAccess ? FULL_ACCESS_LIMITS : FREE_ACCESS_LIMITS;
}

/** Resolve os limites diretamente a partir de um `UserProfile`. */
export function getProfileAccessLimits(profile?: UserProfile | null): AccessLimits {
  if (isOwner(profile)) return OWNER_ACCESS_LIMITS;
  return getAccessLimits(hasFullAccess(profile), false);
}

/** Calcula os filtros efetivos liberando todos os controles quando `fullAccess === true`. */
export function resolveEffectiveFilters(
  filters: FlipFilterState,
  fullAccess: boolean
): FlipFilterState {
  if (fullAccess) return filters;

  return {
    ...filters,
    minMargin: FREE_ACCESS_LIMITS.minAllowedMarginPercent ?? 30,
    enchantment: DEFAULT_FLIP_FILTERS.enchantment,
    quality: DEFAULT_FLIP_FILTERS.quality,
    excludeHighQuality: DEFAULT_FLIP_FILTERS.excludeHighQuality,
    maxMarginPercent: DEFAULT_FLIP_FILTERS.maxMarginPercent,
    antiOutlierEnabled: DEFAULT_FLIP_FILTERS.antiOutlierEnabled,
  };
}

/** Filtra oportunidades: sem cortes para `fullAccess`, ou até 5 itens (30%–50%) para `free`. */
export function filterOpportunitiesForAccess(
  opportunities: FlipOpportunity[],
  fullAccess: boolean
): FlipOpportunity[] {
  if (fullAccess) return opportunities;
  const minM = FREE_ACCESS_LIMITS.minAllowedMarginPercent ?? 30;
  const maxM = FREE_ACCESS_LIMITS.maxAllowedMarginPercent ?? 50;
  const limit = FREE_ACCESS_LIMITS.maxTableOffers ?? 5;

  return opportunities
    .filter((opp) => opp.profit_margin >= minM && opp.profit_margin <= maxM)
    .slice(0, limit);
}
