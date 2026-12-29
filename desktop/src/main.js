const path = require('node:path');
const { app, BrowserWindow, WebContentsView, desktopCapturer, ipcMain, session } = require('electron');
const { createMarketBridge } = require('./marketBridge');

const SITE_ORIGIN = process.env.SILVERMAKER_URL || 'https://silvermaker.com.br';
const START_URL = `${SITE_ORIGIN}/ofertas`;
const TOP_BAR_HEIGHT = 44;

let mainWindow = null;
let siteView = null;
let isAlwaysOnTop = false;
let bridge = null;

function broadcastStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('desktop:status-update', {
    alwaysOnTop: isAlwaysOnTop,
    bridge: bridge ? bridge.getStatus() : { running: false, totalSent: 0, port: 47821 },
  });
}

/** Lê o access_token JWT da sessão Supabase já logada pelo usuário na janela do SilverMaker. */
async function readSupabaseAccessToken() {
  if (!siteView || siteView.webContents.isDestroyed()) return null;
  try {
    return await siteView.webContents.executeJavaScript(`(() => {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
            const parsed = JSON.parse(localStorage.getItem(k) || '{}');
            if (parsed && typeof parsed.access_token === 'string') return parsed.access_token;
          }
        }
      } catch {}
      return null;
    })()`);
  } catch {
    return null;
  }
}

function layoutSiteView() {
  if (!mainWindow || !siteView) return;
  const [width, height] = mainWindow.getContentSize();
  siteView.setBounds({
    x: 0,
    y: TOP_BAR_HEIGHT,
    width,
    height: Math.max(0, height - TOP_BAR_HEIGHT),
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1140,
    minHeight: 680,
    title: 'SilverMaker Desktop — Americas',
    backgroundColor: '#0B0F19',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'shell.html'));

  siteView = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.contentView.addChildView(siteView);
  layoutSiteView();
  siteView.webContents.loadURL(START_URL);

  mainWindow.on('resize', layoutSiteView);
  mainWindow.on('closed', () => {
    mainWindow = null;
    siteView = null;
  });

  // Permite captura da janela do Albion direto pelo botão "Rastreio" dentro do App Desktop
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      const albion = sources.find((s) => s.name.toLowerCase().includes('albion'));
      callback({ video: albion || sources[0] });
    } catch {
      callback({});
    }
  });
}

app.whenReady().then(() => {
  bridge = createMarketBridge({
    getApiBaseUrl: () => SITE_ORIGIN,
    getAccessToken: readSupabaseAccessToken,
    onStatusChange: broadcastStatus,
  });
  bridge.start();

  ipcMain.handle('desktop:toggle-top', () => {
    if (!mainWindow) return false;
    isAlwaysOnTop = !isAlwaysOnTop;
    mainWindow.setAlwaysOnTop(isAlwaysOnTop, 'screen-saver');
    broadcastStatus();
    return isAlwaysOnTop;
  });

  ipcMain.handle('desktop:toggle-bridge', () => {
    if (!bridge) return false;
    if (bridge.getStatus().running) bridge.stop();
    else bridge.start();
    broadcastStatus();
    return bridge.getStatus().running;
  });

  ipcMain.handle('desktop:reload', () => {
    if (siteView) siteView.webContents.reload();
  });

  ipcMain.handle('desktop:status', () => ({
    alwaysOnTop: isAlwaysOnTop,
    bridge: bridge ? bridge.getStatus() : { running: false, totalSent: 0, port: 47821 },
  }));

  createWindow();
});

app.on('before-quit', () => {
  if (bridge) bridge.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
