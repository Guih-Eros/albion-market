/**
 * Cliente REST oficial da API v1 do Mercado Pago (`https://api.mercadopago.com`).
 * Cria cobranças Pix transparentes (`/v1/payments`), preferências de Cartão (`/checkout/preferences`)
 * e consulta pagamentos reais no webhook (`GET /v1/payments/:id`).
 */

import {
  MERCADOPAGO_WEBHOOK_URL,
  isValidBillingPlanId,
  type BillingPlanId,
  type BillingPlanOffer,
  type CheckoutTransactionStatus,
} from '@/types/billing';

const MP_API_BASE = 'https://api.mercadopago.com';

export interface MercadoPagoPixResult {
  paymentId: string;
  status: CheckoutTransactionStatus;
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
}

export interface MercadoPagoPreferenceResult {
  preferenceId: string;
  initPoint: string;
}

export interface MercadoPagoVerifiedPayment {
  id: string;
  status: string;
  externalReference: string | null;
  transactionAmount: number;
}

/** Monta `external_reference` vinculando `userId` do Supabase ao `planId` adquirido. */
export function buildExternalReference(userId: string, planId: BillingPlanId): string {
  return `${userId}:${planId}`;
}

/** Extrai e valida `userId` e `planId` a partir do `external_reference` do Mercado Pago. */
export function parseExternalReference(
  raw: string | null | undefined
): { userId: string; planId: BillingPlanId } | null {
  if (!raw || typeof raw !== 'string') return null;
  const separatorIdx = raw.lastIndexOf(':');
  if (separatorIdx <= 0) return null;

  const userId = raw.slice(0, separatorIdx).trim();
  const planCandidate = raw.slice(separatorIdx + 1).trim();
  if (!userId || !isValidBillingPlanId(planCandidate)) return null;

  return { userId, planId: planCandidate };
}

/** Mapeia o status retornado pelo Mercado Pago para o contrato interno do checkout. */
export function mapMercadoPagoStatus(mpStatus: unknown): CheckoutTransactionStatus {
  if (mpStatus === 'approved') return 'approved';
  if (mpStatus === 'rejected' || mpStatus === 'cancelled') return 'rejected';
  if (mpStatus === 'expired') return 'expired';
  return 'pending';
}

/** Cria pagamento Pix transparente via `POST https://api.mercadopago.com/v1/payments`. */
export async function createMercadoPagoPixPayment(params: {
  accessToken: string;
  plan: BillingPlanOffer;
  userId: string;
  payerEmail: string;
  payerName: string;
  payerCpf?: string;
  expiresAtIso: string;
}): Promise<MercadoPagoPixResult> {
  const { accessToken, plan, userId, payerEmail, payerName, payerCpf, expiresAtIso } = params;
  const cleanDigits = (payerCpf ?? '').replace(/\D/g, '');
  const amountBrl = Number((plan.priceCents / 100).toFixed(2));

  const payerPayload: Record<string, unknown> = { email: payerEmail, first_name: payerName || 'Mercador' };
  if (cleanDigits.length === 11) {
    payerPayload.identification = { type: 'CPF', number: cleanDigits };
  }

  const response = await fetch(`${MP_API_BASE}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({
      transaction_amount: amountBrl,
      description: plan.name,
      payment_method_id: 'pix',
      external_reference: buildExternalReference(userId, plan.id),
      notification_url: MERCADOPAGO_WEBHOOK_URL,
      date_of_expiration: expiresAtIso,
      payer: payerPayload,
    }),
  });

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const detail = typeof data.message === 'string' ? data.message : `HTTP ${response.status}`;
    throw new Error(`Mercado Pago Pix recusou a requisição: ${detail}`);
  }

  const poi = (data.point_of_interaction ?? {}) as Record<string, unknown>;
  const txData = (poi.transaction_data ?? {}) as Record<string, unknown>;

  return {
    paymentId: String(data.id ?? ''),
    status: mapMercadoPagoStatus(data.status),
    qrCode: typeof txData.qr_code === 'string' ? txData.qr_code : null,
    qrCodeBase64: typeof txData.qr_code_base64 === 'string' ? txData.qr_code_base64 : null,
    ticketUrl: typeof txData.ticket_url === 'string' ? txData.ticket_url : null,
  };
}

/** Cria preferência de Cartão via `POST https://api.mercadopago.com/checkout/preferences`. */
export async function createMercadoPagoCardPreference(params: {
  accessToken: string;
  plan: BillingPlanOffer;
  userId: string;
  payerEmail: string;
}): Promise<MercadoPagoPreferenceResult> {
  const { accessToken, plan, userId, payerEmail } = params;
  const amountBrl = Number((plan.priceCents / 100).toFixed(2));

  const response = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ id: plan.id, title: plan.name, description: plan.tagline, quantity: 1, currency_id: 'BRL', unit_price: amountBrl }],
      payer: { email: payerEmail },
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
      external_reference: buildExternalReference(userId, plan.id),
      notification_url: MERCADOPAGO_WEBHOOK_URL,
      back_urls: {
        success: 'https://silvermaker.com.br/?payment=approved',
        failure: 'https://silvermaker.com.br/?payment=failure',
        pending: 'https://silvermaker.com.br/?payment=pending',
      },
      auto_return: 'approved',
      statement_descriptor: 'SILVERMAKER',
    }),
  });

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const detail = typeof data.message === 'string' ? data.message : `HTTP ${response.status}`;
    throw new Error(`Mercado Pago Cartão recusou a preferência: ${detail}`);
  }

  const initPoint = accessToken.startsWith('TEST-')
    ? (data.sandbox_init_point ?? data.init_point)
    : (data.init_point ?? data.sandbox_init_point);

  if (typeof initPoint !== 'string' || !initPoint) {
    throw new Error('Mercado Pago não retornou URL de checkout (init_point).');
  }

  return { preferenceId: String(data.id ?? ''), initPoint };
}

/** Consulta `GET https://api.mercadopago.com/v1/payments/${paymentId}` para confirmar aprovação. */
export async function fetchMercadoPagoPaymentById(
  accessToken: string,
  paymentId: string
): Promise<MercadoPagoVerifiedPayment> {
  const cleanId = paymentId.trim();
  if (!/^\d+$/.test(cleanId)) throw new Error('Identificador de pagamento inválido.');

  const response = await fetch(`${MP_API_BASE}/v1/payments/${cleanId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const detail = typeof data.message === 'string' ? data.message : `HTTP ${response.status}`;
    throw new Error(`Falha ao consultar pagamento ${cleanId}: ${detail}`);
  }

  return {
    id: String(data.id ?? cleanId),
    status: typeof data.status === 'string' ? data.status : 'unknown',
    externalReference: typeof data.external_reference === 'string' ? data.external_reference : null,
    transactionAmount: typeof data.transaction_amount === 'number' ? data.transaction_amount : 0,
  };
}
