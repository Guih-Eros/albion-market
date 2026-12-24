'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react';
import { QUALITY_LABELS } from '@/types/market';

export interface CopyItemButtonProps {
  itemName: string;
  itemId?: string;
  tier?: number;
  enchantment?: number;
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
 * Copia texto para a área de transferência com fallback compatível com navegadores restritos.
 */
async function copyTextToClipboard(value: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Segue para fallback com elemento temporário
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

/**
 * Ícone oficial do Albion Online Render API com fallback textual (ex.: `T6.2`).
 */
function AlbionItemIcon({
  itemId,
  quality,
  tier,
  enchantment,
  name,
}: {
  itemId: string;
  quality: number;
  tier?: number;
  enchantment?: number;
  name: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#1F2937] bg-[#0B0F19] font-mono text-[11px] font-semibold text-[#94A3B8] tabular-nums">
        {tier !== undefined && enchantment !== undefined ? `T${tier}.${enchantment}` : 'ITEM'}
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
 * Célula completa da coluna `Item`:
 * - Ícone oficial do Albion (com fallback)
 * - Linha 1: Nome em português clicável + ícone de cópia + badge verde "Copiado!" por 1.5s
 * - Linha 2: Tier.Encantamento (ex.: T6.2) + badge de Qualidade nas cores padrão do Albion
 */
export function CopyItemButton({
  itemName,
  itemId,
  tier,
  enchantment,
  quality,
}: CopyItemButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(itemName);
    if (!ok) return;

    setCopied(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  const hasMetadata =
    tier !== undefined && enchantment !== undefined && quality !== undefined;
  const qualityStyle = QUALITY_BADGE_STYLES[quality ?? 1] ?? QUALITY_BADGE_STYLES[1];
  const qualityLabel = QUALITY_LABELS[quality ?? 1] ?? `Q${quality ?? 1}`;

  return (
    <div className="flex min-w-0 items-center gap-3">
      {itemId && (
        <AlbionItemIcon
          itemId={itemId}
          quality={quality ?? 1}
          tier={tier}
          enchantment={enchantment}
          name={itemName}
        />
      )}

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            title={`Clique para copiar "${itemName}"`}
            className="truncate text-left text-sm font-medium text-[#F8FAFC] transition-colors hover:text-[#F59E0B] focus:outline-none"
          >
            {itemName}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label={`Copiar nome ${itemName}`}
            title={`Copiar "${itemName}"`}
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
              T{tier}.{enchantment}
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
