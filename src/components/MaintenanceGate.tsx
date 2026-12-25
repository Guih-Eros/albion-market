'use client';

import { useEffect, useState, FormEvent } from 'react';
import { supabase } from '@/lib/supabase';

export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [maintenanceOn, setMaintenanceOn] = useState(true);
  const [message, setMessage] = useState('Estamos em manutenção programada. Voltamos em breve!');
  const [isOwner, setIsOwner] = useState(false);

  const [showLogin, setShowLogin] = useState(false);
  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function verifyOwnerStatus(userId: string): Promise<boolean> {
    const { data: rpcOwner, error: rpcError } = await supabase.rpc('check_is_owner');
    if (!rpcError && typeof rpcOwner === 'boolean') {
      return rpcOwner;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    return profile?.role === 'dono' || profile?.role === 'admin';
  }

  async function evaluateAccess() {
    setChecking(true);

    const { data: settings } = await supabase
      .from('app_settings')
      .select('maintenance_mode, maintenance_message')
      .eq('id', 1)
      .maybeSingle();

    const isMaint = settings ? Boolean(settings.maintenance_mode) : true;
    setMaintenanceOn(isMaint);
    if (settings?.maintenance_message) {
      setMessage(settings.maintenance_message);
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;

    if (userId) {
      const ownerConfirmed = await verifyOwnerStatus(userId);
      setIsOwner(ownerConfirmed);
    } else {
      setIsOwner(false);
    }

    setChecking(false);
  }

  useEffect(() => {
    evaluateAccess();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      evaluateAccess();
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleOwnerLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);

    try {
      const { data: resolvedEmail } = await supabase.rpc('resolve_login_email', {
        login_input: loginInput.trim(),
      });

      const emailToUse =
        typeof resolvedEmail === 'string' && resolvedEmail.includes('@')
          ? resolvedEmail
          : `${loginInput.trim().toLowerCase()}@silvermaker.com.br`;

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password,
      });

      if (error || !data.user) {
        setAuthError('Usuário ou senha inválidos.');
        setSubmitting(false);
        return;
      }

      const ownerConfirmed = await verifyOwnerStatus(data.user.id);

      if (!ownerConfirmed) {
        await supabase.auth.signOut();
        setAuthError('Acesso negado: modo manutenção exclusivo para a conta dono.');
        setSubmitting(false);
        return;
      }

      setIsOwner(true);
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

  if (checking) {
    return <div className="min-h-screen bg-[#0B0F19]" />;
  }

  if (maintenanceOn && !isOwner) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-[#F8FAFC] flex flex-col items-center justify-center p-6">
        <div className="max-w-xl w-full bg-[#111827] border border-[#1F2937] rounded-2xl p-8 text-center shadow-2xl">
          <div className="mb-4">
            <span className="text-3xl font-extrabold tracking-tight text-[#F8FAFC]">SILVER</span>
            <span className="text-3xl font-extrabold tracking-tight text-[#F59E0B] ml-1.5">MAKER</span>
          </div>

          <img
            src="/maintenance.png"
            alt="SilverMaker em Manutenção"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="w-full max-h-72 object-contain rounded-xl border border-[#1F2937] mb-6 mx-auto"
          />

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-semibold mb-4">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse" />
            EM MANUTENÇÃO
          </div>

          <h1 className="text-2xl font-bold mb-2">Site Temporariamente Indisponível</h1>
          <p className="text-sm text-[#94A3B8] mb-6">{message}</p>

          {!showLogin ? (
            <button
              type="button"
              onClick={() => setShowLogin(true)}
              className="text-xs text-[#94A3B8] hover:text-[#F59E0B] underline underline-offset-4 transition"
            >
              Acesso exclusivo do dono
            </button>
          ) : (
            <form onSubmit={handleOwnerLogin} className="mt-4 text-left space-y-3 border-t border-[#1F2937] pt-5">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Usuário</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginInput}
                  onChange={(e) => setLoginInput(e.target.value)}
                  placeholder="Usuário"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-[#1F2937] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Senha</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-[#1F2937] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              {authError && <p className="text-xs text-[#EF4444]">{authError}</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLogin(false)}
                  className="px-3 py-2 rounded-lg text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0F19] text-xs font-bold hover:brightness-110 disabled:opacity-50"
                >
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
      {maintenanceOn && isOwner && (
        <div className="w-full bg-[#F59E0B] text-[#0B0F19] px-4 py-1.5 text-xs font-bold flex items-center justify-between">
          <span>MODO MANUTENÇÃO ATIVO — Apenas a conta dono está vendo o site.</span>
          <button
            type="button"
            onClick={handleDisableMaintenance}
            className="px-2.5 py-0.5 rounded bg-[#0B0F19] text-[#F8FAFC] text-[11px] hover:opacity-90"
          >
            Liberar site para o público
          </button>
        </div>
      )}
      {children}
    </>
  );
}
