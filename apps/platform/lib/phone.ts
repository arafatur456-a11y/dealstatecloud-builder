/** Saudi numbers as people type them (Arabic digits, 05…, 5…, 9665…, 009665…) → +9665XXXXXXXX. */
export function normalizePhone(input: string): string | null {
  const digits = input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\d+]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(digits) && !digits.startsWith('+966')) return digits;
  const local = digits.replace(/^\+966|^00966|^966|^0/, '');
  if (/^5\d{8}$/.test(local) || /^1\d{7,8}$/.test(local)) return `+966${local}`;
  if (/^(800|920)\d{6,7}$/.test(digits)) return null;
  return null;
}
