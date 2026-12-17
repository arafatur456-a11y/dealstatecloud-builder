import type { RenderedFile } from './render';

/**
 * Moves a rendered site under a path prefix, for previews served inside the platform
 * (e.g. /preview/<site>/en/ instead of /en/). Published sites always live at the root of their domain, so the
 * renderer writes root-relative URLs, and this rewrites them where they occur:
 * HTML attributes, meta refresh, the root page's language redirect, and url() in CSS.
 */
export function rebaseFiles(files: RenderedFile[], basePath: string): RenderedFile[] {
  const base = `/${basePath.replace(/^\/+|\/+$/g, '')}`;
  if (base === '/') return files;
  return files.map((file) => {
    if (file.path.endsWith('.html')) return { ...file, content: rebaseHtml(String(file.content), base) };
    if (file.path.endsWith('.css')) return { ...file, content: rebaseCss(String(file.content), base) };
    return file;
  });
}

export function rebaseHtml(html: string, base: string): string {
  return rebaseCss(
    html
      // href="/…", src="/…", action, poster, data-* (data-endpoint, data-src, …); not protocol-relative //host.
      .replace(/(\s(?:href|src|action|poster|data-[\w-]+)=")\/(?!\/)/g, `$1${base}/`)
      .replace(/(http-equiv="refresh" content="\d+;\s*url=)\/(?!\/)/gi, `$1${base}/`)
      .replace("location.replace('/'+l+'/'", `location.replace(${JSON.stringify(`${base}/`)}+l+'/'`),
    base,
  );
}

export function rebaseCss(css: string, base: string): string {
  return css.replace(/url\(\s*(['"]?)\/(?!\/)/g, `url($1${base}/`);
}
