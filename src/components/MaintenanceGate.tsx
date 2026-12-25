'use client';
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { isOwner } from '@/types/auth';

/**
 * Gate global de Modo Manutenção (`src/components/MaintenanceGate.tsx`).
 * Permite acesso exclusivo à conta Dono (`role === 'dono'`, `check_is_owner` ou `leguihadm`)
 * enquanto `app_settings.maintenance_mode === true`.
 */
export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [maintenanceOn, setMaintenanceOn] = useState(true);
  const [message, setMessage] = useState('Estamos em manutenção programada. Voltamos em breve!');
  const [ownerConfirmedState, setOwnerConfirmedState] = useState(false);

  const [showLogin, setShowLogin] = useState(false);
  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const verifyOwnerStatus = useCallback(async (authUser: User): Promise<boolean> => {
    if (isOwner({ email: authUser.email, username: authUser.user_metadata?.username as string | undefined })) {
      return true;
    }

    const { data: rpcOwner, error: rpcError } = await supabase.rpc('check_is_owner');
    if (!rpcError && typeof rpcOwner === 'boolean' && rpcOwner) return true;

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, username, email')
      .eq('id', authUser.id)
      .maybeSingle();

    return isOwner({
      role: profile?.role,
      username: profile?.username,
      email: profile?.email ?? authUser.email,
    });
  }, []);

  useEffect(() => {
    let active = true;

    const syncAccess = async () => {
      const [{ data: settings }, { data: sessionData }] = await Promise.all([
        supabase.from('app_settings').select('maintenance_mode, maintenance_message').eq('id', 1).maybeSingle(),
        supabase.auth.getSession(),
      ]);
      if (!active) return;

      setMaintenanceOn(settings ? Boolean(settings.maintenance_mode) : true);
      if (settings?.maintenance_message) setMessage(settings.maintenance_message);

      const sessionUser = sessionData.session?.user ?? null;
      const confirmed = sessionUser ? await verifyOwnerStatus(sessionUser) : false;
      if (!active) return;

      setOwnerConfirmedState(confirmed);
      setChecking(false);
    };

    void syncAccess();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      void syncAccess();
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [verifyOwnerStatus]);

  async function handleOwnerLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);

    try {
      const trimmed = loginInput.trim();
      const { data: resolvedEmail } = await supabase.rpc('resolve_login_email', { login_input: trimmed });
      const emailToUse =
        typeof resolvedEmail === 'string' && resolvedEmail.includes('@')
          ? resolvedEmail.trim()
          : trimmed.includes('@')
            ? trimmed
            : `${trimmed.toLowerCase()}@silvermaker.com.br`;

      const { data, error } = await supabase.auth.signInWithPassword({ email: emailToUse, password });
      if (error || !data.user) {
        setAuthError('Usuário ou senha inválidos.');
        return;
      }

      const confirmed = await verifyOwnerStatus(data.user);
      if (!confirmed) {
        await supabase.auth.signOut();
        setAuthError('Acesso negado: modo manutenção exclusivo para a conta dono.');
        return;
      }

      setOwnerConfirmedState(true);
      setShowLogin(false);
    } catch {
      setAuthError('Erro ao autenticar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisableMaintenance() {
    await supabase
      .from('app_settings')
      .update({ maintenance_mode: false, updated_at: new Date().toISOString() })
      .eq('id', 1);
    setMaintenanceOn(false);
  }

  if (checking) return <div className="min-h-screen bg-[#0B0F19]" />;

  if (maintenanceOn && !ownerConfirmedState) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0F19] p-6 text-[#F8FAFC]">
        <div className="w-full max-w-xl rounded-2xl border border-[#1F2937] bg-[#111827] p-8 text-center shadow-2xl">
          <div className="mb-4">
            <span className="text-3xl font-extrabold tracking-tight text-[#F8FAFC]">SILVER</span>
            <span className="ml-1.5 text-3xl font-extrabold tracking-tight text-[#F59E0B]">MAKER</span>
          </div>

          <img
            src="/maintenance.png"
            alt="SilverMaker em Manutenção"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
            className="mx-auto mb-6 max-h-72 w-full rounded-xl border border-[#1F2937] object-contain"
          />

          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-1 text-xs font-semibold text-[#F59E0B]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#F59E0B]" />
            EM MANUTENÇÃO
          </div>

          <h1 className="mb-2 text-2xl font-bold">Site Temporariamente Indisponível</h1>
          <p className="mb-6 text-sm text-[#94A3B8]">{message}</p>

          {!showLogin ? (
            <button type="button" onClick={() => setShowLogin(true)} className="text-xs text-[#94A3B8] underline underline-offset-4 transition hover:text-[#F59E0B]">
              Acesso exclusivo do dono
            </button>
          ) : (
            <form onSubmit={handleOwnerLogin} className="mt-4 space-y-3 border-t border-[#1F2937] pt-5 text-left">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Usuário</label>
                <input type="text" required autoComplete="username" value={loginInput} onChange={(e) => setLoginInput(e.target.value)} placeholder="Usuário" className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Senha</label>
                <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha" className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none" />
              </div>
              {authError && <p className="text-xs text-[#EF4444]">{authError}</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowLogin(false)} className="rounded-lg px-3 py-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC]">Cancelar</button>
                <button type="submit" disabled={submitting} className="rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#0B0F19] hover:brightness-110 disabled:opacity-50">
                  {submitting ? 'Entrando...' : 'Entrar'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {maintenanceOn && ownerConfirmedState && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-between border-t border-[#F59E0B] bg-[#F59E0B] px-6 py-2 text-xs font-bold text-[#0B0F19] shadow-lg">
          <span>MODO MANUTENÇÃO ATIVO — Apenas a conta DONO está visualizando o site com acesso total.</span>
          <button type="button" onClick={handleDisableMaintenance} className="rounded bg-[#0B0F19] px-3 py-1 text-[11px] font-bold text-[#F8FAFC] hover:opacity-90">
            Liberar site para o público
          </button>
        </div>
      )}
      {children}
    </>
  );
}
