'use client';

import { useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

type AuthMode = 'login' | 'signup';

export interface MaintenanceAuthFormProps {
  verifyOwnerStatus: (user: User) => Promise<boolean>;
  onOwnerConfirmed: () => void;
}

const INPUT_CLS = 'w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none';
const LABEL_CLS = 'mb-1 block text-xs text-[#94A3B8]';
const MAINTENANCE_NOTICE = 'O site está em manutenção no momento. Seu acesso será liberado assim que a manutenção for finalizada.';

async function resolveEmail(loginInput: string): Promise<string> {
  const trimmed = loginInput.trim();
  const { data } = await supabase.rpc('resolve_login_email', { login_input: trimmed });
  if (typeof data === 'string' && data.includes('@')) return data.trim();
  return trimmed.includes('@') ? trimmed : `${trimmed.toLowerCase()}@silvermaker.com.br`;
}

/**
 * Login e Criação de Conta na tela de manutenção.
 * Apenas Dono/Admin entra no site; demais cargos recebem aviso e a sessão é encerrada.
 */
export function MaintenanceAuthForm({ verifyOwnerStatus, onOwnerConfirmed }: MaintenanceAuthFormProps) {
  const [mode, setMode] = useState<AuthMode | null>(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    setSuccess('');
    setPassword('');
  };

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(''); setNotice(''); setSubmitting(true);
    try {
      const { data, error: signErr } = await supabase.auth.signInWithPassword({ email: await resolveEmail(username), password });
      if (signErr || !data.user) { setError('Usuário ou senha inválidos.'); return; }
      if (await verifyOwnerStatus(data.user)) { onOwnerConfirmed(); return; }
      await supabase.auth.signOut();
      setNotice(MAINTENANCE_NOTICE);
    } catch {
      setError('Erro ao autenticar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(''); setSuccess('');
    const cleanUser = username.trim();
    if (cleanUser.length < 3) { setError('O usuário deve ter pelo menos 3 caracteres.'); return; }
    if (password.length < 6) { setError('A senha deve ter no mínimo 6 caracteres.'); return; }
    setSubmitting(true);
    try {
      const { data, error: upErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username: cleanUser, full_name: cleanUser, role: 'free' } },
      });
      if (upErr || !data.user) { setError(upErr?.message ?? 'Não foi possível criar a conta.'); return; }
      if (data.session) {
        await supabase.from('profiles').upsert({ id: data.user.id, username: cleanUser, email: email.trim(), role: 'free' } as never);
        await supabase.auth.signOut();
      }
      setSuccess('Conta criada com sucesso! O acesso será liberado assim que a manutenção terminar.');
      setPassword('');
    } catch {
      setError('Erro ao criar conta. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-2 border-t border-[#1F2937] pt-5">
      <div className="flex items-center justify-center gap-3">
        <button type="button" onClick={() => switchMode('login')} className={`h-10 min-w-[140px] rounded-lg px-5 text-sm font-bold transition ${mode === 'signup' ? 'border border-[#F59E0B]/50 text-[#F59E0B] hover:bg-[#1E293B]' : 'bg-[#F59E0B] text-[#0B0F19] hover:brightness-110'}`}>Login</button>
        <button type="button" onClick={() => switchMode('signup')} className={`h-10 min-w-[140px] rounded-lg border px-5 text-sm font-semibold transition ${mode === 'signup' ? 'border-[#F59E0B] bg-[#1E293B] text-[#F8FAFC]' : 'border-[#1F2937] text-[#F8FAFC] hover:bg-[#1E293B]'}`}>Criar Conta</button>
      </div>

      {mode && (
        <form onSubmit={mode === 'login' ? handleLogin : handleSignup} className="mt-5 space-y-3 text-left">
          <div>
            <label className={LABEL_CLS}>Usuário</label>
            <input type="text" required autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={mode === 'login' ? 'Seu usuário ou e-mail' : 'Escolha um nome de usuário'} className={INPUT_CLS} />
          </div>
          {mode === 'signup' && (
            <div>
              <label className={LABEL_CLS}>E-mail</label>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" className={INPUT_CLS} />
            </div>
          )}
          <div>
            <label className={LABEL_CLS}>Senha</label>
            <input type="password" required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'login' ? 'Sua senha' : 'Mínimo 6 caracteres'} className={INPUT_CLS} />
          </div>
          {error && <p className="text-xs text-[#EF4444]">{error}</p>}
          {notice && <p className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#F59E0B]">{notice}</p>}
          {success && <p className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs font-semibold text-[#10B981]">{success}</p>}
          <div className="flex justify-end pt-1">
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#F59E0B] px-5 py-2 text-xs font-bold text-[#0B0F19] hover:brightness-110 disabled:opacity-50">
              {submitting ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar Conta'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
