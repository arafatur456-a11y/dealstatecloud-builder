/**
 * The owner's live preview of a site: /preview/<site>/en/… serves the rendered pages, assets and media.
 * Forms answer like the bridge does, without sending anything to the ERP.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '../../../../lib/db/index';
import { renderPreview } from '../../../../lib/preview';
import { currentUser } from '../../../../lib/session';
import { siteForOwner, siteMediaFiles } from '../../../../lib/sites';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  woff2: 'font/woff2',
  pdf: 'application/pdf',
  xml: 'application/xml',
  txt: 'text/plain; charset=utf-8',
};

type Context = { params: Promise<{ siteId: string; path?: string[] }> };

async function load(context: Context) {
  const { siteId, path = [] } = await context.params;
  const user = await currentUser();
  if (!user) return { problem: 'sign-in' as const };
  const site = await siteForOwner(getDb(), siteId, user.id);
  if (!site) return { problem: 'not-found' as const };
  return { site, path };
}

export async function GET(request: NextRequest, context: Context) {
  const loaded = await load(context);
  if (loaded.problem === 'sign-in') return NextResponse.redirect(new URL('/sign-in', request.url));
  if (loaded.problem) return new NextResponse('Not found', { status: 404 });
  const { site, path } = loaded;
  const db = getDb();
  const files = await renderPreview({ ...site, media: () => siteMediaFiles(db, site.id) });

  let file = path.map(decodeURIComponent).join('/');
  if (file.includes('..')) return new NextResponse('Not found', { status: 404 });
  const wantsDir = file === '' || request.nextUrl.pathname.endsWith('/');
  if (wantsDir) file = file ? `${file}/index.html` : 'index.html';
  else if (!files.has(file) && files.has(`${file}/index.html`))
    return NextResponse.redirect(new URL(`${request.nextUrl.pathname}/`, request.url), 308);

  let status = 200;
  let body = files.get(file);
  if (!body) {
    status = 404;
    const lang = file.split('/')[0];
    body = files.get(`${lang}/404.html`) ?? files.get('404.html');
    file = '404.html';
  }
  const ext = file.split('.').pop() ?? '';
  return new NextResponse(new Uint8Array(body!), {
    status,
    headers: {
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
    },
  });
}

/** The preview's forms post here (erp-bridge/index.php?route=lead): accepted, never sent to the ERP. */
export async function POST(request: NextRequest, context: Context) {
  const loaded = await load(context);
  if (loaded.problem) return NextResponse.json({ success: false }, { status: 401 });
  if (loaded.path.join('/') !== 'erp-bridge/index.php') return new NextResponse('Not found', { status: 404 });
  await request.text();
  return NextResponse.json({ success: true, received: true, preview: true });
}
