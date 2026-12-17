/** Placeholder logo and favicon from the brand name, until the customer uploads their own (builder, M6). */
const escapeXml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

const isArabic = (text: string) => /[\u0600-\u06FF]/.test(text);

export function wordmarkSvg(name: string, color: string, accent: string): string {
  const arabic = isArabic(name);
  const text = arabic ? name : name.toUpperCase();
  const size = 26;
  // Rough advance per character; the viewBox only needs to be wide enough.
  const width = Math.round(64 + text.length * size * (arabic ? 0.62 : 0.78) + 16);
  const family = arabic ? "Tahoma, 'Segoe UI', sans-serif" : "Georgia, 'Times New Roman', serif";
  const spacing = arabic ? 0 : 5;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 60" width="${width}" height="60"><rect x="8" y="12" width="36" height="36" rx="8" fill="none" stroke="${accent}" stroke-width="3"/><text x="26" y="38" text-anchor="middle" font-family="${family}" font-size="20" font-weight="700" fill="${accent}">${escapeXml([...text.trim()][0] ?? '•')}</text><text x="58" y="40" font-family="${family}" font-size="${size}" letter-spacing="${spacing}" fill="${color}">${escapeXml(text)}</text></svg>`;
}

export function faviconSvg(name: string, background: string, color: string): string {
  const letter = [...name.trim()][0] ?? '•';
  const family = isArabic(letter) ? 'Tahoma, sans-serif' : 'Georgia, serif';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${background}"/><text x="32" y="44" text-anchor="middle" font-family="${family}" font-size="34" font-weight="700" fill="${color}">${escapeXml(isArabic(letter) ? letter : letter.toUpperCase())}</text></svg>`;
}
