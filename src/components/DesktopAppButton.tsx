'use client';

import { useEffect, useState } from 'react';

interface DesktopUpdateState {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  downloading: boolean;
  error: string | null;
}

interface SilverMakerDesktopBridge {
  isDesktopApp: boolean;
  getUpdateState: () => Promise<DesktopUpdateState | null>;
  checkUpdate: () => Promise<DesktopUpdateState | null>;
  installUpdate: () => Promise<{ ok: boolean; error?: string | null }>;
  onUpdateState: (cb: (state: DesktopUpdateState) => void) => () => void;
}

type WindowWithDesktop = Window & {
  silvermakerDesktopApp?: SilverMakerDesktopBridge;
};

/**
 * Botão inteligente no cabeçalho:
 * - No navegador: exibe `Baixar App` (download do `SilverMaker-Windows.exe`).
 * - Dentro do App Desktop: oculta `Baixar App` e só exibe `Atualizar App` quando existir atualização pendente.
 */
export function DesktopAppButton() {
  const [isDesktop, setIsDesktop] = useState(false);
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);

  useEffect(() => {
    const bridge = (window as WindowWithDesktop).silvermakerDesktopApp;
    if (!bridge?.isDesktopApp) return;

    let active = true;
    const unsub = bridge.onUpdateState((next) => {
      if (active) setUpdateState(next);
    });

    bridge
      .getUpdateState()
      .then((initial) => {
        if (!active) return;
        setIsDesktop(true);
        if (initial) setUpdateState(initial);
      })
      .catch(() => {
        if (active) setIsDesktop(true);
      });

    return () => {
      active = false;
      unsub?.();
    };
  }, []);

  if (isDesktop) {
    if (!updateState?.hasUpdate) return null;
    const handleInstall = () => {
      const bridge = (window as WindowWithDesktop).silvermakerDesktopApp;
      if (bridge) void bridge.installUpdate();
    };

    return (
      <button
        id="btn-update-desktop-app"
        type="button"
        disabled={updateState.downloading}
        onClick={handleInstall}
        title={`Nova versão v${updateState.latestVersion} disponível (atual v${updateState.currentVersion})`}
        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-3 text-xs font-bold text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/25 disabled:opacity-60"
      >
        <span>{updateState.downloading ? 'Atualizando...' : `↻ Atualizar App (v${updateState.latestVersion})`}</span>
      </button>
    );
  }

  return (
    <a
      id="btn-download-desktop-app"
      href="/api/download/collector"
      download="SilverMaker-Coletor-Windows.zip"
      title="Baixar SilverMaker Coletor CMD para Windows (.zip)"
      className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#10B981]/45 bg-[#10B981]/10 px-3 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981]/20"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16" />
      </svg>
      <span>Baixar Coletor</span>
    </a>
  );
}
