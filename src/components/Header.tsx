'use client';
/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from 'react';
import { formatSilver } from '@/lib/formatters';

export interface HeaderProps {
  activeItemCount: number;
  onOpenItemManager: () => void;
  overlaySlot: ReactNode;
  bannerImageSrc?: string;
  bannerImageAlt?: string;
}

/**
 * Área central do cabeçalho estruturada como slot reutilizável para futura imagem/banner.
 */
function HeaderBannerSlot({
  imageSrc,
  imageAlt,
}: {
  imageSrc?: string;
  imageAlt?: string;
}) {
  return (
    <div
      id="silvermaker-header-banner"
      aria-label="Espaço reservado para banner"
      className="flex-1 max-w-2xl mx-8 h-24 rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/60 flex items-center justify-center text-xs text-[#94A3B8] overflow-hidden"
    >
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={imageAlt ?? 'SilverMaker Banner'}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-1 px-4 text-center">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#94A3B8]/80">
            Espaço para Banner
          </span>
          <span className="text-[11px] text-[#94A3B8]/60">
            SilverMaker • Área reservada para imagem promocional ou aviso
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Cabeçalho fixo desktop de altura dobrada (min-h-[132px]) exibindo:
 * - Marca à esquerda (logo + SILVER / MAKER em duas linhas + badge verde Servidor Americas)
 * - Slot de banner central
 * - Ações de gerenciamento e overlay à direita
 */
export function Header({
  activeItemCount,
  onOpenItemManager,
  overlaySlot,
  bannerImageSrc,
  bannerImageAlt,
}: HeaderProps) {
  return (
    <header
      id="silvermaker-top-header"
      className="fixed inset-x-0 top-0 z-40 flex min-h-[132px] w-full min-w-[1120px] items-center justify-between border-b border-[#1F2937] bg-[#111827] px-6"
    >
      <div className="flex shrink-0 flex-col items-start justify-center gap-2.5">
        <div className="flex items-center justify-start gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-8 w-8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3L4 9l8 12 8-12-8-6z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 9h16M12 3v18"
              />
            </svg>
          </div>

          <div className="flex flex-col text-3xl font-extrabold leading-none tracking-tight">
            <span className="text-[#F8FAFC]">SILVER</span>
            <span className="text-[#F59E0B]">MAKER</span>
          </div>
        </div>

        <div
          id="badge-server-americas"
          className="inline-flex items-center gap-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 py-1 text-xs font-semibold text-[#10B981]"
        >
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          <span>Servidor Americas</span>
        </div>
      </div>

      <HeaderBannerSlot imageSrc={bannerImageSrc} imageAlt={bannerImageAlt} />

      <div className="flex shrink-0 items-center justify-end gap-3">
        <button
          id="btn-manage-active-items"
          type="button"
          onClick={onOpenItemManager}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-[#F59E0B]/50 bg-[#0B0F19] px-4 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#1E293B]"
        >
          <span>Gerenciar Itens Ativos</span>
          <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
            {formatSilver(activeItemCount)}
          </span>
        </button>

        {overlaySlot}
      </div>
    </header>
  );
}
