'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PlanCard } from '@/components/PlanCard';
import { PlanPreviewModal } from '@/components/PlanPreviewModal';
import {
  COMMERCIAL_PLANS,
  FREE_PLAN_SUMMARY,
  PLANS_FAQ_ITEMS,
  PLANS_PAGE_COPY,
  formatPlanPriceBrl,
  type CommercialPlanConfig,
} from '@/config/plans';
import { useAuthAndMaintenance } from '@/hooks/useAuthAndMaintenance';
import { isOwner } from '@/types/auth';

function UnavailablePlansView() {
  return (
    <section
      aria-label="Página indisponível"
      className="flex min-h-[calc(100vh-220px)] items-center justify-center bg-[#0B0F19]"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#1F2937] bg-[#111827] px-10 py-12 text-center shadow-xl">
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path strokeLinecap="round" d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </div>
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">
          Página indisponível no momento
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8]">
          Esta área está em preparação e será liberada em breve.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-lg border border-[#1F2937] bg-[#0B0F19] px-5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1E293B]"
        >
          Voltar para Início
        </Link>
      </div>
    </section>
  );
}

/**
 * Página dedicada `/planos` com os 3 planos comerciais centralizados em `src/config/plans.ts`.
 * Por enquanto, visível exclusivamente para a conta Dono (`role === 'dono' || role === 'admin'`).
 */
export default function PlanosPage() {
  const { profile, role, isOwnerUser, loading } = useAuthAndMaintenance();
  const [selectedPlan, setSelectedPlan] = useState<CommercialPlanConfig | null>(null);

  const canViewPlans =
    isOwnerUser || isOwner(profile) || role === 'dono' || role === 'admin';

  if (loading) {
    return (
      <section aria-label="Verificando acesso" className="flex min-h-[calc(100vh-220px)] items-center justify-center">
        <div className="h-44 w-full max-w-5xl animate-pulse rounded-2xl border border-[#1F2937] bg-[#111827]" />
      </section>
    );
  }

  if (!canViewPlans) {
    return <UnavailablePlansView />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-6">
      <div
        role="status"
        className="flex items-center gap-3 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-5 py-3 text-xs font-semibold text-[#F59E0B]"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" />
        <span>{PLANS_PAGE_COPY.ownerBanner}</span>
      </div>

      <header className="space-y-2 text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
          {PLANS_PAGE_COPY.eyebrow}
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
          {PLANS_PAGE_COPY.title}
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-[#94A3B8]">
          {PLANS_PAGE_COPY.subtitle}
        </p>
      </header>

      <section aria-label="Planos comerciais SilverMaker" className="grid grid-cols-3 gap-6">
        {COMMERCIAL_PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} onSelect={setSelectedPlan} />
        ))}
      </section>

      <section
        aria-label="Resumo do Plano Gratuito"
        className="flex items-center justify-between gap-6 rounded-2xl border border-[#1F2937] bg-[#111827] px-7 py-5"
      >
        <div className="flex items-center gap-6">
          <div className="shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
              {FREE_PLAN_SUMMARY.label}
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-[#F8FAFC]">{FREE_PLAN_SUMMARY.name}</h2>
          </div>
          <div className="h-10 w-px bg-[#1F2937]" aria-hidden="true" />
          <div className="space-y-1.5">
            <p className="text-xs text-[#94A3B8]">{FREE_PLAN_SUMMARY.description}</p>
            <div className="flex flex-wrap items-center gap-2">
              {FREE_PLAN_SUMMARY.highlights.map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-[11px] text-[#F8FAFC]/85"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-2xl font-extrabold text-[#F8FAFC] tabular-nums">
            {formatPlanPriceBrl(FREE_PLAN_SUMMARY.priceBrl)}
          </p>
          <p className="text-[11px] text-[#94A3B8]">Acesso atual básico</p>
        </div>
      </section>

      <section aria-label="Dúvidas rápidas sobre os planos" className="space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">{PLANS_PAGE_COPY.faqTitle}</h2>
        <div className="grid grid-cols-3 gap-4">
          {PLANS_FAQ_ITEMS.map((faq) => (
            <article key={faq.id} className="rounded-xl border border-[#1F2937] bg-[#111827] p-5">
              <h3 className="text-sm font-bold text-[#F8FAFC]">{faq.question}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">{faq.answer}</p>
            </article>
          ))}
        </div>
      </section>

      <PlanPreviewModal
        key={selectedPlan?.id ?? 'closed'}
        plan={selectedPlan}
        onClose={() => setSelectedPlan(null)}
      />
    </div>
  );
}
