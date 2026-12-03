/**
 * SEC-16: where Log in may send the person afterwards. Only a path of this web app: one leading `/` (never
 * `//` or `/\`, which browsers read as another site), no scheme, no control characters, under a known view.
 */
const KNOWN = ['/play', '/owner', '/organiser', '/ref', '/builds', '/events', '/venues', '/privacy'] as const;

export function safeNext(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  // Backslashes, whitespace and control characters can turn a path into another origin in some parsers.
  if (/[\\\s\u0000-\u001f\u007f]/.test(value)) return null;
  if (value.includes(':') && /^\/[^/?#]*:/.test(value)) return null;
  const path = value.split(/[?#]/)[0] ?? '';
  return KNOWN.some((p) => path === p || path.startsWith(`${p}/`)) ? value : null;
}
