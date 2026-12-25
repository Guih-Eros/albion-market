/**
 * Catálogo estruturado de planos SilverMaker Premium (`premium_monthly`, `premium_quarterly`),
 * formas de pagamento extensíveis (`pix`, `credit_card`, `boleto`) e contratos de Checkout/Webhook.
 */

/** Identificadores oficiais dos ciclos de assinatura do SilverMaker Premium. */
export type BillingPlanId = 'premium_monthly' | 'premium_quarterly';

/** Métodos de pagamento suportados na arquitetura extensível de gateways. */
export type PaymentMethod = 'pix' | 'credit_card' | 'boleto';

/** Provedor de pagamento ativo no servidor. */
export type PaymentProvider = 'mercadopago' | 'stripe' | 'sandbox';

/** Estados do ciclo de vida de uma sessão de checkout. */
export type CheckoutTransactionStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** Definição comercial de um plano pagante do SilverMaker Premium. */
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

/** Metadados visuais e operacionais de cada forma de pagamento no CheckoutModal. */
export interface PaymentMethodOption {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  ctaLabel: string;
  requiresDocument: boolean;
}

/** Catálogo oficial dos ciclos Mensal e Trimestral do SilverMaker Premium (em centavos de BRL). */
export const BILLING_PLANS: Record<BillingPlanId, BillingPlanOffer> = {
  premium_monthly: {
    id: 'premium_monthly',
    name: 'SilverMaker Premium • Mensal',
    cycleLabel: 'Mensal',
    durationDays: 30,
    priceCents: 2990,
    monthlyEquivalentCents: 2990,
    discountBadge: null,
    tagline: '30 dias de acesso completo sem teto de margem e sem fidelidade.',
  },
  premium_quarterly: {
    id: 'premium_quarterly',
    name: 'SilverMaker Premium • Trimestral',
    cycleLabel: 'Trimestral',
    durationDays: 90,
    priceCents: 7470,
    monthlyEquivalentCents: 2490,
    discountBadge: 'Economize 17%',
    tagline: '90 dias de acesso Premium completo com desconto no ciclo trimestral.',
  },
};

/** Lista ordenada de planos para seleção no PricingModal. */
export const BILLING_PLAN_LIST: readonly BillingPlanOffer[] = [
  BILLING_PLANS.premium_monthly,
  BILLING_PLANS.premium_quarterly,
] as const;

/** Catálogo modular de formas de pagamento (adicione novos métodos aqui para estender a UI). */
export const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  {
    id: 'pix',
    title: 'Pix',
    subtitle: 'QR Code • Liberação imediata',
    ctaLabel: 'Gerar QR Code Pix',
    requiresDocument: false,
  },
  {
    id: 'credit_card',
    title: 'Cartão de Crédito',
    subtitle: 'Aprovação instantânea',
    ctaLabel: 'Pagar com Cartão',
    requiresDocument: false,
  },
  {
    id: 'boleto',
    title: 'Boleto Bancário',
    subtitle: 'Compensação em até 1–2 dias úteis',
    ctaLabel: 'Emitir Boleto',
    requiresDocument: true,
  },
] as const;

/** Valida se o valor recebido corresponde a um `BillingPlanId` registrado. */
export function isValidBillingPlanId(value: unknown): value is BillingPlanId {
  return value === 'premium_monthly' || value === 'premium_quarterly';
}

/** Valida se o valor recebido corresponde a um `PaymentMethod` registrado. */
export function isValidPaymentMethod(value: unknown): value is PaymentMethod {
  return value === 'pix' || value === 'credit_card' || value === 'boleto';
}

/** Formata centavos em moeda Real (`pt-BR`, ex.: `R$ 29,90`). */
export function formatBrlFromCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Requisição enviada pelo cliente para `POST /api/checkout`. */
export interface CheckoutSessionRequest {
  planId: BillingPlanId;
  paymentMethod: PaymentMethod;
  payerDocument?: string;
  couponCode?: string;
  simulateSandboxApproval?: boolean;
}

/** Sessão de checkout retornada por `POST /api/checkout`. */
export interface CheckoutSessionResponse {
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

/** Notificação recebida em `POST /api/webhooks/payment` para promover conta a `premium`. */
export interface PaymentWebhookPayload {
  event?: string;
  status: CheckoutTransactionStatus;
  userId: string;
  planId: BillingPlanId;
  provider: PaymentProvider;
  subscriptionId: string;
  checkoutId?: string;
}
