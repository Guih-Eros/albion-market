/**
 * Catálogo estruturado de planos PRO, ciclos de cobrança, métodos de pagamento
 * (Pix e Cartão de Crédito) e contratos de Checkout/Webhook do SilverMaker.
 */

/** Identificadores dos planos pagantes disponíveis no checkout. */
export type BillingPlanId = 'pro_monthly' | 'pro_quarterly';

/** Formas de pagamento suportadas pelos gateways (Mercado Pago / Stripe). */
export type PaymentMethod = 'pix' | 'credit_card';

/** Provedor de pagamento selecionado ou configurado no servidor. */
export type PaymentProvider = 'mercadopago' | 'stripe' | 'sandbox';

/** Status possíveis de uma sessão/transação de checkout. */
export type CheckoutTransactionStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** Definição completa de um ciclo comercial do SilverMaker PRO. */
export interface BillingPlanOffer {
  id: BillingPlanId;
  name: string;
  cycleLabel: 'Mensal' | 'Trimestral';
  durationDays: 30 | 90;
  priceCents: number;
  monthlyEquivalentCents: number;
  discountBadge: string | null;
  tagline: string;
}

/** Catálogo oficial dos ciclos de assinatura do SilverMaker PRO (valores em BRL / centavos). */
export const BILLING_PLANS: Record<BillingPlanId, BillingPlanOffer> = {
  pro_monthly: {
    id: 'pro_monthly',
    name: 'SilverMaker PRO • Mensal',
    cycleLabel: 'Mensal',
    durationDays: 30,
    priceCents: 2990,
    monthlyEquivalentCents: 2990,
    discountBadge: null,
    tagline: 'Acesso completo por 30 dias sem fidelidade.',
  },
  pro_quarterly: {
    id: 'pro_quarterly',
    name: 'SilverMaker PRO • Trimestral',
    cycleLabel: 'Trimestral',
    durationDays: 90,
    priceCents: 7470,
    monthlyEquivalentCents: 2490,
    discountBadge: 'Economize 17%',
    tagline: '90 dias de acesso PRO com desconto no ciclo trimestral.',
  },
};

/** Lista ordenada de ciclos para renderização no seletor de planos. */
export const BILLING_PLAN_LIST: readonly BillingPlanOffer[] = [
  BILLING_PLANS.pro_monthly,
  BILLING_PLANS.pro_quarterly,
] as const;

/** Verifica se um valor desconhecido é um `BillingPlanId` válido. */
export function isValidBillingPlanId(value: unknown): value is BillingPlanId {
  return value === 'pro_monthly' || value === 'pro_quarterly';
}

/** Verifica se um valor desconhecido é um `PaymentMethod` válido. */
export function isValidPaymentMethod(value: unknown): value is PaymentMethod {
  return value === 'pix' || value === 'credit_card';
}

/** Formata valor em centavos para moeda Real (`pt-BR`, ex.: `R$ 29,90`). */
export function formatBrlFromCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Payload enviado pelo cliente para `POST /api/checkout`. */
export interface CreateCheckoutRequest {
  planId: BillingPlanId;
  paymentMethod: PaymentMethod;
  payerDocument?: string;
  couponCode?: string;
  simulateSandboxApproval?: boolean;
}

/** Resposta padronizada retornada por `POST /api/checkout`. */
export interface CreateCheckoutResponse {
  checkoutId: string;
  provider: PaymentProvider;
  planId: BillingPlanId;
  paymentMethod: PaymentMethod;
  amountCents: number;
  durationDays: number;
  status: CheckoutTransactionStatus;
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  checkoutUrl: string | null;
  expiresAtIso: string;
  message: string;
}

/** Payload padronizado recebido por `POST /api/webhooks/payment`. */
export interface PaymentWebhookPayload {
  event?: string;
  status: CheckoutTransactionStatus;
  userId: string;
  planId: BillingPlanId;
  provider: PaymentProvider;
  subscriptionId: string;
  checkoutId?: string;
}
