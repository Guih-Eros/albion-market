import { NextResponse } from 'next/server';

const DIRECT_EXE_DOWNLOAD_URL =
  'https://github.com/Guih-Eros/albion-market/releases/latest/download/SilverMaker-Windows.exe';

/**
 * `GET /api/download/desktop`
 * Inicia o download direto do executável `SilverMaker-Windows.exe` (sem abrir página do GitHub
 * e sem depender de chamadas sujeitas a rate limit da API REST do GitHub).
 */
export function GET() {
  return NextResponse.redirect(DIRECT_EXE_DOWNLOAD_URL, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
