/**
 * Mirror of api/src/common/phone.ts — validates a guest's number before it
 * is sent, so the user gets a translated message instead of the server's.
 * Must stay behaviourally identical to the server version.
 */
export function normalizePhone(raw: string): string | null {
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\-().‌-‏‪-‮⁦-⁩]/g, '');
  const s = ascii.startsWith('00') ? `+${ascii.slice(2)}` : ascii;

  if (s.startsWith('+')) {
    const digits = s.slice(1).replace(/^980/, '98');
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  if (/^09\d{9}$/.test(s)) return `+98${s.slice(1)}`;
  if (/^9\d{9}$/.test(s)) return `+98${s}`;
  if (/^989\d{9}$/.test(s)) return `+${s}`;
  return null;
}
