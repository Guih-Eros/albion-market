'use client';

import { useState, type FormEvent } from 'react';
import { getRuntimeSupabaseClient } from '@/lib/supabase';
import type { AuthModalTab } from '@/types/auth';

export interface AuthModalProps {
  isOpen: boolean;
  initialTab?: AuthModalTab;
  onClose: () => void;
  onSuccess?: () => void;
}

const TABS: readonly { id: AuthModalTab; label: string }[] = [
  { id: 'login', label: 'Entrar' },
  { id: 'signup', label: 'Criar Conta' },
  { id: 'recovery', label: 'Recuperar Senha' },
];

const INPUT_CLS =
  'mt-1 h-10 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none';

/** Traduz mensagens de erro do Supabase Auth para português claro. */
function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'E-mail ou senha incorretos. Confira seus dados e tente novamente.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Este e-mail já está cadastrado. Acesse a aba "Entrar" ou recupere sua senha.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak_password')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Confirme seu e-mail através do link enviado para sua caixa de entrada antes de entrar.';
  }
  if (msg.includes('rate limit') || msg.includes('over_email_send_rate_limit') || msg.includes('too many requests')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes antes de tentar novamente.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
    return 'Informe um endereço de e-mail válido.';
  }
  return rawMessage || 'Não foi possível concluir a autenticação no momento.';
}

/** Modal Dark Mode de autenticação Supabase (Entrar, Criar Conta e Recuperar Senha). */
export function AuthModal({ isOpen, initialTab = 'login', onClose, onSuccess }: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthModalTab>(initialTab);
  const [lastSyncedTab, setLastSyncedTab] = useState<AuthModalTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (initialTab !== lastSyncedTab) {
    setLastSyncedTab(initialTab);
    setActiveTab(initialTab);
    setErrorMsg(null);
    setInfoMsg(null);
  }

  if (!isOpen) return null;

  const switchTab = (next: AuthModalTab) => {
    setActiveTab(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const client = getRuntimeSupabaseClient();
    if (!client) {
      setErrorMsg('Conexão com o Supabase Auth não configurada neste ambiente.');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) return setErrorMsg('Informe seu endereço de e-mail.');
    if (activeTab !== 'recovery' && password.length < 6) {
      return setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
    }

    setSubmitting(true);
    const originUrl = typeof window !== 'undefined' ? window.location.origin : undefined;

    try {
      if (activeTab === 'login') {
        const { error } = await client.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        onSuccess?.();
        onClose();
        return;
      }

      if (activeTab === 'signup') {
        const { data, error } = await client.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: fullName.trim() || cleanEmail.split('@')[0] },
            emailRedirectTo: originUrl,
          },
        });
        if (error) throw error;
        if (data.user && !data.session) {
          setInfoMsg(
            'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme sua caixa de entrada (e spam) para ativar o acesso.'
          );
          setPassword('');
          return;
        }
        onSuccess?.();
        onClose();
        return;
      }

      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo: originUrl });
      if (error) throw error;
      setInfoMsg('Enviamos um link de redefinição de senha para o seu e-mail.');
    } catch (err) {
      setErrorMsg(translateAuthError(err instanceof Error ? err.message : 'Erro inesperado na autenticação.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Autenticação SilverMaker" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-[#F8FAFC]">SILVER<span className="text-[#F59E0B]">MAKER</span></p>
            <p className="mt-0.5 text-xs text-[#94A3B8]">Acesse sua conta no Servidor Americas</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar modal" className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">✕</button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-1 text-xs">
          {TABS.map((tab) => (
            <button key={tab.id} type="button" onClick={() => switchTab(tab.id)} className={`rounded-md py-2 font-semibold transition-colors ${activeTab === tab.id ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {activeTab === 'signup' && (
            <div>
              <label htmlFor="auth-full-name" className="block text-xs font-medium text-[#94A3B8]">Nome ou Nick no Albion</label>
              <input id="auth-full-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ex.: MercadorAmericas" autoComplete="name" className={INPUT_CLS} />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#94A3B8]">E-mail</label>
            <input id="auth-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" className={INPUT_CLS} />
          </div>

          {activeTab !== 'recovery' && (
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#94A3B8]">Senha</label>
                {activeTab === 'login' && <button type="button" onClick={() => switchTab('recovery')} className="text-[11px] font-medium text-[#F59E0B] hover:underline">Esqueceu a senha?</button>}
              </div>
              <input id="auth-password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo de 6 caracteres" autoComplete={activeTab === 'login' ? 'current-password' : 'new-password'} className={INPUT_CLS} />
            </div>
          )}

          {errorMsg && <div role="alert" className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2.5 text-xs text-[#EF4444]">{errorMsg}</div>}
          {infoMsg && <div role="status" className="rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2.5 text-xs text-[#10B981]">{infoMsg}</div>}

          <button type="submit" disabled={submitting} className="mt-2 h-10 w-full rounded-md bg-[#F59E0B] text-xs font-bold text-[#0B0F19] transition-opacity hover:opacity-90 disabled:opacity-50">
            {submitting ? 'Processando...' : activeTab === 'login' ? 'Entrar na Conta' : activeTab === 'signup' ? 'Criar Conta Grátis' : 'Enviar Link de Recuperação'}
          </button>
        </form>
      </div>
    </div>
  );
}
