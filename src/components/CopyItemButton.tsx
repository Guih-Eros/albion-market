'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { QUALITY_LABELS } from '@/types/market';

export interface CopyItemButtonProps {
  itemName: string;
  enchantment?: number;
  itemId?: string;
  tier?: number;
  quality?: number;
}

const QUALITY_BADGE_STYLES: Record<number, string> = {
  1: 'border-[#9CA3AF]/35 bg-[#9CA3AF]/10 text-[#9CA3AF]',
  2: 'border-[#60A5FA]/35 bg-[#60A5FA]/10 text-[#60A5FA]',
  3: 'border-[#A78BFA]/35 bg-[#A78BFA]/10 text-[#A78BFA]',
  4: 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]',
  5: 'border-[#F87171]/45 bg-[#F87171]/12 text-[#F87171]',
};

/**
 * Remove qualquer sufixo duplicado `@0..4` ou `.0..4` ao final do nome do item.
 */
export function sanitizeAlbionItemName(rawName: string): string {
  return rawName.trim().replace(/(?:\s*[@.][0-4])+\s*$/, '').trim();
}

/**
 * Monta o texto exato para busca no mercado do Albion Online (ex.: `Machado de Batalha Magistral .2`).
 */
export function buildAlbionMarketCopyText(rawName: string, enchantment: number = 0): string {
  const cleanName = sanitizeAlbionItemName(rawName);
  const safeEnchant =
    Number.isInteger(enchantment) && enchantment >= 0 && enchantment <= 4 ? enchantment : 0;
  return `${cleanName} .${safeEnchant}`;
}

/**
 * Copia texto para a área de transferência respeitando a janela ativa (principal ou PiP/Popup).
 */
async function copyTextToClipboard(value: string, ownerDoc?: Document | null): Promise<boolean> {
  const doc = ownerDoc ?? (typeof document !== 'undefined' ? document : null);
  const targetWin = doc?.defaultView ?? (typeof window !== 'undefined' ? window : null);

  try {
    if (targetWin?.navigator?.clipboard?.writeText) {
      await targetWin.navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* Tenta clipboard principal ou fallback DOM */ }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* Fallback com textarea no documento ativo */ }

  try {
    if (!doc) return false;
    const textarea = doc.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    doc.body.appendChild(textarea);
    textarea.select();
    const copied = doc.execCommand('copy');
    doc.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function AlbionItemIcon({ itemId, quality, tier, enchantment, name }: {
  itemId: string;
  quality: number;
  tier?: number;
  enchantment: number;
  name: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] font-mono text-[11px] font-semibold text-[#94A3B8] tabular-nums">
        {tier !== undefined ? `T${tier}.${enchantment}` : 'ITEM'}
      </div>
    );
  }

  return (
    <img
      src={`https://render.albiononline.com/v1/item/${encodeURIComponent(itemId)}.png?quality=${quality}&size=64`}
      alt={name}
      width={44}
      height={44}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-md border border-[#1F2937] bg-[#0B0F19] object-contain p-0.5"
    />
  );
}

/**
 * Exibe visualmente o nome limpo do item (com ícone opcional e linha `T{tier}.{enchantment}` + Qualidade)
 * e copia `${cleanName} .${enchantment}` (`.0` a `.4`) em 1 clique com badge verde `"Copiado!"` por 1.5s.
 */
export function CopyItemButton({
  itemName,
  enchantment = 0,
  itemId,
  tier,
  quality,
}: CopyItemButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const safeEnchant =
    Number.isInteger(enchantment) && enchantment >= 0 && enchantment <= 4 ? enchantment : 0;
  const cleanName = sanitizeAlbionItemName(itemName);
  const copyText = buildAlbionMarketCopyText(itemName, safeEnchant);
  const tooltipText = `Copiar "${copyText}"`;

  const handleCopy = async (event: MouseEvent<HTMLButtonElement>) => {
    const ok = await copyTextToClipboard(copyText, event.currentTarget.ownerDocument);
    if (!ok) return;

    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  };

  const hasMetadata = tier !== undefined && quality !== undefined;
  const qualityStyle = QUALITY_BADGE_STYLES[quality ?? 1] ?? QUALITY_BADGE_STYLES[1];
  const qualityLabel = QUALITY_LABELS[quality ?? 1] ?? `Q${quality ?? 1}`;

  return (
    <div className="flex min-w-0 items-center gap-3">
      {itemId && (
        <AlbionItemIcon
          itemId={itemId}
          quality={quality ?? 1}
          tier={tier}
          enchantment={safeEnchant}
          name={cleanName}
        />
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            title={tooltipText}
            className="truncate text-left text-sm font-medium text-[#F8FAFC] transition-colors hover:text-[#F59E0B] focus:outline-none"
          >
            {cleanName}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label={tooltipText}
            title={tooltipText}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#1F2937] bg-[#0B0F19] text-[#94A3B8] transition-colors hover:border-[#F59E0B]/60 hover:bg-[#1E293B] hover:text-[#F8FAFC]"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>

          {copied && (
            <span
              role="status"
              className="shrink-0 rounded border border-[#10B981]/40 bg-[#10B981]/15 px-2 py-0.5 text-[11px] font-semibold text-[#10B981]"
            >
              Copiado!
            </span>
          )}
        </div>

        {hasMetadata && (
          <div className="mt-1 flex items-center gap-2">
            <span className="inline-block rounded border border-[#1F2937] bg-[#0B0F19] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#F8FAFC] tabular-nums">
              T{tier}.{safeEnchant}
            </span>
            <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${qualityStyle}`}>
              {qualityLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
