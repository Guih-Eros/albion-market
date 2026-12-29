import { NextResponse } from 'next/server';

const DIRECT_COLLECTOR_ZIP_URL =
  'https://github.com/Guih-Eros/albion-market/releases/latest/download/SilverMaker-Coletor-Windows.zip';

/**
 * `GET /api/download/collector`
 * Inicia o download direto do pacote ZIP `SilverMaker-Coletor-Windows.zip` para Windows.
 */
export function GET() {
  return NextResponse.redirect(DIRECT_COLLECTOR_ZIP_URL, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
