/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function isLocalHostname(urlOrHost: string): boolean {
  const lower = urlOrHost.toLowerCase();
  return (
    lower.includes('://localhost') ||
    lower.includes('://127.0.0.1') ||
    lower.includes('://0.0.0.0') ||
    lower === 'localhost' ||
    lower === '127.0.0.1'
  );
}

export function normalizeApiBaseUrl(
  rawBaseUrl: string | undefined,
  isProd = false
): string {
  const trimmed = (rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (isProd && isLocalHostname(trimmed)) {
    console.error(
      `[WEYVORA Config] Ignoring local VITE_API_BASE_URL ("${trimmed}") in production build.`
    );
    return '';
  }
  return trimmed;
}

export function buildApiUrl(baseUrl: string, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

const rawEnvApiBase =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
    : undefined;

const isProductionBuild =
  typeof import.meta !== 'undefined' && import.meta.env
    ? Boolean(import.meta.env.PROD)
    : false;

export const API_BASE_URL = normalizeApiBaseUrl(rawEnvApiBase, isProductionBuild);

export function apiUrl(path: string): string {
  return buildApiUrl(API_BASE_URL, path);
}

export function getApiTargetDescription(): string {
  if (API_BASE_URL) return API_BASE_URL;
  if (typeof window !== 'undefined') return `${window.location.origin} (same-origin)`;
  return 'same-origin';
}
