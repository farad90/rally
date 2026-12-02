/**
 * One canonical form (E.164, "+989121234567") for every mobile number the
 * API stores or looks up, so "0912…", "+98 912…" and "۰۹۱۲…" are the same
 * person. Guest players are matched to future accounts on this value.
 *
 * Local numbers without a country code are read as Iranian (the app's
 * launch market). Anything else must be given in international form.
 */
export function normalizePhone(raw: string): string | null {
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    // spaces, dashes, dots, parentheses and invisible bidi/joiner marks
    .replace(/[\s\-().‌-‏‪-‮⁦-⁩]/g, '');
  const s = ascii.startsWith('00') ? `+${ascii.slice(2)}` : ascii;

  if (s.startsWith('+')) {
    // "+98 0912…" is a common way of writing it; the 0 is not part of it.
    const digits = s.slice(1).replace(/^980/, '98');
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  if (/^09\d{9}$/.test(s)) return `+98${s.slice(1)}`;
  if (/^9\d{9}$/.test(s)) return `+98${s}`;
  if (/^989\d{9}$/.test(s)) return `+${s}`;
  return null;
}

/**
 * Auth identifiers: mobile numbers are canonicalized, everything else is
 * returned untouched. An unrecognised mobile value is also left as-is —
 * auth keeps accepting whatever it accepted before.
 */
export function canonicalIdentifier(type: string, identifier: string): string {
  if (type !== 'mobile') return identifier;
  return normalizePhone(identifier) ?? identifier;
}
