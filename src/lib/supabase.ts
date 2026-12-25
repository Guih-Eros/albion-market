import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CatalogCountSummary, PublicDatabase } from '@/types/market';

const PLACEHOLDER_URL = 'https://placeholder.supabase.co';
const PLACEHOLDER_ANON_KEY = 'placeholder-anon-key';

const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const rawSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

/**
 * Verifica se as variáveis públicas do Supabase estão preenchidas com valores reais
 * (desconsiderando strings vazias ou valores de exemplo do `.env.local.example`).
 */
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? rawSupabaseUrl;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? rawSupabaseAnonKey;

  if (!url || !key) {
    return false;
  }

  if (
    url.includes('seu-projeto.supabase.co') ||
    url === PLACEHOLDER_URL ||
    key === 'sua-chave-anon-publica-do-supabase' ||
    key === PLACEHOLDER_ANON_KEY
  ) {
    return false;
  }

  return url.startsWith('https://') || url.startsWith('http://');
}

const isBrowserRuntime = typeof window !== 'undefined';

/**
 * Instância padrão do cliente Supabase para uso no front-end e Server Components.
 * No navegador, mantém sessão persistida e renovação automática de JWT para Supabase Auth.
 */
export const supabase: SupabaseClient<PublicDatabase> = createClient<PublicDatabase>(
  rawSupabaseUrl || PLACEHOLDER_URL,
  rawSupabaseAnonKey || PLACEHOLDER_ANON_KEY,
  {
    auth: {
      persistSession: isBrowserRuntime,
      autoRefreshToken: isBrowserRuntime,
      detectSessionInUrl: isBrowserRuntime,
    },
  }
);

let cachedRuntimeClient: SupabaseClient<PublicDatabase> | null = null;
let cachedRuntimeSignature = '';

/**
 * Cria ou retorna um cliente Supabase singleton utilizando as variáveis em runtime.
 */
export function getRuntimeSupabaseClient(): SupabaseClient<PublicDatabase> | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const runtimeUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const runtimeKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim();

  if (runtimeUrl === rawSupabaseUrl && runtimeKey === rawSupabaseAnonKey) {
    return supabase;
  }

  const signature = `${runtimeUrl}::${runtimeKey}`;
  if (cachedRuntimeClient && cachedRuntimeSignature === signature) {
    return cachedRuntimeClient;
  }

  cachedRuntimeSignature = signature;
  cachedRuntimeClient = createClient<PublicDatabase>(runtimeUrl, runtimeKey, {
    auth: {
      persistSession: isBrowserRuntime,
      autoRefreshToken: isBrowserRuntime,
      detectSessionInUrl: isBrowserRuntime,
    },
  });

  return cachedRuntimeClient;
}

/**
 * Consulta no Supabase a contagem exata de itens totais e ativos (`is_active = true`)
 * na tabela `items_catalog` sem trafegar linhas desnecessárias (`head: true`).
 */
export async function fetchCatalogCountSummary(): Promise<CatalogCountSummary> {
  const fetchedAtIso = new Date().toISOString();
  const client = getRuntimeSupabaseClient();

  if (!client) {
    return {
      totalItems: 0,
      activeItems: 0,
      inactiveItems: 0,
      isConfigured: false,
      fetchedAtIso,
      errorMessage:
        'Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não configuradas.',
    };
  }

  try {
    const [totalResult, activeResult] = await Promise.all([
      client.from('items_catalog').select('*', { count: 'exact', head: true }),
      client
        .from('items_catalog')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true)
        .eq('is_hidden', false),
    ]);

    if (totalResult.error) {
      throw new Error(totalResult.error.message);
    }
    if (activeResult.error) {
      throw new Error(activeResult.error.message);
    }

    const totalItems = totalResult.count ?? 0;
    const activeItems = activeResult.count ?? 0;

    return {
      totalItems,
      activeItems,
      inactiveItems: Math.max(0, totalItems - activeItems),
      isConfigured: true,
      fetchedAtIso,
      errorMessage: null,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha inesperada ao consultar items_catalog.';

    return {
      totalItems: 0,
      activeItems: 0,
      inactiveItems: 0,
      isConfigured: true,
      fetchedAtIso,
      errorMessage: message,
    };
  }
}
