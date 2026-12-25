'use client';

import { useState, type FormEvent } from 'react';
import { getRuntimeSupabaseClient } from '@/lib/supabase';
import type { AuthModalTab } from '@/types/auth';

export interface AuthModalProps {
  isOpen: boolean;
  initialTab?: AuthModalTab;
  onSignIn: (loginOrEmail: string, password: string) => Promise<void>;
  onClose: () => void;
  onSuccess?: () => void;
}

const TABS: readonly { id: AuthModalTab; label: string }[] = [
  { id: 'login', label: 'Entrar' },
  { id: 'signup', label: 'Criar Conta' },
];

const INPUT_CLS =
  'mt-1 h-10 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none';

/** Traduz mensagens de erro do Supabase Auth / RPC para português claro. */
function translateAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'Login/e-mail ou senha incorretos. Confira seus dados e tente novamente.';
  }
  if (msg.includes('usuário ou login não encontrado') || msg.includes('not found')) {
    return 'Login não encontrado. Verifique o nome de usuário ou entre com seu e-mail.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Este e-mail já está cadastrado. Acesse a aba "Entrar".';
  }
  if (msg.includes('password should be at least') || msg.includes('weak_password')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Confirme seu e-mail através do link enviado para sua caixa de entrada antes de entrar.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns segundos antes de tentar novamente.';
  }
  return rawMessage || 'Não foi possível concluir a autenticação no momento.';
}

/**
 * Modal Dark Mode com abas `Entrar` (aceitando Login como `leguihadm` ou E-mail)
 * e `Criar Conta` (Nome/Apelido, E-mail e Senha — cargo inicial `free`).
 */
export function AuthModal({
  isOpen,
  initialTab = 'login',
  onSignIn,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthModalTab>(initialTab);
  const [lastSyncedTab, setLastSyncedTab] = useState<AuthModalTab>(initialTab);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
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

    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      if (activeTab === 'login') {
        await onSignIn(loginIdentifier, password);
        onSuccess?.();
        onClose();
        return;
      }

      const client = getRuntimeSupabaseClient();
      if (!client) throw new Error('Conexão com o Supabase Auth não configurada.');

      const cleanEmail = signupEmail.trim();
      const cleanName = displayName.trim();
      if (!cleanName) throw new Error('Informe seu Nome ou Apelido.');
      if (!cleanEmail) throw new Error('Informe um e-mail válido.');

      const normalizedUsername = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 24);

      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            username: normalizedUsername || cleanEmail.split('@')[0],
          },
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });
      if (error) throw error;

      if (data.user && !data.session) {
        setInfoMsg(
          'Conta criada no plano Gratuito! Enviamos um link de confirmação para o seu e-mail.'
        );
        setPassword('');
        return;
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(translateAuthError(err instanceof Error ? err.message : 'Erro na autenticação.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Autenticação SilverMaker" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-[#F8FAFC]">
              SILVER<span className="text-[#F59E0B]">MAKER</span>
            </p>
            <p className="mt-0.5 text-xs text-[#94A3B8]">Acesso ao Servidor Americas</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar modal" className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">✕</button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-1 text-xs">
          {TABS.map((tab) => (
            <button key={tab.id} type="button" onClick={() => switchTab(tab.id)} className={`rounded-md py-2 font-semibold transition-colors ${activeTab === tab.id ? 'bg-[#1E293B] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {activeTab === 'login' ? (
            <div>
              <label htmlFor="auth-login-id" className="block text-xs font-medium text-[#94A3B8]">Login ou E-mail</label>
              <input id="auth-login-id" type="text" required value={loginIdentifier} onChange={(e) => setLoginIdentifier(e.target.value)} placeholder="Seu login ou voce@exemplo.com" autoComplete="username" className={INPUT_CLS} />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="auth-display-name" className="block text-xs font-medium text-[#94A3B8]">Nome / Apelido</label>
                <input id="auth-display-name" type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Ex.: MercadorAmericas" autoComplete="nickname" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="auth-signup-email" className="block text-xs font-medium text-[#94A3B8]">E-mail</label>
                <input id="auth-signup-email" type="email" required value={signupEmail} onChange={(e) => setSignupEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" className={INPUT_CLS} />
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#94A3B8]">Senha</label>
            <input id="auth-password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo de 6 caracteres" autoComplete={activeTab === 'login' ? 'current-password' : 'new-password'} className={INPUT_CLS} />
          </div>

          {errorMsg && <div role="alert" className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2.5 text-xs text-[#EF4444]">{errorMsg}</div>}
          {infoMsg && <div role="status" className="rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2.5 text-xs text-[#10B981]">{infoMsg}</div>}

          <button type="submit" disabled={submitting} className="mt-2 h-10 w-full rounded-md bg-[#F59E0B] text-xs font-bold text-[#0B0F19] transition-opacity hover:opacity-90 disabled:opacity-50">
            {submitting ? 'Autenticando...' : activeTab === 'login' ? 'Entrar' : 'Criar Conta Gratuita'}
          </button>
        </form>
      </div>
    </div>
  );
}
