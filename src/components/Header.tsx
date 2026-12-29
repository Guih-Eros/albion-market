'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ROLE_BADGES, isMasterAdmin, isOwner, isStaff, type AuthModalTab, type UserRole } from '@/types/auth';

export interface HeaderProps {
  navSlot?: ReactNode;
  toolsSlot: ReactNode;
  isAuthenticated: boolean;
  role: UserRole;
  isOwnerUser: boolean;
  hasFullAccess: boolean;
  maintenanceMode?: boolean;
  authLoading?: boolean;
  userDisplayName: string | null;
  onOpenAuth: (tab: AuthModalTab) => void;
  onOpenPricing: () => void;
  onOpenStaffPanel: () => void;
  onSignOut: () => void;
  bannerImageSrc?: string;
  bannerImageAlt?: string;
}

const BASE_NAV_ITEMS = [
  { href: '/', label: 'Início' },
  { href: '/ofertas', label: 'Ofertas' },
  { href: '/tabela', label: 'Tabela' },
] as const;

const OWNER_PLANOS_ITEM = { href: '/planos', label: 'Planos' } as const;

/** Abas principais de navegação; exibe `Planos` apenas para a conta Dono/Admin. */
function HeaderMainNav({ showOwnerPlans }: { showOwnerPlans: boolean }) {
  const pathname = usePathname();
  const items = showOwnerPlans ? [...BASE_NAV_ITEMS, OWNER_PLANOS_ITEM] : BASE_NAV_ITEMS;

  return (
    <nav aria-label="Navegação principal" className="ml-6 flex shrink-0 items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-1">
      {items.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${active ? 'bg-[#F59E0B]/15 text-[#F59E0B]' : 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]'}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Slot central do cabeçalho estruturado para futura imagem promocional ou aviso. */
function HeaderBannerSlot({ imageSrc, imageAlt }: { imageSrc?: string; imageAlt?: string }) {
  return (
    <div
      id="silvermaker-header-banner"
      aria-label="Espaço reservado para banner"
      className="mx-5 flex h-24 max-w-lg flex-1 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#1F2937] bg-[#0B0F19]/60 text-xs text-[#94A3B8]"
    >
      {imageSrc ? (
        <img src={imageSrc} alt={imageAlt ?? 'SilverMaker Banner'} className="h-full w-full object-cover" />
      ) : (
        <div className="flex flex-col items-center gap-1 px-4 text-center">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#94A3B8]/80">Espaço para Banner</span>
          <span className="text-[11px] text-[#94A3B8]/60">SilverMaker • Área reservada para imagem promocional ou aviso</span>
        </div>
      )}
    </div>
  );
}

/**
 * Cabeçalho fixo desktop (`min-h-[132px]`) exibindo marca, Servidor Americas, abas de navegação
 * (com `Planos` exclusivo para Dono/Admin), banner central, ferramentas e badge de cargo.
 */
export function Header({
  navSlot,
  toolsSlot,
  isAuthenticated,
  role,
  isOwnerUser,
  hasFullAccess,
  maintenanceMode = false,
  authLoading = false,
  userDisplayName,
  onOpenAuth,
  onOpenPricing,
  onOpenStaffPanel,
  onSignOut,
  bannerImageSrc,
  bannerImageAlt,
}: HeaderProps) {
  const effectiveRole: UserRole = isOwnerUser && role !== 'admin' ? 'dono' : role;
  const badge = ROLE_BADGES[effectiveRole];
  const canSeeOwnerPlans = !authLoading && (isOwnerUser || isOwner({ role: effectiveRole }));
  const staffMember = isOwnerUser || isStaff(effectiveRole);
  const masterAdmin = isOwnerUser || isMasterAdmin(effectiveRole);
  const showUpgradeButton = !isOwnerUser && !hasFullAccess && effectiveRole === 'free';

  return (
    <header
      id="silvermaker-top-header"
      className="fixed inset-x-0 top-0 z-40 flex min-h-[132px] w-full min-w-[1120px] items-center justify-between border-b border-[#1F2937] bg-[#111827] px-6"
    >
      <div className="flex shrink-0 flex-col items-start justify-center gap-2.5">
        <div className="flex items-center justify-start gap-3.5">
          <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F19] text-[#F59E0B]">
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
        <div className="flex items-center gap-2">
          <div id="badge-server-americas" className="inline-flex items-center gap-2 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            <span>Servidor Americas</span>
          </div>
          {maintenanceMode && staffMember && (
            <span className="rounded-md border border-[#F97316]/50 bg-[#F97316]/15 px-2 py-1 text-[11px] font-bold text-[#F97316]">
              Manutenção Ativa
            </span>
          )}
        </div>
      </div>

      {navSlot ?? <HeaderMainNav showOwnerPlans={canSeeOwnerPlans} />}

      <HeaderBannerSlot imageSrc={bannerImageSrc} imageAlt={bannerImageAlt} />

      <div className="flex shrink-0 items-center justify-end gap-2">
        <a
          id="btn-download-desktop-app"
          href="/api/download/desktop"
          title="Baixar SilverMaker Desktop para Windows (.exe)"
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#10B981]/45 bg-[#10B981]/10 px-3 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981]/20"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16" />
          </svg>
          <span>Baixar App</span>
        </a>
        {toolsSlot}
        <div aria-hidden="true" className="mx-1 h-8 w-px bg-[#1F2937]" />
        {authLoading ? (
          <div className="h-10 w-36 animate-pulse rounded-md border border-[#1F2937] bg-[#0B0F19]" />
        ) : !isAuthenticated ? (
          <div className="flex items-center gap-2">
            <button id="btn-header-login" type="button" onClick={() => onOpenAuth('login')} className="inline-flex h-10 items-center rounded-md border border-[#1F2937] bg-[#0B0F19] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:bg-[#1E293B]">
              Entrar
            </button>
            <button id="btn-header-signup" type="button" onClick={() => onOpenAuth('signup')} className="inline-flex h-10 items-center rounded-md bg-[#F59E0B] px-3.5 text-xs font-bold text-[#0B0F19] hover:opacity-90">
              Criar Conta
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex h-10 items-center gap-2 rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs">
              <span className="max-w-[128px] truncate font-medium text-[#F8FAFC]">{userDisplayName ?? 'Conta'}</span>
              <span className={`rounded px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${badge.className}`}>{badge.label}</span>
            </div>
            {staffMember && (
              <button
                id="btn-open-staff-panel"
                type="button"
                onClick={onOpenStaffPanel}
                className={`inline-flex h-10 items-center rounded-md border px-3 text-xs font-bold transition-colors ${
                  masterAdmin
                    ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#F59E0B] hover:bg-[#F59E0B]/25'
                    : 'border-purple-500/50 bg-purple-500/15 text-purple-300 hover:bg-purple-500/25'
                }`}
              >
                {effectiveRole === 'dono' ? 'Painel Dono' : masterAdmin ? 'Painel Admin' : 'Painel Mod'}
              </button>
            )}
            {showUpgradeButton && (
              <button id="btn-header-subscribe-premium" type="button" onClick={onOpenPricing} className="inline-flex h-10 items-center rounded-md bg-[#F59E0B] px-3 text-xs font-bold text-[#0B0F19] hover:opacity-90">
                Assinar Premium
              </button>
            )}
            <button id="btn-header-signout" type="button" onClick={onSignOut} className="inline-flex h-10 items-center rounded-md border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC]">
              Sair
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
