'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getRuntimeSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  hasPremiumAccess,
  isMasterAdmin,
  isStaff,
  type UserProfile,
  type UserRole,
} from '@/types/auth';

export interface AuthAndMaintenanceState {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isPremium: boolean;
  isStaffUser: boolean;
  isMasterAdminUser: boolean;
  loading: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  signInWithLoginOrEmail: (loginOrEmail: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toggleMaintenanceMode: (enabled: boolean, message?: string) => Promise<{ ok: boolean; error: string | null }>;
}

const VALID_ROLES = new Set<UserRole>(['free', 'premium', 'moderator', 'admin', 'dono']);

function buildFallbackProfile(authUser: User): UserProfile {
  const metaName = authUser.user_metadata?.full_name;
  const metaUser = authUser.user_metadata?.username;
  return {
    id: authUser.id,
    username: typeof metaUser === 'string' && metaUser.trim() ? metaUser.trim() : null,
    email: authUser.email ?? '',
    full_name: typeof metaName === 'string' && metaName.trim() ? metaName.trim() : null,
    role: 'free',
    plan_expires_at: null,
  };
}

function normalizeProfileRow(row: Record<string, unknown>, authUser: User): UserProfile {
  const fallback = buildFallbackProfile(authUser);
  const rawRole = row.role;
  const role: UserRole =
    typeof rawRole === 'string' && VALID_ROLES.has(rawRole as UserRole)
      ? (rawRole as UserRole)
      : row.plan === 'pro'
        ? 'premium'
        : 'free';

  return {
    id: typeof row.id === 'string' ? row.id : authUser.id,
    username: typeof row.username === 'string' && row.username.trim() ? row.username.trim() : fallback.username,
    email: typeof row.email === 'string' && row.email.length > 0 ? row.email : fallback.email,
    full_name: typeof row.full_name === 'string' && row.full_name.trim() ? row.full_name.trim() : fallback.full_name,
    role,
    plan_expires_at: typeof row.plan_expires_at === 'string' ? row.plan_expires_at : null,
  };
}

/**
 * Hook central de sessão (`public.profiles`), resolução de login (`resolve_login_email`)
 * e controle do Modo Manutenção (`public.app_settings`, `id = 1`).
 */
export function useAuthAndMaintenance(): AuthAndMaintenanceState {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState<string>(DEFAULT_MAINTENANCE_MESSAGE);

  const fetchMaintenanceSettings = useCallback(async () => {
    const client = getRuntimeSupabaseClient();
    if (!client) return;
    try {
      const { data, error } = await client.from('app_settings').select('*').eq('id', 1).maybeSingle();
      if (error || !data) return;
      const row = data as Record<string, unknown>;
      setMaintenanceMode(Boolean(row.maintenance_mode));
      const rawMsg = row.maintenance_message ?? row.message;
      if (typeof rawMsg === 'string' && rawMsg.trim()) setMaintenanceMessage(rawMsg.trim());
    } catch { /* fallback silencioso caso anon não tenha leitura */ }
  }, []);

  const fetchUserProfile = useCallback(async (authUser: User): Promise<UserProfile> => {
    const client = getRuntimeSupabaseClient();
    if (!client) return buildFallbackProfile(authUser);
    try {
      const { data, error } = await client.from('profiles').select('*').eq('id', authUser.id).maybeSingle();
      if (error || !data) return buildFallbackProfile(authUser);
      return normalizeProfileRow(data as Record<string, unknown>, authUser);
    } catch {
      return buildFallbackProfile(authUser);
    }
  }, []);

  useEffect(() => {
    const client = getRuntimeSupabaseClient();
    if (!client) return;
    let mounted = true;

    const syncAll = async (nextUser: User | null) => {
      if (!mounted) return;
      setUser(nextUser);
      await fetchMaintenanceSettings();
      if (!nextUser) {
        if (mounted) { setProfile(null); setLoading(false); }
        return;
      }
      const loaded = await fetchUserProfile(nextUser);
      if (mounted) { setProfile(loaded); setLoading(false); }
    };

    client.auth.getSession().then(({ data }) => { void syncAll(data.session?.user ?? null); });
    const { data: { subscription } } = client.auth.onAuthStateChange((_evt, session) => {
      void syncAll(session?.user ?? null);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [fetchMaintenanceSettings, fetchUserProfile]);

  const signInWithLoginOrEmail = useCallback(async (loginOrEmail: string, password: string) => {
    const client = getRuntimeSupabaseClient();
    if (!client) throw new Error('Conexão com o Supabase não configurada.');
    const trimmed = loginOrEmail.trim();
    if (!trimmed) throw new Error('Informe seu login ou e-mail.');

    const { data: resolved } = await client.rpc('resolve_login_email', { login_input: trimmed });
    const resolvedEmail = typeof resolved === 'string' && resolved.trim() ? resolved.trim() : '';
    const targetEmail = resolvedEmail || (trimmed.includes('@') ? trimmed : '');
    if (!targetEmail) throw new Error('Usuário ou login não encontrado.');

    const { error } = await client.auth.signInWithPassword({ email: targetEmail, password });
    if (error) throw error;
  }, []);

  const refreshProfile = useCallback(async () => {
    const client = getRuntimeSupabaseClient();
    if (!client) return;
    await fetchMaintenanceSettings();
    const { data } = await client.auth.getSession();
    const currentUser = data.session?.user ?? null;
    setUser(currentUser);
    setProfile(currentUser ? await fetchUserProfile(currentUser) : null);
  }, [fetchMaintenanceSettings, fetchUserProfile]);

  const signOut = useCallback(async () => {
    const client = getRuntimeSupabaseClient();
    if (client) await client.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const role: UserRole = profile?.role ?? 'free';
  const isStaffUser = isStaff(role);

  const toggleMaintenanceMode = useCallback(
    async (enabled: boolean, message?: string) => {
      if (!isStaffUser) return { ok: false, error: 'Acesso restrito à equipe.' };
      const client = getRuntimeSupabaseClient();
      if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };
      const nextMsg = (message ?? maintenanceMessage).trim() || DEFAULT_MAINTENANCE_MESSAGE;
      const { error } = await client
        .from('app_settings')
        .update({ maintenance_mode: enabled, maintenance_message: nextMsg })
        .eq('id', 1);
      if (error) return { ok: false, error: error.message };
      setMaintenanceMode(enabled);
      setMaintenanceMessage(nextMsg);
      return { ok: true, error: null };
    },
    [isStaffUser, maintenanceMessage]
  );

  const isPremium = useMemo(() => hasPremiumAccess(profile), [profile]);

  return {
    user, profile, role, isPremium, isStaffUser, isMasterAdminUser: isMasterAdmin(role),
    loading, maintenanceMode, maintenanceMessage, signInWithLoginOrEmail,
    signOut, refreshProfile, toggleMaintenanceMode,
  };
}
