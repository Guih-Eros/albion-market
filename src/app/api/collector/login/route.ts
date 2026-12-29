import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

interface LoginBody {
  identifier?: unknown;
  password?: unknown;
  refresh_token?: unknown;
}

/**
 * `POST /api/collector/login`
 * Autentica o Coletor CMD (por e-mail/usuário + senha ou refresh_token) sem expor chaves no executável.
 */
export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: 'Variáveis do Supabase não configuradas no servidor.' },
      { status: 500 }
    );
  }

  let body: LoginBody;
  try {
    body = (await req.json()) as LoginBody;
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Renovação automática de sessão via refresh_token
  const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';
  if (refreshToken) {
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session) {
      return NextResponse.json(
        { error: 'Sessão expirada. Faça login novamente.' },
        { status: 401 }
      );
    }
    return NextResponse.json(
      {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        email: data.user?.email ?? '',
        expires_at: data.session.expires_at ?? 0,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const rawIdentifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!rawIdentifier || !password) {
    return NextResponse.json(
      { error: 'Informe usuário/e-mail e senha.' },
      { status: 400 }
    );
  }

  let email = rawIdentifier;
  if (!rawIdentifier.includes('@')) {
    const { data: resolved, error: rpcErr } = await supabase.rpc('resolve_login_email', {
      p_identifier: rawIdentifier,
    });
    if (rpcErr || typeof resolved !== 'string' || !resolved.includes('@')) {
      return NextResponse.json(
        { error: 'Usuário ou senha inválidos.' },
        { status: 401 }
      );
    }
    email = resolved;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return NextResponse.json(
      { error: 'Usuário ou senha inválidos.' },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      email: data.user?.email ?? email,
      expires_at: data.session.expires_at ?? 0,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
