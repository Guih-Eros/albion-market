'use client';

import { formatPlanPriceBrl, type CommercialPlanConfig } from '@/config/plans';

export interface PlanCardProps {
  plan: CommercialPlanConfig;
  onSelect: (plan: CommercialPlanConfig) => void;
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      aria-hidden="true"
      className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

/**
 * Card individual de plano comercial em Dark Mode Desktop (`#111827`).
 * Planos marcados como `featured` recebem destaque visual âmbar (`#F59E0B`).
 */
export function PlanCard({ plan, onSelect }: PlanCardProps) {
  const isFeatured = plan.featured;
  const formattedPrice = formatPlanPriceBrl(plan.priceBrl);

  return (
    <article
      id={`plan-card-${plan.id}`}
      className={`relative flex h-full flex-col rounded-2xl bg-[#111827] p-7 transition-colors ${
        isFeatured
          ? 'border-2 border-[#F59E0B] shadow-[0_0_32px_rgba(245,158,11,0.12)]'
          : 'border border-[#1F2937] hover:border-[#F59E0B]/50'
      }`}
    >
      <div className="flex min-h-[28px] items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight text-[#F8FAFC]">{plan.name}</h2>
        {plan.badge && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
              isFeatured
                ? 'bg-[#F59E0B] text-[#0B0F19]'
                : 'border border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
            }`}
          >
            {plan.badge}
          </span>
        )}
      </div>

      <p className="mt-2 min-h-[40px] text-sm leading-relaxed text-[#94A3B8]">{plan.subtitle}</p>

      <div className="mt-6 flex items-baseline gap-1.5 border-b border-[#1F2937] pb-6">
        <span className="font-mono text-4xl font-extrabold tracking-tight text-[#F8FAFC] tabular-nums">
          {formattedPrice}
        </span>
        {plan.periodLabel && (
          <span className="text-sm font-medium text-[#94A3B8]">{plan.periodLabel}</span>
        )}
      </div>

      {plan.note && (
        <div className="mt-4 inline-flex w-fit items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
          <span>{plan.note}</span>
        </div>
      )}

      <ul className="mt-5 flex-1 space-y-3 text-sm text-[#F8FAFC]/90">
        {plan.benefits.map((benefit) => (
          <li key={benefit} className="flex items-start gap-2.5 leading-snug">
            <CheckIcon />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8 pt-2">
        <button
          id={`btn-select-plan-${plan.id}`}
          type="button"
          onClick={() => onSelect(plan)}
          className={`flex h-11 w-full items-center justify-center rounded-lg text-sm font-bold transition-colors ${
            isFeatured
              ? 'bg-[#F59E0B] text-[#0B0F19] hover:brightness-110'
              : 'border border-[#F59E0B]/60 bg-[#0B0F19] text-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B0F19]'
          }`}
        >
          {plan.ctaLabel}
        </button>
      </div>
    </article>
  );
}
