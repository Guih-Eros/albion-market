import { createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  fetchMercadoPagoPaymentById,
  parseExternalReference,
} from '@/lib/mercadoPago';
import { BILLING_PLANS, type BillingPlanId } from '@/types/billing';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Valida opcionalmente a assinatura `x-signature` do Mercado Pago caso `PAYMENT_WEBHOOK_SECRET`
 * esteja definido e o cabeçalho `x-signature` (`ts=...,v1=...`) tenha sido enviado.
 */
function verifyMercadoPagoSignatureIfPresent(
  req: NextRequest,
  paymentId: string,
  secret: string | undefined
): boolean {
  if (!secret) return true;
  const xSignature = req.headers.get('x-signature')?.trim();
  const xRequestId = req.headers.get('x-request-id')?.trim();
  if (!xSignature || !xRequestId) return true;

  const parts = Object.fromEntries(
    xSignature.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  if (!parts.ts || !parts.v1) return true;

  const manifest = `id:${paymentId};request-id:${xRequestId};ts:${parts.ts};`;
  const expectedHex = createHmac('sha256', secret).update(manifest).digest('hex');
  if (expectedHex.length !== parts.v1.length) return false;

  return timingSafeEqual(Buffer.from(expectedHex), Buffer.from(parts.v1));
}

/** Extrai o tipo de evento e o `paymentId` das notificações Webhook v1 ou IPN do Mercado Pago. */
function extractMercadoPagoPaymentEvent(
  req: NextRequest,
  body: Record<string, unknown>
): { isPaymentEvent: boolean; paymentId: string | null } {
  const params = req.nextUrl.searchParams;
  const type = String(body.type ?? body.topic ?? params.get('type') ?? params.get('topic') ?? '').toLowerCase();
  const action = String(body.action ?? '').toLowerCase();
  const dataObj = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, unknown>;

  const isPaymentEvent = type === 'payment' || action.startsWith('payment.');
  const rawCandidate =
    dataObj.id ??
    params.get('data.id') ??
    (isPaymentEvent ? (params.get('id') ?? body.id ?? body.resource) : null);

  if (rawCandidate === null || rawCandidate === undefined) {
    return { isPaymentEvent, paymentId: null };
  }

  const strValue = String(rawCandidate).trim();
  const trailingDigits = strValue.match(/(\d+)$/)?.[1] ?? null;
  return { isPaymentEvent, paymentId: trailingDigits };
}

/** Calcula `plan_expires_at` somando `+30` ou `+90` dias a partir de agora (ou estendendo assinatura ativa). */
function computeNextExpirationIso(
  currentExpiresAt: string | null | undefined,
  planId: BillingPlanId
): string {
  const durationMs = BILLING_PLANS[planId].durationDays * DAY_IN_MS;
  const nowMs = Date.now();
  const existingMs = currentExpiresAt ? Date.parse(currentExpiresAt) : Number.NaN;
  const baseMs = !Number.isNaN(existingMs) && existingMs > nowMs ? existingMs : nowMs;
  return new Date(baseMs + durationMs).toISOString();
}

/** Healthcheck `GET /api/webhooks/payment` para validação de endpoint pelo painel do Mercado Pago. */
export async function GET() {
  return NextResponse.json({ ok: true, endpoint: 'mercadopago-webhook' });
}

/**
 * `POST /api/webhooks/payment`
 * Recebe notificações de pagamento do Mercado Pago, confirma `status === 'approved'`
 * diretamente em `GET https://api.mercadopago.com/v1/payments/${paymentId}` e promove
 * o usuário em `public.profiles` (`role = 'premium'`, `plan_expires_at`, `payment_provider = 'mercadopago'`).
 */
export async function POST(req: NextRequest) {
  const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();

  if (!mpAccessToken || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: 'Credenciais do Mercado Pago ou Supabase Service Role ausentes no servidor.' },
      { status: 500 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const rawText = await req.text();
    if (rawText.trim()) body = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const { isPaymentEvent, paymentId } = extractMercadoPagoPaymentEvent(req, body);
  if (!isPaymentEvent || !paymentId) {
    return NextResponse.json({ received: true, updated: false, reason: 'ignored_event' });
  }

  if (!verifyMercadoPagoSignatureIfPresent(req, paymentId, webhookSecret)) {
    return NextResponse.json({ error: 'Assinatura x-signature inválida.' }, { status: 401 });
  }

  try {
    const verifiedPayment = await fetchMercadoPagoPaymentById(mpAccessToken, paymentId);
    if (verifiedPayment.status !== 'approved') {
      return NextResponse.json({
        received: true,
        updated: false,
        paymentId: verifiedPayment.id,
        status: verifiedPayment.status,
      });
    }

    const parsedRef = parseExternalReference(verifiedPayment.externalReference);
    if (!parsedRef) {
      return NextResponse.json(
        { received: true, updated: false, error: 'external_reference ausente ou inválido.' },
        { status: 200 }
      );
    }

    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: currentProfile } = await adminSupabase
      .from('profiles')
      .select('id, role, plan_expires_at, subscription_id')
      .eq('id', parsedRef.userId)
      .maybeSingle();

    if (currentProfile?.subscription_id === verifiedPayment.id) {
      return NextResponse.json({
        received: true,
        updated: false,
        idempotent: true,
        paymentId: verifiedPayment.id,
      });
    }

    const currentExpiresAt =
      currentProfile && typeof currentProfile.plan_expires_at === 'string'
        ? currentProfile.plan_expires_at
        : null;
    const nextRole =
      currentProfile &&
      (currentProfile.role === 'dono' ||
        currentProfile.role === 'admin' ||
        currentProfile.role === 'moderator')
        ? currentProfile.role
        : 'premium';
    const nextExpiresAt = computeNextExpirationIso(currentExpiresAt, parsedRef.planId);

    const { error: updateError } = await adminSupabase
      .from('profiles')
      .update({
        role: nextRole,
        plan_expires_at: nextExpiresAt,
        payment_provider: 'mercadopago',
        subscription_id: verifiedPayment.id,
      })
      .eq('id', parsedRef.userId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      received: true,
      updated: true,
      userId: parsedRef.userId,
      planId: parsedRef.planId,
      role: nextRole,
      planExpiresAt: nextExpiresAt,
      paymentId: verifiedPayment.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao validar pagamento no Mercado Pago.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
