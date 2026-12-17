/**
 * Media references in a site ("media/…" library files or https URLs). Library files are served from
 * /media/… and collected here so the renderer copies exactly what the pages use.
 */
export class MediaRegistry {
  readonly used = new Set<string>();

  url(ref: string | undefined | null): string {
    if (!ref) return '';
    if (/^https:\/\//i.test(ref)) return ref;
    this.used.add(ref);
    return `/${ref}`;
  }
}
