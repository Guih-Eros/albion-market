import { NextResponse } from 'next/server';

const DIRECT_COLLECTOR_EXE_URL =
  'https://github.com/Guih-Eros/albion-market/releases/latest/download/SilverMaker-Collector.exe';

/**
 * `GET /api/download/collector`
 * Inicia o download direto do executável CMD `SilverMaker-Collector.exe` para Windows.
 */
export function GET() {
  return NextResponse.redirect(DIRECT_COLLECTOR_EXE_URL, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
