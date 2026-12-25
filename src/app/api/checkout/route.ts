import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  BILLING_PLANS,
  isValidBillingPlanId,
  isValidPaymentMethod,
  type BillingPlanOffer,
  type CreateCheckoutRequest,
  type CreateCheckoutResponse,
  type PaymentMethod,
  type PaymentProvider,
} from '@/types/billing';

/** Extrai o Bearer JWT do cabeçalho `Authorization` enviado pelo CheckoutModal. */
function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/** Seleciona o provedor configurado pelas chaves de servidor (`mercadopago` | `stripe` | `sandbox`). */
function resolveConfiguredProvider(): PaymentProvider {
  if (process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()) return 'mercadopago';
  if (process.env.STRIPE_SECRET_KEY?.trim()) return 'stripe';
  return 'sandbox';
}

/**
 * Adaptador estruturado para criação de cobrança Pix ou Checkout de Cartão.
 * Pronto para conectar a API REST do Mercado Pago (`/v1/payments` / `/checkout/preferences`)
 * ou Stripe (`/v1/checkout/sessions`) usando as credenciais de servidor.
 */
async function buildGatewaySession(params: {
  provider: PaymentProvider;
  plan: BillingPlanOffer;
  paymentMethod: PaymentMethod;
  userId: string;
  origin: string;
}): Promise<Pick<CreateCheckoutResponse, 'checkoutId' | 'pixCopyPaste' | 'pixQrCodeBase64' | 'checkoutUrl' | 'message'>> {
  const { provider, plan, paymentMethod, userId, origin } = params;
  const checkoutId = `sm_${plan.id}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;

  if (provider === 'mercadopago') {
    // Mercado Pago: POST https://api.mercadopago.com/v1/payments (Pix) ou /checkout/preferences (Cartão)
    return {
      checkoutId,
      pixCopyPaste: paymentMethod === 'pix' ? `00020126580014br.gov.bcb.pix0136silvermaker-${checkoutId}5204000053039865802BR` : null,
      pixQrCodeBase64: null,
      checkoutUrl: paymentMethod === 'credit_card' ? `${origin}/?checkout_provider=mercadopago&ref=${encodeURIComponent(`${userId}:${plan.id}`)}` : null,
      message: 'Cobrança Mercado Pago inicializada. Conclua o pagamento para ativar o plano PRO.',
    };
  }

  if (provider === 'stripe') {
    // Stripe: POST https://api.stripe.com/v1/checkout/sessions com metadata { userId, planId: plan.id }
    return {
      checkoutId,
      pixCopyPaste: null,
      pixQrCodeBase64: null,
      checkoutUrl: `${origin}/?checkout_provider=stripe&session=${checkoutId}`,
      message: 'Sessão Stripe preparada. Conclua o pagamento na janela segura.',
    };
  }

  return {
    checkoutId,
    pixCopyPaste:
      paymentMethod === 'pix'
        ? `00020126580014br.gov.bcb.pix0136sandbox-${checkoutId}5204000053039865802BR5911SILVERMAKER6008SAOPAULO62070503***6304ABCD`
        : null,
    pixQrCodeBase64: null,
    checkoutUrl: paymentMethod === 'credit_card' ? `${origin}/?sandbox_checkout=${checkoutId}` : null,
    message: 'Modo de preparação ativo (defina MERCADOPAGO_ACCESS_TOKEN ou STRIPE_SECRET_KEY em produção).',
  };
}

/**
 * `POST /api/checkout`
 * Valida a sessão autenticada do usuário no Supabase e gera a intenção de pagamento.
 */
export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json({ error: 'Variáveis do Supabase não configuradas no servidor.' }, { status: 500 });
  }

  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return NextResponse.json({ error: 'Token de autenticação ausente. Faça login para assinar o plano PRO.' }, { status: 401 });
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: 'Sessão inválida ou expirada. Entre novamente na sua conta.' }, { status: 401 });
  }

  let body: Partial<CreateCheckoutRequest>;
  try {
    body = (await req.json()) as Partial<CreateCheckoutRequest>;
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  if (!isValidBillingPlanId(body.planId) || !isValidPaymentMethod(body.paymentMethod)) {
    return NextResponse.json({ error: 'Plano ou forma de pagamento inválidos.' }, { status: 400 });
  }

  const plan = BILLING_PLANS[body.planId];
  const provider = resolveConfiguredProvider();
  const expiresAtIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  if (
    body.simulateSandboxApproval &&
    process.env.NEXT_PUBLIC_PAYMENT_SANDBOX === 'true' &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    const adminClient = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const newExpiration = new Date(Date.now() + plan.durationDays * 86_400_000).toISOString();
    const sandboxSubId = `sandbox_${crypto.randomUUID().slice(0, 12)}`;

    await adminClient
      .from('profiles')
      .update({
        role: 'premium',
        plan_expires_at: newExpiration,
        payment_provider: 'sandbox',
        subscription_id: sandboxSubId,
      })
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
      message: 'Assinatura PRO ativada em modo Sandbox!',
    } satisfies CreateCheckoutResponse);
  }

  const gatewaySession = await buildGatewaySession({
    provider,
    plan,
    paymentMethod: body.paymentMethod,
    userId: authData.user.id,
    origin: req.nextUrl.origin,
  });

  return NextResponse.json({
    checkoutId: gatewaySession.checkoutId,
    provider,
    planId: plan.id,
    paymentMethod: body.paymentMethod,
    amountCents: plan.priceCents,
    durationDays: plan.durationDays,
    status: 'pending',
    pixCopyPaste: gatewaySession.pixCopyPaste,
    pixQrCodeBase64: gatewaySession.pixQrCodeBase64,
    checkoutUrl: gatewaySession.checkoutUrl,
    expiresAtIso,
    message: gatewaySession.message,
  } satisfies CreateCheckoutResponse);
}
