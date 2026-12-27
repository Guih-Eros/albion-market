import type { QuoteAlertLevel } from '@/types/market';

const MINUTE_IN_MS = 60 * 1000;
const HOUR_IN_MS = 60 * MINUTE_IN_MS;
const DAY_IN_MS = 24 * HOUR_IN_MS;

const FRESH_MAX_AGE_MS = 24 * HOUR_IN_MS;
const STALE_MIN_AGE_MS = 48 * HOUR_IN_MS;

export interface QuoteAgeVisualStyle {
  dot: string;
  text: string;
  hex: string;
}

/**
 * Estilos visuais centralizados da idade da cotação:
 * - `fresh` (<= 24h): Verde (`#10B981`)
 * - `warning` (> 24h e < 48h): Laranja (`#F97316`)
 * - `stale` (>= 48h ou sem data): Vermelho (`#EF4444`)
 */
export const QUOTE_AGE_STYLES: Record<QuoteAlertLevel, QuoteAgeVisualStyle> = {
  fresh: { dot: 'bg-[#10B981]', text: 'text-[#10B981]', hex: '#10B981' },
  warning: { dot: 'bg-[#F97316]', text: 'text-[#F97316]', hex: '#F97316' },
  stale: { dot: 'bg-[#EF4444]', text: 'text-[#EF4444]', hex: '#EF4444' },
};

const silverFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * Normaliza uma string de data vinda da API AODP ou do Supabase para timestamp UTC em ms.
 * Ignora datas sentinela `0001-01-01` retornando `null`.
 */
export function parseUtcTimestamp(isoUtc: string | null | undefined): number | null {
  if (!isoUtc) return null;

  const trimmed = isoUtc.trim();
  if (!trimmed || trimmed.startsWith('0001-01-01')) {
    return null;
  }

  const hasExplicitTimezone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const normalizedIso = hasExplicitTimezone ? trimmed : `${trimmed}Z`;
  const timestampMs = Date.parse(normalizedIso);

  return Number.isNaN(timestampMs) ? null : timestampMs;
}

/**
 * Formata um valor inteiro de prata no padrão brasileiro (ex.: `1.250.400`).
 * Valores nulos ou inválidos retornam `'—'`.
 */
export function formatSilver(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  const rounded = Math.round(value);
  return silverFormatter.format(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Formata um lucro em prata exibindo sinal explícito `+` para ganhos (ex.: `+1.250.400`).
 */
export function formatProfitSilver(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  const rounded = Math.round(value);
  if (rounded > 0) {
    return `+${silverFormatter.format(rounded)}`;
  }

  return silverFormatter.format(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Formata uma margem percentual com sinal explícito e 1 casa decimal (ex.: `+24,5%`).
 * Espera valor na escala percentual (ex.: `24.5` para `24,5%`).
 */
export function formatMarginPercent(marginPercent: number | null | undefined): string {
  if (
    marginPercent === null ||
    marginPercent === undefined ||
    !Number.isFinite(marginPercent)
  ) {
    return '—';
  }

  const roundedToTenth = Math.round(marginPercent * 10) / 10;
  const formattedAbs = percentFormatter.format(Math.abs(roundedToTenth));

  if (roundedToTenth > 0) {
    return `+${formattedAbs}%`;
  }
  if (roundedToTenth < 0) {
    return `-${formattedAbs}%`;
  }
  return `0,0%`;
}

/**
 * Formata tempo relativo em português a partir de um timestamp ISO UTC
 * (ex.: `há 12 min`, `há 3 h`, `há 2 d`).
 */
export function formatRelativeTime(
  isoUtc: string | null | undefined,
  nowMs: number = Date.now()
): string {
  const timestampMs = parseUtcTimestamp(isoUtc);
  if (timestampMs === null) {
    return 'sem dados';
  }

  const elapsedMs = Math.max(0, nowMs - timestampMs);
  if (elapsedMs < MINUTE_IN_MS) {
    return 'agora';
  }

  const elapsedMinutes = Math.floor(elapsedMs / MINUTE_IN_MS);
  if (elapsedMinutes < 60) {
    return `há ${elapsedMinutes} min`;
  }

  const elapsedHours = Math.floor(elapsedMs / HOUR_IN_MS);
  if (elapsedHours < 24) {
    return `há ${elapsedHours} h`;
  }

  const elapsedDays = Math.floor(elapsedMs / DAY_IN_MS);
  return `há ${elapsedDays} d`;
}

/**
 * Determina o nível de alerta da cotação com base na idade do registro UTC:
 * - `fresh`: até 1 dia (`<= 24 horas`) -> Verde (`#10B981`)
 * - `warning`: mais de 1 dia e menos de 2 dias (`> 24h` e `< 48h`) -> Laranja (`#F97316`)
 * - `stale`: 2 dias ou mais (`>= 48 horas`) ou ausente/inválida -> Vermelho (`#EF4444`)
 */
export function getQuoteAlertLevel(
  isoUtc: string | null | undefined,
  nowMs: number = Date.now()
): QuoteAlertLevel {
  const timestampMs = parseUtcTimestamp(isoUtc);
  if (timestampMs === null) {
    return 'stale';
  }

  const elapsedMs = Math.max(0, nowMs - timestampMs);
  if (elapsedMs >= STALE_MIN_AGE_MS) {
    return 'stale';
  }
  if (elapsedMs > FRESH_MAX_AGE_MS) {
    return 'warning';
  }
  return 'fresh';
}

/** Retorna as classes visuais (`dot`, `text`, `hex`) para um nível de alerta ou data ISO UTC. */
export function getQuoteAgeStyle(
  levelOrIso: QuoteAlertLevel | string | null | undefined,
  nowMs?: number
): QuoteAgeVisualStyle {
  if (levelOrIso === 'fresh' || levelOrIso === 'warning' || levelOrIso === 'stale') {
    return QUOTE_AGE_STYLES[levelOrIso];
  }
  return QUOTE_AGE_STYLES[getQuoteAlertLevel(levelOrIso, nowMs)];
}
