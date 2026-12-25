import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createMercadoPagoCardPreference, createMercadoPagoPixPayment } from '@/lib/mercadoPago';
import { isOwner } from '@/types/auth';
import {
  BILLING_PLANS,
  isValidBillingPlanId,
  isValidPaymentMethod,
  type CheckoutSessionRequest,
  type CheckoutSessionResponse,
} from '@/types/billing';

/** Extrai o Bearer JWT do cabeçalho `Authorization` enviado pelo CheckoutModal. */
function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * `POST /api/checkout`
 * Valida o usuário autenticado no Supabase e gera cobrança real no Mercado Pago:
 * - `pix`: `POST https://api.mercadopago.com/v1/payments` (`qr_code` + `qr_code_base64`)
 * - `credit_card`: `POST https://api.mercadopago.com/checkout/preferences` (`init_point`)
 */
export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json({ error: 'Variáveis do Supabase não configuradas no servidor.' }, { status: 500 });
  }

  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return NextResponse.json({ error: 'Token de autenticação ausente. Faça login para assinar o Premium.' }, { status: 401 });
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: 'Sessão inválida ou expirada. Entre novamente na sua conta.' }, { status: 401 });
  }

  let body: Partial<CheckoutSessionRequest>;
  try {
    body = (await req.json()) as Partial<CheckoutSessionRequest>;
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  if (!isValidBillingPlanId(body.planId) || !isValidPaymentMethod(body.paymentMethod)) {
    return NextResponse.json({ error: 'Plano ou forma de pagamento inválidos.' }, { status: 400 });
  }

  const plan = BILLING_PLANS[body.planId];
  const expiresAtIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  if (isOwner({ email: authData.user.email, username: authData.user.user_metadata?.username as string | undefined, role: authData.user.user_metadata?.role as string | undefined })) {
    return NextResponse.json({
      checkoutId: 'owner_full_access',
      provider: 'sandbox',
      planId: plan.id,
      paymentMethod: body.paymentMethod,
      amountCents: 0,
      durationDays: plan.durationDays,
      status: 'approved',
      pixCopyPaste: null,
      pixQrCodeBase64: null,
      checkoutUrl: null,
      expiresAtIso,
      message: 'Conta Dono já possui acesso total vitalício.',
    } satisfies CheckoutSessionResponse);
  }

  if (body.simulateSandboxApproval && process.env.NEXT_PUBLIC_PAYMENT_SANDBOX === 'true' && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    const adminClient = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const newExpiration = new Date(Date.now() + plan.durationDays * 86_400_000).toISOString();
    const sandboxSubId = `sandbox_${crypto.randomUUID().slice(0, 12)}`;

    await adminClient
      .from('profiles')
      .update({ role: 'premium', plan_expires_at: newExpiration, payment_provider: 'sandbox', subscription_id: sandboxSubId })
      .eq('id', authData.user.id)
      .in('role', ['free', 'premium']);

    return NextResponse.json({
      checkoutId: sandboxSubId,
      provider: 'sandbox',
      planId: plan.id,
      paymentMethod: body.paymentMethod,
      amountCents: plan.priceCents,
      durationDays: plan.durationDays,
      status: 'approved',
      pixCopyPaste: null,
      pixQrCodeBase64: null,
      checkoutUrl: null,
      expiresAtIso,
      message: 'Assinatura SilverMaker Premium ativada em modo Sandbox!',
    } satisfies CheckoutSessionResponse);
  }

  const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!mpAccessToken) {
    return NextResponse.json({ error: 'MERCADOPAGO_ACCESS_TOKEN não configurado no servidor.' }, { status: 500 });
  }

  const payerEmail = authData.user.email ?? 'cliente@silvermaker.com.br';
  const rawMetaName = authData.user.user_metadata?.full_name;
  const payerName = typeof rawMetaName === 'string' && rawMetaName.trim() ? rawMetaName.trim() : 'Mercador';

  try {
    if (body.paymentMethod === 'pix') {
      const pix = await createMercadoPagoPixPayment({
        accessToken: mpAccessToken, plan, userId: authData.user.id,
        payerEmail, payerName, payerCpf: body.payerDocument, expiresAtIso,
      });

      return NextResponse.json({
        checkoutId: pix.paymentId,
        provider: 'mercadopago',
        planId: plan.id,
        paymentMethod: 'pix',
        amountCents: plan.priceCents,
        durationDays: plan.durationDays,
        status: pix.status,
        pixCopyPaste: pix.qrCode,
        pixQrCodeBase64: pix.qrCodeBase64,
        checkoutUrl: pix.ticketUrl,
        expiresAtIso,
        message: 'Escaneie o QR Code ou copie o código Pix. Seu acesso Premium libera automaticamente após o pagamento.',
      } satisfies CheckoutSessionResponse);
    }

    const cardPref = await createMercadoPagoCardPreference({
      accessToken: mpAccessToken, plan, userId: authData.user.id, payerEmail,
    });

    return NextResponse.json({
      checkoutId: cardPref.preferenceId,
      provider: 'mercadopago',
      planId: plan.id,
      paymentMethod: 'credit_card',
      amountCents: plan.priceCents,
      durationDays: plan.durationDays,
      status: 'pending',
      pixCopyPaste: null,
      pixQrCodeBase64: null,
      checkoutUrl: cardPref.initPoint,
      expiresAtIso,
      message: 'Conclua o pagamento com Cartão na janela segura do Mercado Pago. Esta tela detectará a aprovação automaticamente.',
    } satisfies CheckoutSessionResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha ao comunicar com o Mercado Pago.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
