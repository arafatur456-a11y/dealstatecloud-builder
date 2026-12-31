/**
 * The owner's live preview of a site: /preview/<site>/en/… serves the rendered pages, assets and media.
 * Forms answer like the bridge does, without sending anything to the ERP.
 */
import { createHash } from 'node:crypto';
import { publicPath } from '@dsb/renderer';
import type { SiteConfig } from '@dsb/schema';
import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '../../../../lib/db/index';
import { contentType } from '../../../../lib/content-type';
import { readMediaFile } from '../../../../lib/builder';
import { EDIT, openCanvas, renderCanvas, renderPreview } from '../../../../lib/preview';
import type { SiteRow } from '../../../../lib/sites';
import { currentUser } from '../../../../lib/session';
import { siteForOwner, siteMediaFiles } from '../../../../lib/sites';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ siteId: string; path?: string[] }> };

async function load(context: Context) {
  const { siteId, path = [] } = await context.params;
  const user = await currentUser();
  if (!user) return { problem: 'sign-in' as const };
  const site = await siteForOwner(getDb(), siteId, user.id);
  if (!site) return { problem: 'not-found' as const };
  return { site, path };
}

const serve = (body: Buffer | string, file: string, status = 200, cache = 'private, no-store') =>
  new NextResponse(typeof body === 'string' ? body : new Uint8Array(body), {
    status,
    headers: { 'Content-Type': contentType(file), 'Cache-Control': cache },
  });

/** The builder's version of a page, drawn from the saved site; unsaved changes come from /api/sites/<id>/canvas. */
async function editPage(request: Request, site: SiteRow, path: string[]) {
  const file = path.join('/');
  if (path[0] === 'media') {
    const media = await readMediaFile(getDb(), site.id, site.templateId, file);
    if (!media) return new NextResponse('Not found', { status: 404 });
    // Asked again each time: another design has other pictures under the same names.
    const etag = `"${createHash('sha256').update(media.bytes).digest('base64url').slice(0, 22)}"`;
    const headers = { ETag: etag, 'Cache-Control': 'private, no-cache' };
    if (request.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
    return new NextResponse(new Uint8Array(media.bytes), {
      headers: {
        ...headers,
        'Content-Type': media.mime,
        // An SVG opened on its own must not run anything.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  }
  const isPage = path[0] === 'en' || path[0] === 'ar';
  if (isPage) {
    const html = await openCanvas(site, {
      lang: path[0] as 'en' | 'ar',
      path: path.slice(1).filter(Boolean).join('/'),
    });
    return html ? serve(html, 'index.html') : new NextResponse('Not found', { status: 404 });
  }
  const canvas = await renderCanvas(site, { lang: 'en', path: '' });
  // The stylesheet's name changes with the site; a page drawn just before a save still gets one.
  if (/^assets\/css\/[\w.-]+\.css$/.test(file)) return serve(canvas.css, 'site.css');
  const asset = canvas.files.get(file);
  return asset
    ? serve(asset, file, 200, 'private, max-age=31536000, immutable')
    : new NextResponse('Not found', { status: 404 });
}

export async function GET(request: NextRequest, context: Context) {
  const loaded = await load(context);
  if (loaded.problem === 'sign-in') return NextResponse.redirect(new URL('/sign-in', request.url));
  if (loaded.problem) return new NextResponse('Not found', { status: 404 });
  const { site, path } = loaded;
  if (path[0] === EDIT) return editPage(request, site, path.slice(1).map(decodeURIComponent));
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
  const [lang, ...rest] = path;
  if (!body && (lang === 'en' || lang === 'ar')) {
    // A page folder the owner renamed: the old address leads to the new one, as on the live site.
    const page = publicPath(site.config as SiteConfig, rest.map(decodeURIComponent).filter(Boolean).join('/'));
    if (page && files.has(`${lang}/${page}/index.html`))
      return NextResponse.redirect(new URL(`/preview/${site.id}/${lang}/${encodeURI(page)}/`, request.url), 307);
  }
  if (!body) {
    status = 404;
    const lang = file.split('/')[0];
    body = files.get(`${lang}/404.html`) ?? files.get('404.html');
    file = '404.html';
  }
  return new NextResponse(new Uint8Array(body!), {
    status,
    headers: {
      'Content-Type': contentType(file),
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
