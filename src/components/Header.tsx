'use client';
/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from 'react';
import { formatSilver } from '@/lib/formatters';
import type { AuthModalTab } from '@/types/auth';

export interface HeaderProps {
  activeItemCount: number;
  onOpenItemManager: () => void;
  overlaySlot: ReactNode;
  isAuthenticated: boolean;
  isPro: boolean;
  authLoading?: boolean;
  userDisplayName: string | null;
  onOpenAuth: (tab: AuthModalTab) => void;
  onOpenPricing: () => void;
  onSignOut: () => void;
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
      className="mx-6 flex h-24 max-w-xl flex-1 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/60 text-xs text-[#94A3B8]"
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
 * Cabeçalho fixo desktop (min-h-[132px]) com marca, banner central, ferramentas e conta Free/PRO.
 */
export function Header({
  activeItemCount,
  onOpenItemManager,
  overlaySlot,
  isAuthenticated,
  isPro,
  authLoading = false,
  userDisplayName,
  onOpenAuth,
  onOpenPricing,
  onSignOut,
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
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-8 w-8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3L4 9l8 12 8-12-8-6z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h16M12 3v18" />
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

      <div className="flex shrink-0 items-center justify-end gap-2.5">
        <button
          id="btn-manage-active-items"
          type="button"
          onClick={isPro ? onOpenItemManager : onOpenPricing}
          title={isPro ? 'Gerenciar catálogo de itens ativos' : 'Recurso exclusivo do plano PRO'}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-[#F59E0B]/50 bg-[#0B0F19] px-3.5 text-xs font-semibold text-[#F59E0B] transition-colors hover:bg-[#1E293B]"
        >
          <span>Gerenciar Itens Ativos</span>
          <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
            {formatSilver(activeItemCount)}
          </span>
          {!isPro && (
            <span className="rounded border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#F59E0B]">
              PRO
            </span>
          )}
        </button>

        {overlaySlot}

        <div aria-hidden="true" className="mx-1 h-8 w-px bg-[#1F2937]" />

        {authLoading ? (
          <div className="h-10 w-36 animate-pulse rounded-md border border-[#1F2937] bg-[#0B0F19]" />
        ) : !isAuthenticated ? (
          <div className="flex items-center gap-2">
            <button
              id="btn-header-login"
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex h-10 items-center rounded-md border border-[#1F2937] bg-[#0B0F19] px-3.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#1E293B]"
            >
              Entrar
            </button>
            <button
              id="btn-header-signup"
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="inline-flex h-10 items-center rounded-md bg-[#F59E0B] px-3.5 text-xs font-bold text-[#0B0F19] transition-opacity hover:opacity-90"
            >
              Criar Conta
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex h-10 items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs">
              <span className="max-w-[136px] truncate font-medium text-[#F8FAFC]">
                {userDisplayName ?? 'Conta'}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
                  isPro
                    ? 'border border-[#F59E0B]/50 bg-[#F59E0B]/20 text-[#F59E0B]'
                    : 'border border-[#1F2937] bg-[#111827] text-[#94A3B8]'
                }`}
              >
                {isPro ? 'PRO' : 'GRÁTIS'}
              </span>
            </div>

            {!isPro && (
              <button
                id="btn-header-upgrade-pro"
                type="button"
                onClick={onOpenPricing}
                className="inline-flex h-10 items-center rounded-md bg-[#F59E0B] px-3 text-xs font-bold text-[#0B0F19] transition-opacity hover:opacity-90"
              >
                Seja PRO
              </button>
            )}

            <button
              id="btn-header-signout"
              type="button"
              onClick={onSignOut}
              className="inline-flex h-10 items-center rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F8FAFC]"
            >
              Sair
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
