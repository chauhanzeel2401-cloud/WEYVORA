/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function getAllowedCorsOrigins(): Set<string> {
  const allowed = new Set<string>();

  const rawList = [
    process.env.ALLOWED_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.APP_URL,
    process.env.RENDER_EXTERNAL_URL,
  ]
    .filter(Boolean)
    .join(',');

  for (const item of rawList.split(',')) {
    const clean = item.trim().replace(/\/+$/, '');
    if (clean) allowed.add(clean);
  }

  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:3000');
  }

  return allowed;
}

export function isOriginAllowed(origin: string | undefined, allowList: Set<string>): boolean {
  if (!origin) return true;
  const clean = origin.trim().replace(/\/+$/, '');
  if (allowList.has(clean)) return true;
  if (/^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(clean)) return true;
  return false;
}
