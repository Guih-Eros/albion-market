'use client';

import { useState } from 'react';
import { PLAN_COMPARISON_FEATURES } from '@/types/auth';
import {
  BILLING_PLANS,
  BILLING_PLAN_LIST,
  formatBrlFromCents,
  type BillingPlanId,
} from '@/types/billing';

export interface PricingModalProps {
  isOpen: boolean;
  isAuthenticated: boolean;
  isPremium: boolean;
  initialPlanId?: BillingPlanId;
  onClose: () => void;
  onSelectPlan: (planId: BillingPlanId) => void;
}

/**
 * Modal comparativo Gratuito (5 ofertas entre 30%–50%) vs. SilverMaker Premium (Acesso Completo),
 * com seletor de ciclo Mensal / Trimestral e encadeamento automático com AuthModal / CheckoutModal.
 */
export function PricingModal({
  isOpen,
  isAuthenticated,
  isPremium,
  initialPlanId = 'premium_quarterly',
  onClose,
  onSelectPlan,
}: PricingModalProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlanId>(initialPlanId);
  const [syncedPlanId, setSyncedPlanId] = useState<BillingPlanId>(initialPlanId);

  if (initialPlanId !== syncedPlanId) {
    setSyncedPlanId(initialPlanId);
    setSelectedPlanId(initialPlanId);
  }

  if (!isOpen) return null;

  const activeOffer = BILLING_PLANS[selectedPlanId];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comparativo Gratuito vs SilverMaker Premium"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-3xl rounded-xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <span className="rounded border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">
              Assinatura SilverMaker • Servidor Americas
            </span>
            <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-[#F8FAFC]">
              <span className="text-[#94A3B8]">Gratuito (5 ofertas 30%–50%)</span> vs.{' '}
              <span className="text-[#F59E0B]">SilverMaker Premium</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar planos"
            className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3">
          <div className="text-xs">
            <p className="font-semibold text-[#F8FAFC]">Escolha o ciclo do SilverMaker Premium</p>
            <p className="text-[#94A3B8]">{activeOffer.tagline}</p>
          </div>
          <div className="flex items-center gap-2">
            {BILLING_PLAN_LIST.map((offer) => {
              const selected = offer.id === selectedPlanId;
              return (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => setSelectedPlanId(offer.id)}
                  className={`flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F8FAFC]'
                      : 'border-[#1F2937] bg-[#111827] text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span>{offer.cycleLabel}</span>
                  {offer.discountBadge && (
                    <span className="rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                      {offer.discountBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-lg border border-[#1F2937]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1F2937] bg-[#0B0F19] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                <th className="px-4 py-3 text-left font-semibold">Recurso Operacional</th>
                <th className="px-4 py-3 text-center font-semibold">Gratuito (5 itens • 30%–50%)</th>
                <th className="px-4 py-3 text-center font-bold text-[#F59E0B]">SilverMaker Premium (Completo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] bg-[#111827]">
              {PLAN_COMPARISON_FEATURES.map((row) => (
                <tr key={row.id} className="hover:bg-[#1E293B]/50">
                  <td className="px-4 py-3 font-semibold text-[#F8FAFC]">{row.feature}</td>
                  <td className="px-4 py-3 text-center text-[#94A3B8]">{row.freeDescription}</td>
                  <td className="px-4 py-3 text-center font-medium text-[#10B981]">{row.proDescription}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-[#F59E0B]/40 bg-[#0B0F19] px-5 py-4">
          <div className="tabular-nums">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-extrabold text-[#F8FAFC]">
                {formatBrlFromCents(activeOffer.priceCents)}
              </span>
              <span className="text-xs text-[#94A3B8]">/ {activeOffer.durationDays} dias</span>
            </div>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Equivalente a{' '}
              <strong className="font-mono text-[#10B981]">
                {formatBrlFromCents(activeOffer.monthlyEquivalentCents)}/mês
              </strong>{' '}
              • Pix (aprovação imediata) ou Cartão de Crédito
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md border border-[#1F2937] bg-[#111827] px-4 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]"
            >
              Continuar no Gratuito
            </button>
            <button
              id="btn-subscribe-premium"
              type="button"
              onClick={() => onSelectPlan(selectedPlanId)}
              className="h-10 rounded-md bg-[#F59E0B] px-5 text-xs font-extrabold text-[#0B0F19] transition-opacity hover:opacity-90"
            >
              {isPremium
                ? 'Renovar Assinatura Premium'
                : isAuthenticated
                  ? 'Assinar Premium'
                  : 'Criar Conta e Assinar Premium'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
