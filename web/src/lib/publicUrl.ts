/** The address people are given to share. The app may be opened by IP or from
 *  a test host, but a link that leaves it must use the real domain. */
const PUBLIC_ORIGIN = (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) ?? 'https://my-court.ir';

const isLocal = (host: string) => host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');

/** This page's address on the public domain (same path, query and hash). */
export function publicUrl(loc: Location = window.location): string {
  if (isLocal(loc.hostname)) return loc.href;
  return `${PUBLIC_ORIGIN.replace(/\/$/, '')}${loc.pathname}${loc.search}${loc.hash}`;
}
