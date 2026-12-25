'use client';

import { useState } from 'react';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  ROLE_BADGES,
  isMasterAdmin,
  isStaff,
  type UserRole,
} from '@/types/auth';

export interface StaffPanelModalProps {
  isOpen: boolean;
  role: UserRole;
  userDisplayName: string | null;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  onToggleMaintenance: (
    enabled: boolean,
    message?: string
  ) => Promise<{ ok: boolean; error: string | null }>;
  onClose: () => void;
}

/**
 * Painel de Moderação e Administração Mestre (`StaffPanelModal`), acessível
 * exclusivamente por `moderator` e `admin` (`isStaff(role)`).
 */
export function StaffPanelModal({
  isOpen,
  role,
  userDisplayName,
  maintenanceMode,
  maintenanceMessage,
  onToggleMaintenance,
  onClose,
}: StaffPanelModalProps) {
  const [draftMessage, setDraftMessage] = useState<string>(maintenanceMessage);
  const [syncedSourceMsg, setSyncedSourceMsg] = useState<string>(maintenanceMessage);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (maintenanceMessage !== syncedSourceMsg) {
    setSyncedSourceMsg(maintenanceMessage);
    setDraftMessage(maintenanceMessage);
  }

  if (!isOpen || !isStaff(role)) return null;

  const masterAdmin = isMasterAdmin(role);
  const badge = ROLE_BADGES[role];

  const applyMaintenanceChange = async (nextEnabled: boolean) => {
    setSaving(true);
    setFeedback(null);
    const cleanMsg = draftMessage.trim() || DEFAULT_MAINTENANCE_MESSAGE;
    const result = await onToggleMaintenance(nextEnabled, cleanMsg);
    setSaving(false);

    if (!result.ok) {
      setFeedback({ kind: 'err', text: result.error ?? 'Falha ao atualizar app_settings.' });
      return;
    }
    setFeedback({
      kind: 'ok',
      text: nextEnabled
        ? 'Modo Manutenção ATIVADO para visitantes e clientes.'
        : 'Sistema LIBERADO para todos os usuários.',
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Painel da Equipe SilverMaker"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <header className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${badge.className}`}>
                {badge.label}
              </span>
              <span className="text-xs text-[#94A3B8]">Operador: {userDisplayName ?? 'Staff'}</span>
            </div>
            <h2 className="mt-1.5 text-lg font-extrabold text-[#F8FAFC]">
              {masterAdmin ? 'Painel Admin Mestre' : 'Painel de Moderação'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel staff"
            className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            ✕
          </button>
        </header>

        <section className="mt-5 rounded-xl border border-[#1F2937] bg-[#0B0F19] p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#F8FAFC]">Modo Manutenção (app_settings)</p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Quando ativo, apenas contas <strong className="text-[#F8FAFC]">Moderador</strong> e{' '}
                <strong className="text-[#F59E0B]">Admin Mestre</strong> acessam a tabela de mercado.
              </p>
            </div>

            <button
              id="btn-toggle-maintenance-mode"
              type="button"
              role="switch"
              aria-checked={maintenanceMode}
              disabled={saving}
              onClick={() => void applyMaintenanceChange(!maintenanceMode)}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-md border px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                maintenanceMode
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#F59E0B]'
                  : 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${maintenanceMode ? 'bg-[#F59E0B]' : 'bg-[#10B981]'}`} />
              <span>{maintenanceMode ? 'Manutenção: LIGADA' : 'Sistema: ONLINE'}</span>
            </button>
          </div>

          <div className="mt-4">
            <label htmlFor="staff-maintenance-msg" className="block text-xs font-medium text-[#94A3B8]">
              Mensagem exibida na tela de manutenção
            </label>
            <textarea
              id="staff-maintenance-msg"
              rows={2}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#1F2937] bg-[#111827] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
            />
            <div className="mt-2.5 flex items-center justify-between gap-3">
              {feedback ? (
                <span className={`text-xs font-medium ${feedback.kind === 'ok' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                  {feedback.text}
                </span>
              ) : (
                <span className="text-[11px] text-[#94A3B8]">Persistido em tempo real na tabela public.app_settings.</span>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void applyMaintenanceChange(maintenanceMode)}
                className="h-8 rounded-md border border-[#F59E0B]/50 bg-[#111827] px-3 text-xs font-semibold text-[#F59E0B] hover:bg-[#1E293B] disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar Mensagem'}
              </button>
            </div>
          </div>
        </section>

        <section className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/70 p-4">
            <span className="rounded bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-300">
              Módulo Moderação
            </span>
            <p className="mt-2 font-bold text-[#F8FAFC]">Ferramentas de Moderação</p>
            <p className="mt-1 text-[#94A3B8]">
              Espaço modular reservado para auditoria de itens reportados, curadoria de outliers e avisos operacionais.
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/70 p-4">
            <span className="rounded bg-[#EF4444]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F59E0B]">
              {masterAdmin ? 'Admin Mestre Liberado' : 'Exclusivo Admin Mestre'}
            </span>
            <p className="mt-2 font-bold text-[#F8FAFC]">Gestão de Cargos &amp; Contas</p>
            <p className="mt-1 text-[#94A3B8]">
              {masterAdmin
                ? 'Área reservada para promover/remover Moderadores, conceder Premium e auditar assinaturas.'
                : 'Visão restrita à conta Admin Mestre (nível superior à moderação).'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
