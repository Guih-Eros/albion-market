import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  BILLING_PLANS,
  isValidBillingPlanId,
  type BillingPlanId,
  type PaymentProvider,
  type PaymentWebhookPayload,
} from '@/types/billing';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Compara o segredo do webhook em tempo constante para evitar timing attacks. */
function verifyWebhookSecret(req: NextRequest, expectedSecret: string): boolean {
  const candidate =
    req.headers.get('x-webhook-secret')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    req.nextUrl.searchParams.get('secret')?.trim() ||
    '';

  if (!candidate || candidate.length !== expectedSecret.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(candidate), Buffer.from(expectedSecret));
}

/** Normaliza o provedor recebido na notificação do gateway. */
function normalizeProvider(raw: unknown): PaymentProvider {
  if (raw === 'mercadopago' || raw === 'stripe' || raw === 'sandbox') {
    return raw;
  }
  return 'mercadopago';
}

/**
 * Calcula a nova data `plan_expires_at` somando `+30 dias` ou `+90 dias`
 * a partir da maior data entre o instante atual e a expiração vigente do usuário.
 */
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

/**
 * `POST /api/webhooks/payment`
 * Recebe notificações autenticadas do gateway de pagamento (Mercado Pago / Stripe),
 * valida `PAYMENT_WEBHOOK_SECRET` e promove o usuário para `role = 'premium'` em `public.profiles`.
 */
export async function POST(req: NextRequest) {
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'PAYMENT_WEBHOOK_SECRET não configurado no servidor.' },
      { status: 500 }
    );
  }

  if (!verifyWebhookSecret(req, webhookSecret)) {
    return NextResponse.json(
      { error: 'Assinatura/segredo do webhook inválido.' },
      { status: 401 }
    );
  }

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY ou URL do Supabase ausente no servidor.' },
      { status: 500 }
    );
  }

  let payload: Partial<PaymentWebhookPayload>;
  try {
    payload = (await req.json()) as Partial<PaymentWebhookPayload>;
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const userId = typeof payload.userId === 'string' ? payload.userId.trim() : '';
  const subscriptionId =
    typeof payload.subscriptionId === 'string' && payload.subscriptionId.trim().length > 0
      ? payload.subscriptionId.trim()
      : typeof payload.checkoutId === 'string'
        ? payload.checkoutId.trim()
        : '';

  if (!userId || !isValidBillingPlanId(payload.planId) || !subscriptionId) {
    return NextResponse.json(
      { error: 'Campos obrigatórios ausentes: userId, planId ou subscriptionId.' },
      { status: 400 }
    );
  }

  if (payload.status !== 'approved') {
    return NextResponse.json({
      received: true,
      updated: false,
      status: payload.status ?? 'ignored',
    });
  }

  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: currentProfile } = await adminSupabase
    .from('profiles')
    .select('id, role, plan_expires_at')
    .eq('id', userId)
    .maybeSingle();

  const currentExpiresAt =
    currentProfile && typeof currentProfile.plan_expires_at === 'string'
      ? currentProfile.plan_expires_at
      : null;
  const currentRole =
    currentProfile &&
    (currentProfile.role === 'dono' ||
      currentProfile.role === 'admin' ||
      currentProfile.role === 'moderator')
      ? currentProfile.role
      : 'premium';

  const nextExpiresAt = computeNextExpirationIso(currentExpiresAt, payload.planId);
  const provider = normalizeProvider(payload.provider);

  const { error: updateError } = await adminSupabase
    .from('profiles')
    .update({
      role: currentRole,
      plan_expires_at: nextExpiresAt,
      payment_provider: provider,
      subscription_id: subscriptionId,
    })
    .eq('id', userId);

  if (updateError) {
    return NextResponse.json(
      { error: `Falha ao atualizar perfil Premium: ${updateError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    received: true,
    updated: true,
    userId,
    role: currentRole,
    planExpiresAt: nextExpiresAt,
    provider,
    subscriptionId,
  });
}
