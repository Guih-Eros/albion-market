'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { buildInitialUserProfile, normalizeSupabaseProfile } from '@/lib/planAccess';
import { getRuntimeSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  hasFullAccess,
  isMasterAdmin,
  isOwner,
  isStaff,
  type UserProfile,
  type UserRole,
} from '@/types/auth';

export interface AuthAndMaintenanceState {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isOwnerUser: boolean;
  hasFullAccessUser: boolean;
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

/**
 * Hook central de sessão (`public.profiles` + RPC `check_is_owner`), login por usuário/e-mail
 * e controle do Modo Manutenção (`public.app_settings`, `id = 1`).
 */
export function useAuthAndMaintenance(): AuthAndMaintenanceState {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState<string>(DEFAULT_MAINTENANCE_MESSAGE);

  const getClient = useCallback(
    () => getRuntimeSupabaseClient() ?? (isSupabaseConfigured() ? supabase : null),
    []
  );

  const fetchMaintenanceSettings = useCallback(async () => {
    const client = getClient();
    if (!client) return;
    try {
      const { data, error } = await client.from('app_settings').select('*').eq('id', 1).maybeSingle();
      if (error || !data) return;
      const row = data as Record<string, unknown>;
      setMaintenanceMode(Boolean(row.maintenance_mode));
      const rawMsg = row.maintenance_message ?? row.message;
      if (typeof rawMsg === 'string' && rawMsg.trim()) setMaintenanceMessage(rawMsg.trim());
    } catch { /* fallback silencioso */ }
  }, [getClient]);

  const fetchUserProfile = useCallback(async (authUser: User): Promise<UserProfile> => {
    const client = getClient();
    if (!client) return buildInitialUserProfile(authUser);

    const [profileRes, ownerRpcRes] = await Promise.allSettled([
      client.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
      client.rpc('check_is_owner'),
    ]);

    const row =
      profileRes.status === 'fulfilled' && !profileRes.value.error && profileRes.value.data
        ? (profileRes.value.data as Record<string, unknown>)
        : null;
    const rpcOwner =
      ownerRpcRes.status === 'fulfilled' && !ownerRpcRes.value.error && ownerRpcRes.value.data === true;

    return normalizeSupabaseProfile(row, authUser, rpcOwner);
  }, [getClient]);

  useEffect(() => {
    const client = getClient();
    if (!client) return;
    let mounted = true;

    const syncSession = async (nextUser: User | null) => {
      if (!mounted) return;
      setUser(nextUser);
      if (!nextUser) {
        await fetchMaintenanceSettings();
        if (mounted) { setProfile(null); setLoading(false); }
        return;
      }
      setProfile((prev) => (prev?.id === nextUser.id ? prev : buildInitialUserProfile(nextUser)));
      const [loadedProfile] = await Promise.all([fetchUserProfile(nextUser), fetchMaintenanceSettings()]);
      if (mounted) { setProfile(loadedProfile); setLoading(false); }
    };

    client.auth.getSession().then(({ data }) => { void syncSession(data.session?.user ?? null); });
    const { data: { subscription } } = client.auth.onAuthStateChange((_evt, session) => {
      void syncSession(session?.user ?? null);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [getClient, fetchMaintenanceSettings, fetchUserProfile]);

  const signInWithLoginOrEmail = useCallback(async (loginOrEmail: string, password: string) => {
    const client = getClient();
    if (!client) throw new Error('Conexão com o Supabase não configurada.');
    const trimmed = loginOrEmail.trim();
    if (!trimmed) throw new Error('Informe seu login ou e-mail.');

    const { data: resolved } = await client.rpc('resolve_login_email', { login_input: trimmed });
    const resolvedEmail = typeof resolved === 'string' && resolved.includes('@') ? resolved.trim() : '';
    const targetEmail =
      resolvedEmail || (trimmed.includes('@') ? trimmed : `${trimmed.toLowerCase()}@silvermaker.com.br`);

    const { data, error } = await client.auth.signInWithPassword({ email: targetEmail, password });
    if (error || !data.user) throw error ?? new Error('Credenciais inválidas.');

    const loadedProfile = await fetchUserProfile(data.user);
    setUser(data.user);
    setProfile(loadedProfile);
  }, [getClient, fetchUserProfile]);

  const refreshProfile = useCallback(async () => {
    const client = getClient();
    if (!client) return;
    await fetchMaintenanceSettings();
    const { data } = await client.auth.getSession();
    const currentUser = data.session?.user ?? null;
    setUser(currentUser);
    setProfile(currentUser ? await fetchUserProfile(currentUser) : null);
  }, [getClient, fetchMaintenanceSettings, fetchUserProfile]);

  const signOut = useCallback(async () => {
    const client = getClient();
    if (client) await client.auth.signOut();
    setUser(null);
    setProfile(null);
  }, [getClient]);

  const isOwnerUser = useMemo(() => isOwner(profile), [profile]);
  const role: UserRole = isOwnerUser && profile?.role !== 'admin' ? 'dono' : (profile?.role ?? 'free');
  const isStaffUser = isStaff(profile) || isStaff(role);
  const hasFullAccessUser = useMemo(() => hasFullAccess(profile), [profile]);

  const toggleMaintenanceMode = useCallback(
    async (enabled: boolean, message?: string) => {
      if (!isStaffUser) return { ok: false, error: 'Acesso restrito à equipe.' };
      const client = getClient();
      if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };
      const nextMsg = (message ?? maintenanceMessage).trim() || DEFAULT_MAINTENANCE_MESSAGE;
      const { error } = await client
        .from('app_settings')
        .update({ maintenance_mode: enabled, maintenance_message: nextMsg, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) return { ok: false, error: error.message };
      setMaintenanceMode(enabled);
      setMaintenanceMessage(nextMsg);
      return { ok: true, error: null };
    },
    [getClient, isStaffUser, maintenanceMessage]
  );

  return {
    user, profile, role, isOwnerUser, hasFullAccessUser, isPremium: hasFullAccessUser,
    isStaffUser, isMasterAdminUser: isOwnerUser || isMasterAdmin(role), loading,
    maintenanceMode, maintenanceMessage, signInWithLoginOrEmail,
    signOut, refreshProfile, toggleMaintenanceMode,
  };
}
