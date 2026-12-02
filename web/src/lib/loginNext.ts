/** Where to go back to after signing in from a shared page. Only a
 *  competition path is accepted, so the parameter cannot send anyone
 *  elsewhere. */
const ALLOWED = /^\/competitions\/[A-Za-z0-9-]+$/;

export const loginPathFor = (path: string): string => `/login?next=${encodeURIComponent(path)}`;

export function nextPathFromQuery(): string | null {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && ALLOWED.test(next) ? next : null;
}
