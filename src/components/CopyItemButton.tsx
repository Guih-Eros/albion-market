'use client';

import { useEffect, useRef, useState } from 'react';

export interface CopyItemButtonProps {
  itemName: string;
  secondaryText?: string;
}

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
 * Exibe o nome do item clicável + botão compacto de cópia em 1 clique,
 * apresentando o badge verde "Copiado!" por 1.5s após copiar o nome exato.
 */
export function CopyItemButton({ itemName, secondaryText }: CopyItemButtonProps) {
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

  return (
    <div className="flex min-w-0 items-center gap-2">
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
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
            >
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

        {secondaryText && (
          <p className="mt-0.5 truncate font-mono text-[11px] text-[#94A3B8]">
            {secondaryText}
          </p>
        )}
      </div>
    </div>
  );
}
