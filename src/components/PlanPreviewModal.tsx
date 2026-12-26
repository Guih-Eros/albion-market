'use client';

import { useEffect, useState } from 'react';
import {
  PLANS_PAGE_COPY,
  formatPlanPriceBrl,
  type CommercialPlanConfig,
} from '@/config/plans';
import { PAYMENT_METHOD_OPTIONS, type PaymentMethod } from '@/types/billing';

export interface PlanPreviewModalProps {
  plan: CommercialPlanConfig | null;
  onClose: () => void;
}

/**
 * Modal de prévia do checkout exibido ao clicar em um plano na rota `/planos`.
 * Não realiza chamadas à API de pagamento nem dispara cobrança real.
 */
export function PlanPreviewModal({ plan, onClose }: PlanPreviewModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [simulated, setSimulated] = useState<boolean>(false);

  useEffect(() => {
    if (!plan) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [plan, onClose]);

  if (!plan) return null;

  const activeOption =
    PAYMENT_METHOD_OPTIONS.find((opt) => opt.id === method) ?? PAYMENT_METHOD_OPTIONS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Prévia de assinatura — ${plan.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F59E0B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
              Prévia de Checkout
            </span>
            <h2 className="mt-2 text-lg font-extrabold text-[#F8FAFC]">{plan.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar prévia do plano"
            className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-4 py-2.5 text-xs font-semibold text-[#F59E0B]">
          {PLANS_PAGE_COPY.previewNotice}
        </div>

        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-4 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-[#F8FAFC]">{plan.name}</p>
              {plan.badge && (
                <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F59E0B]">
                  {plan.badge}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#94A3B8]">{plan.subtitle}</p>
            {plan.note && (
              <p className="mt-1 text-[11px] text-[#94A3B8]/80">Nota: {plan.note}</p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-2xl font-extrabold text-[#10B981] tabular-nums">
              {formatPlanPriceBrl(plan.priceBrl)}
            </p>
            {plan.periodLabel && (
              <p className="text-[11px] text-[#94A3B8]">{plan.periodLabel}</p>
            )}
          </div>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Forma de pagamento (visualização)
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {PAYMENT_METHOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMethod(opt.id);
                  setSimulated(false);
                }}
                className={`rounded-lg border p-3 text-left text-xs transition-colors ${
                  method === opt.id
                    ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F8FAFC]'
                    : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] hover:bg-[#1E293B]'
                }`}
              >
                <p className="font-bold text-[#F8FAFC]">{opt.title}</p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{opt.subtitle}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/80 p-4 text-xs text-[#94A3B8]">
          {method === 'pix' ? (
            <p>
              No fluxo real, esta etapa exibirá o <strong className="text-[#F8FAFC]">QR Code Pix</strong> e o
              botão de <strong className="text-[#F8FAFC]">Copia e Cola</strong> com confirmação automática.
            </p>
          ) : (
            <p>
              No fluxo real, esta etapa redirecionará com segurança para o{' '}
              <strong className="text-[#F8FAFC]">checkout de cartão</strong> do provedor integrado.
            </p>
          )}
        </div>

        {simulated && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-[#10B981]/40 bg-[#10B981]/15 px-4 py-2.5 text-xs font-semibold text-[#10B981]"
          >
            Prévia visual confirmada para {plan.name} ({activeOption.title}) — nenhum valor foi cobrado.
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setSimulated(true)}
            className="h-10 rounded-lg border border-[#10B981]/50 bg-[#10B981]/15 px-4 text-xs font-bold text-[#10B981] hover:bg-[#10B981]/25"
          >
            Simular Confirmação Visual
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg bg-[#F59E0B] px-5 text-xs font-extrabold text-[#0B0F19] hover:brightness-110"
          >
            Fechar Prévia
          </button>
        </div>
      </div>
    </div>
  );
}
