// Ports src/store/auth.ts's initialsFor/toneFor verbatim so a User row's
// `initials`/`tone` columns are byte-for-byte what the frontend would have
// computed locally — SessionUser stays a field-for-field contract.
const TONES = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];

export function toneFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++)
    h = (h + seed.charCodeAt(i)) % TONES.length;
  return TONES[h];
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}
