import { NextResponse } from 'next/server';

const GITHUB_RELEASE_API = 'https://api.github.com/repos/Guih-Eros/albion-market/releases/latest';
const FALLBACK_RELEASES_URL = 'https://github.com/Guih-Eros/albion-market/releases';
const ASSET_NAME = 'SilverMaker-Windows.exe';

/**
 * `GET /api/download/desktop`
 * Redireciona para o executável `SilverMaker-Windows.exe` da última Release do GitHub
 * (ou para a página de Releases caso o build ainda esteja em andamento).
 */
export async function GET() {
  try {
    const res = await fetch(GITHUB_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SilverMaker-Web' },
      cache: 'no-store',
    });

    if (res.ok) {
      const data = (await res.json()) as {
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const asset = data.assets?.find(
        (a) => a.name === ASSET_NAME && typeof a.browser_download_url === 'string'
      );
      if (asset?.browser_download_url) {
        return NextResponse.redirect(asset.browser_download_url, { status: 302 });
      }
    }
  } catch {
    /* fallback para página de releases */
  }

  return NextResponse.redirect(FALLBACK_RELEASES_URL, { status: 302 });
}
