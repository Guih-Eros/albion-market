import type { QuoteAlertLevel } from '@/types/market';

const MINUTE_IN_MS = 60 * 1000;
const HOUR_IN_MS = 60 * MINUTE_IN_MS;
const DAY_IN_MS = 24 * HOUR_IN_MS;

const WARNING_THRESHOLD_MS = 2 * HOUR_IN_MS;
const STALE_THRESHOLD_MS = 6 * HOUR_IN_MS;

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
 * - `fresh`: até 2 horas
 * - `warning`: > 2 horas e <= 6 horas (#F97316)
 * - `stale`: > 6 horas ou ausente/inválida (#EF4444)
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
  if (elapsedMs > STALE_THRESHOLD_MS) {
    return 'stale';
  }
  if (elapsedMs > WARNING_THRESHOLD_MS) {
    return 'warning';
  }
  return 'fresh';
}
