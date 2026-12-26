/**
 * A design's demo site for anyone to browse (the gallery's live preview): /templates/<id>/demo/en/… .
 * Forms answer like the preview does, without sending anything anywhere.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { renderDemo } from '../../../../../lib/demo';
import { knownTemplate } from '../../../../../lib/marketing';
import { contentType } from '../../../../../lib/content-type';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ templateId: string; path?: string[] }> };

export async function GET(request: NextRequest, context: Context) {
  const { templateId, path = [] } = await context.params;
  const id = knownTemplate(templateId);
  if (!id) return new NextResponse('Not found', { status: 404 });
  const files = await renderDemo(id);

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
    body = files.get(`${file.split('/')[0]}/404.html`) ?? files.get('404.html');
    file = '404.html';
  }
  if (!body) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(body), {
    status,
    headers: {
      'Content-Type': contentType(file),
      'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
    },
  });
}

/** The demo's forms post here (erp-bridge/index.php?route=lead): accepted, sent nowhere. */
export async function POST(request: NextRequest, context: Context) {
  const { templateId, path = [] } = await context.params;
  if (!knownTemplate(templateId) || path.join('/') !== 'erp-bridge/index.php')
    return new NextResponse('Not found', { status: 404 });
  await request.text();
  return NextResponse.json({ success: true, received: true, preview: true });
}
