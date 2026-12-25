'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getRuntimeSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  isProProfileActive,
  type UserPlan,
  type UserProfile,
} from '@/types/auth';

export interface AuthProfileState {
  user: User | null;
  profile: UserProfile | null;
  isPro: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

/** Constrói um perfil gratuito de fallback a partir dos metadados do `auth.users`. */
function buildFallbackProfile(authUser: User): UserProfile {
  const rawName = authUser.user_metadata?.full_name;
  const fullName = typeof rawName === 'string' && rawName.trim().length > 0 ? rawName.trim() : null;

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    full_name: fullName,
    plan: 'free',
    plan_expires_at: null,
  };
}

/** Normaliza o registro vindo de `public.profiles` garantindo tipos estritos. */
function normalizeProfileRow(row: Record<string, unknown>, authUser: User): UserProfile {
  const rawPlan = row.plan === 'pro' ? ('pro' as UserPlan) : ('free' as UserPlan);
  const rawFullName =
    typeof row.full_name === 'string' && row.full_name.trim().length > 0
      ? row.full_name.trim()
      : buildFallbackProfile(authUser).full_name;

  return {
    id: typeof row.id === 'string' ? row.id : authUser.id,
    email: typeof row.email === 'string' && row.email.length > 0 ? row.email : (authUser.email ?? ''),
    full_name: rawFullName,
    plan: rawPlan,
    plan_expires_at: typeof row.plan_expires_at === 'string' ? row.plan_expires_at : null,
  };
}

/**
 * Hook React que monitora a sessão do Supabase Auth (`getSession` + `onAuthStateChange`)
 * e sincroniza o perfil correspondente da tabela `public.profiles`.
 */
export function useAuthProfile(): AuthProfileState {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());

  const fetchUserProfile = useCallback(async (authUser: User): Promise<UserProfile> => {
    const client = getRuntimeSupabaseClient();
    if (!client) {
      return buildFallbackProfile(authUser);
    }

    try {
      const { data, error } = await client
        .from('profiles')
        .select('id, email, full_name, plan, plan_expires_at')
        .eq('id', authUser.id)
        .maybeSingle();

      if (error || !data) {
        return buildFallbackProfile(authUser);
      }

      return normalizeProfileRow(data as Record<string, unknown>, authUser);
    } catch {
      return buildFallbackProfile(authUser);
    }
  }, []);

  useEffect(() => {
    const client = getRuntimeSupabaseClient();
    if (!client) {
      return;
    }

    let isMounted = true;

    const syncSessionUser = async (nextUser: User | null) => {
      if (!isMounted) return;
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      const loadedProfile = await fetchUserProfile(nextUser);
      if (!isMounted) return;
      setProfile(loadedProfile);
      setLoading(false);
    };

    client.auth.getSession().then(({ data }) => {
      void syncSessionUser(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      void syncSessionUser(session?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const refreshProfile = useCallback(async () => {
    const client = getRuntimeSupabaseClient();
    if (!client) return;

    const { data } = await client.auth.getSession();
    const currentUser = data.session?.user ?? null;
    setUser(currentUser);

    if (!currentUser) {
      setProfile(null);
      return;
    }

    const updatedProfile = await fetchUserProfile(currentUser);
    setProfile(updatedProfile);
  }, [fetchUserProfile]);

  const signOut = useCallback(async () => {
    const client = getRuntimeSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setUser(null);
    setProfile(null);
  }, []);

  const isPro = useMemo(() => isProProfileActive(profile), [profile]);

  return {
    user,
    profile,
    isPro,
    loading,
    signOut,
    refreshProfile,
  };
}
