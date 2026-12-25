'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, type FormEvent } from 'react';
import { getRuntimeSupabaseClient } from '@/lib/supabase';
import {
  BILLING_PLANS,
  PAYMENT_METHOD_OPTIONS,
  formatBrlFromCents,
  type BillingPlanId,
  type CheckoutSessionResponse,
  type PaymentMethod,
} from '@/types/billing';

export interface CheckoutModalProps {
  isOpen: boolean;
  planId: BillingPlanId;
  onBackToPricing: () => void;
  onClose: () => void;
  onPaymentApproved: () => Promise<void> | void;
}

const INPUT_CLS =
  'mt-1 h-9 w-full rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none';
const SANDBOX_ENABLED = process.env.NEXT_PUBLIC_PAYMENT_SANDBOX === 'true';

/**
 * Checkout Dark Mode modular integrado com `POST /api/checkout`, renderizando
 * dinamicamente os métodos de `PAYMENT_METHOD_OPTIONS` (Pix, Cartão, Boleto e futuros).
 */
export function CheckoutModal({
  isOpen,
  planId,
  onBackToPricing,
  onClose,
  onPaymentApproved,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [payerDoc, setPayerDoc] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [processing, setProcessing] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<CheckoutSessionResponse | null>(null);

  if (!isOpen) return null;

  const plan = BILLING_PLANS[planId];
  const activeMethod = PAYMENT_METHOD_OPTIONS.find((m) => m.id === method) ?? PAYMENT_METHOD_OPTIONS[0];

  const submitCheckout = async (simulateSandboxApproval = false) => {
    setErrorMsg(null);
    if (activeMethod.requiresDocument && !simulateSandboxApproval && payerDoc.replace(/\D/g, '').length < 11) {
      setErrorMsg('Informe um CPF válido (11 dígitos) para emissão deste método de pagamento.');
      return;
    }

    setProcessing(true);
    try {
      const client = getRuntimeSupabaseClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const accessToken = sessionRes?.data.session?.access_token;
      if (!accessToken) {
        throw new Error('Sessão expirada. Entre novamente na sua conta para concluir a assinatura.');
      }

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          planId,
          paymentMethod: method,
          payerDocument: payerDoc.trim() || undefined,
          couponCode: couponCode.trim() || undefined,
          simulateSandboxApproval,
        }),
      });

      const payload = (await response.json()) as CheckoutSessionResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Não foi possível iniciar o pagamento no momento.');

      setSessionData(payload);
      if (payload.status === 'approved') {
        await onPaymentApproved();
        onClose();
        return;
      }
      if (method !== 'pix' && payload.checkoutUrl) {
        window.open(payload.checkoutUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha inesperada ao iniciar o checkout.');
    } finally {
      setProcessing(false);
    }
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitCheckout(false);
  };

  const handleCopyPix = async () => {
    if (!sessionData?.pixCopyPaste) return;
    await navigator.clipboard.writeText(sessionData.pixCopyPaste);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 1800);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Checkout SilverMaker Premium" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#1F2937] pb-4">
          <div>
            <button type="button" onClick={onBackToPricing} className="text-[11px] font-semibold text-[#F59E0B] hover:underline">← Alterar ciclo do plano</button>
            <h2 className="mt-1 text-lg font-extrabold text-[#F8FAFC]">Finalizar Assinatura SilverMaker Premium</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar checkout" className="rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">✕</button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F19] px-4 py-3 text-xs tabular-nums">
          <div>
            <p className="font-bold text-[#F8FAFC]">{plan.name}</p>
            <p className="text-[#94A3B8]">Acesso completo por {plan.durationDays} dias no Servidor Americas</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-extrabold text-[#10B981]">{formatBrlFromCents(plan.priceCents)}</p>
            {plan.discountBadge && <span className="text-[10px] font-bold text-[#F59E0B]">{plan.discountBadge}</span>}
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-3.5 text-xs">
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_METHOD_OPTIONS.map((opt) => (
              <button key={opt.id} type="button" onClick={() => { setMethod(opt.id); setSessionData(null); setErrorMsg(null); }} className={`rounded-lg border p-2.5 text-left transition-colors ${method === opt.id ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F8FAFC]' : 'border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] hover:bg-[#1E293B]'}`}>
                <p className="font-bold text-[#F8FAFC]">{opt.title}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-[#94A3B8]">{opt.subtitle}</p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="checkout-cpf" className="block text-[11px] font-medium text-[#94A3B8]">
                CPF {activeMethod.requiresDocument ? '(obrigatório p/ Boleto)' : '(opcional)'}
              </label>
              <input id="checkout-cpf" type="text" value={payerDoc} onChange={(e) => setPayerDoc(e.target.value)} placeholder="000.000.000-00" className={`${INPUT_CLS} tabular-nums`} />
            </div>
            <div>
              <label htmlFor="checkout-coupon" className="block text-[11px] font-medium text-[#94A3B8]">Cupom promocional (opcional)</label>
              <input id="checkout-coupon" type="text" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="SILVERPREMIUM" className={INPUT_CLS} />
            </div>
          </div>

          {errorMsg && <div role="alert" className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-[#EF4444]">{errorMsg}</div>}

          {sessionData && (
            <div className="space-y-2.5 rounded-lg border border-[#10B981]/40 bg-[#0B0F19] p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#10B981]">Sessão #{sessionData.checkoutId.slice(0, 12)}</span>
                <span className="rounded bg-[#111827] px-2 py-0.5 font-mono text-[10px] uppercase text-[#94A3B8]">{sessionData.provider}</span>
              </div>
              <p className="text-[11px] text-[#94A3B8]">{sessionData.message}</p>
              {sessionData.pixQrCodeBase64 && <img src={`data:image/png;base64,${sessionData.pixQrCodeBase64}`} alt="QR Code Pix" className="mx-auto h-36 w-36 rounded-md bg-white p-2" />}
              {sessionData.pixCopyPaste && (
                <div className="space-y-1.5">
                  <input type="text" readOnly value={sessionData.pixCopyPaste} className="h-8 w-full rounded border border-[#1F2937] bg-[#111827] px-2 font-mono text-[11px] text-[#F8FAFC]" />
                  <button type="button" onClick={() => void handleCopyPix()} className="h-8 w-full rounded bg-[#10B981] font-bold text-[#0B0F19] hover:opacity-90">{copiedPix ? 'Código Pix Copiado!' : 'Copiar Código Pix Copia e Cola'}</button>
                </div>
              )}
              {sessionData.checkoutUrl && (
                <a href={sessionData.checkoutUrl} target="_blank" rel="noopener noreferrer" className="flex h-9 w-full items-center justify-center rounded bg-[#F59E0B] font-bold text-[#0B0F19] hover:opacity-90">
                  Abrir Link Seguro de Pagamento ({activeMethod.title}) ↗
                </a>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button type="submit" disabled={processing} className="h-10 flex-1 rounded-md bg-[#F59E0B] font-extrabold text-[#0B0F19] hover:opacity-90 disabled:opacity-50">
              {processing ? 'Iniciando sessão...' : activeMethod.ctaLabel}
            </button>
            {SANDBOX_ENABLED && (
              <button type="button" disabled={processing} onClick={() => void submitCheckout(true)} className="h-10 rounded-md border border-[#10B981]/50 bg-[#10B981]/15 px-3 font-bold text-[#10B981] hover:bg-[#10B981]/25 disabled:opacity-50">Simular Aprovação (Sandbox)</button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
