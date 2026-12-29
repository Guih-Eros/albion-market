const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const LATEST_MANIFEST_URL =
  'https://github.com/Guih-Eros/albion-market/releases/latest/download/latest.json';
const FALLBACK_EXE_URL =
  'https://github.com/Guih-Eros/albion-market/releases/latest/download/SilverMaker-Windows.exe';

function compareSemver(remote, current) {
  const r = String(remote || '0.0.0').replace(/^v/, '').split('.').map(Number);
  const c = String(current || '0.0.0').replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (r[i] || 0) - (c[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Verificador e instalador de atualizações do SilverMaker Desktop (Windows portable .exe).
 * Só marca `hasUpdate: true` quando `latest.json` da Release tiver versão maior que `currentVersion`.
 */
function createDesktopUpdater({ app, onStateChange }) {
  const state = {
    currentVersion: app.getVersion(),
    latestVersion: app.getVersion(),
    hasUpdate: false,
    downloading: false,
    error: null,
    downloadUrl: FALLBACK_EXE_URL,
  };

  const emit = () => onStateChange?.({ ...state });

  const checkForUpdates = async () => {
    try {
      const res = await fetch(`${LATEST_MANIFEST_URL}?t=${Date.now()}`, {
        headers: { 'User-Agent': 'SilverMaker-Desktop-Updater' },
      });
      if (!res.ok) return { ...state };
      const manifest = await res.json();
      const remoteVersion = typeof manifest.version === 'string' ? manifest.version.trim() : '';
      if (remoteVersion) {
        state.latestVersion = remoteVersion;
        state.hasUpdate = compareSemver(remoteVersion, state.currentVersion) > 0;
        if (typeof manifest.downloadUrl === 'string' && manifest.downloadUrl.startsWith('https://')) {
          state.downloadUrl = manifest.downloadUrl;
        }
        state.error = null;
        emit();
      }
    } catch {
      /* checagem silenciosa */
    }
    return { ...state };
  };

  const installUpdate = async () => {
    if (!state.hasUpdate || state.downloading) return { ok: false, error: 'Nenhuma atualização pendente.' };
    if (process.platform !== 'win32') return { ok: false, error: 'Atualização automática disponível apenas no Windows.' };

    state.downloading = true;
    state.error = null;
    emit();

    try {
      const res = await fetch(state.downloadUrl, {
        headers: { 'User-Agent': 'SilverMaker-Desktop-Updater' },
      });
      if (!res.ok) throw new Error(`Falha ao baixar atualização (HTTP ${res.status}).`);

      const bytes = Buffer.from(await res.arrayBuffer());
      const tmpExe = path.join(os.tmpdir(), `SilverMaker-Update-${Date.now()}.exe`);
      fs.writeFileSync(tmpExe, bytes);

      const targetExe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
      const scriptPath = path.join(os.tmpdir(), `silvermaker-updater-${Date.now()}.cmd`);
      const bat = [
        '@echo off',
        'timeout /t 2 /nobreak > nul',
        `move /Y "${tmpExe}" "${targetExe}" > nul`,
        `start "" "${targetExe}"`,
        'del "%~f0"',
      ].join('\r\n');
      fs.writeFileSync(scriptPath, bat, 'utf8');

      const child = spawn('cmd.exe', ['/c', scriptPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      app.quit();
      return { ok: true, error: null };
    } catch (err) {
      state.downloading = false;
      state.error = err instanceof Error ? err.message : 'Erro ao instalar atualização.';
      emit();
      return { ok: false, error: state.error };
    }
  };

  return {
    getState: () => ({ ...state }),
    checkForUpdates,
    installUpdate,
  };
}

module.exports = { createDesktopUpdater };
