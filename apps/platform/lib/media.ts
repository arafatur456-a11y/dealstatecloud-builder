/**
 * Media uploaded in the builder. Only raster images and PDF brochures are accepted, recognised by their first
 * bytes (never by the name or the browser's type): files are served from the platform's own origin, so SVG and
 * HTML are refused.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel functions take request bodies up to 4.5 MB
export const MAX_SITE_FILES = 300;
export const MAX_SITE_BYTES = 200 * 1024 * 1024;

export const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
};

export const MEDIA_MIME: Record<string, string> = {
  ...IMAGE_TYPES,
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** The image type of these bytes (file extension), or null. */
export function sniffImage(bytes: Uint8Array): keyof typeof IMAGE_TYPES | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'webp';
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') return 'gif';
  if (ascii(bytes, 4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(bytes, 8, 12))) return 'avif';
  return null;
}

/** The type of an accepted upload: an image, or a PDF (brochures). */
export function sniffUpload(bytes: Uint8Array): keyof typeof IMAGE_TYPES | 'pdf' | null {
  if (bytes.length >= 8 && ascii(bytes, 0, 5) === '%PDF-') return 'pdf';
  return sniffImage(bytes);
}

export const isPdfPath = (path: string) => /\.pdf$/i.test(path);

/** media/uploads/<random>-<name>.<ext>, the name reduced to safe ASCII. */
export function uploadPath(fileName: string, ext: string, random: string): string {
  const stem =
    fileName
      .replace(/\.[^.]*$/, '')
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'image';
  return `media/uploads/${random}-${stem}.${ext}`;
}

export const isMediaPath = (path: string) =>
  path.length <= 255 && /^media\/(?!.*\.\.)[A-Za-z0-9._\-/]+\.[A-Za-z0-9]{2,5}$/.test(path);
