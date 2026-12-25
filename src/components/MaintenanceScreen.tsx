'use client';

import { DEFAULT_MAINTENANCE_MESSAGE } from '@/types/auth';

export interface MaintenanceScreenProps {
  message: string;
  isAuthenticated: boolean;
  userDisplayName: string | null;
  onOpenStaffLogin: () => void;
  onSignOut: () => void;
}

/**
 * Tela de bloqueio exibida quando `app_settings.maintenance_mode === true`
 * para visitantes deslogados ou contas sem cargo da equipe (`free` / `premium`).
 * Permite acesso discreto da equipe (`moderator` e `admin`) via `AuthModal`.
 */
export function MaintenanceScreen({
  message,
  isAuthenticated,
  userDisplayName,
  onOpenStaffLogin,
  onSignOut,
}: MaintenanceScreenProps) {
  const displayMessage = message.trim().length > 0 ? message : DEFAULT_MAINTENANCE_MESSAGE;

  return (
    <div
      role="region"
      aria-label="Sistema em Manutenção"
      className="fixed inset-0 z-40 flex min-h-screen w-full flex-col items-center justify-center bg-[#0B0F19] px-6 text-[#F8FAFC]"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#1F2937] bg-[#111827] p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-9 w-9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3L4 9l8 12 8-12-8-6z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h16M12 3v18" />
          </svg>
        </div>

        <div className="mt-4 flex flex-col items-center leading-none">
          <span className="text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
            SILVER <span className="text-[#F59E0B]">MAKER</span>
          </span>
          <span className="mt-3 inline-flex items-center gap-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            <span>Servidor Americas</span>
          </span>
        </div>

        <div className="mt-6 rounded-xl border border-[#F59E0B]/40 bg-[#0B0F19] p-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#F59E0B]" />
            <span>Sistema em Manutenção</span>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#F8FAFC]">{displayMessage}</p>
          <p className="mt-2 text-xs text-[#94A3B8]">
            Os coletores automáticos do mercado continuam preservando o histórico de cotações em segundo plano.
          </p>
        </div>

        {isAuthenticated && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F19]/80 px-4 py-2.5 text-xs text-[#94A3B8]">
            <span>
              Conectado como <strong className="text-[#F8FAFC]">{userDisplayName ?? 'Usuário'}</strong> (sem permissão staff)
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="font-semibold text-[#F59E0B] hover:underline"
            >
              Trocar conta
            </button>
          </div>
        )}

        <div className="mt-6 border-t border-[#1F2937] pt-4">
          <button
            id="btn-staff-maintenance-login"
            type="button"
            onClick={onOpenStaffLogin}
            className="inline-flex items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2 text-xs font-medium text-[#94A3B8] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            <span>Acesso da Equipe (Login)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
