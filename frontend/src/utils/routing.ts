/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ParsedRoute {
  view: 'website' | 'dashboard' | 'checkout';
  invoiceId?: string;
  paymentLinkId?: string;
}

export function buildInvoicePaymentPath(invoiceId: string): string {
  return `/pay/${encodeURIComponent(invoiceId)}`;
}

export function buildInvoicePaymentUrl(invoiceId: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}${buildInvoicePaymentPath(invoiceId)}`;
}

export function buildPaymentLinkPath(linkId: string): string {
  return `/pay/link/${encodeURIComponent(linkId)}`;
}

export function buildPaymentLinkUrl(linkId: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}${buildPaymentLinkPath(linkId)}`;
}

/**
 * Parses direct browser URLs into app views.
 * Supports:
 * - /pay/{invoiceId}
 * - /pay/link/{linkId}
 * - /checkout/{invoiceId}
 * - /checkout/link/{linkId}
 * - ?invoice={invoiceId} or ?link={linkId}
 * - #checkout={invoiceId}
 * - /dashboard
 */
export function parseRouteFromLocation(
  pathname: string,
  search = '',
  hash = ''
): ParsedRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const urlParams = new URLSearchParams(search);
  const invoiceParam = urlParams.get('invoice')?.trim();
  const linkParam = urlParams.get('link')?.trim();

  if (invoiceParam) {
    return { view: 'checkout', invoiceId: decodeURIComponent(invoiceParam) };
  }
  if (linkParam) {
    return { view: 'checkout', paymentLinkId: decodeURIComponent(linkParam) };
  }

  const payLinkMatch = /^\/pay\/link\/([^/?#]+)/i.exec(cleanPath);
  if (payLinkMatch?.[1]) {
    return { view: 'checkout', paymentLinkId: decodeURIComponent(payLinkMatch[1]) };
  }

  const payInvoiceMatch = /^\/pay\/([^/?#]+)/i.exec(cleanPath);
  if (payInvoiceMatch?.[1]) {
    return { view: 'checkout', invoiceId: decodeURIComponent(payInvoiceMatch[1]) };
  }

  const checkoutLinkMatch = /^\/checkout\/link\/([^/?#]+)/i.exec(cleanPath);
  if (checkoutLinkMatch?.[1]) {
    return { view: 'checkout', paymentLinkId: decodeURIComponent(checkoutLinkMatch[1]) };
  }

  const checkoutInvoiceMatch = /^\/checkout\/([^/?#]+)/i.exec(cleanPath);
  if (checkoutInvoiceMatch?.[1]) {
    return { view: 'checkout', invoiceId: decodeURIComponent(checkoutInvoiceMatch[1]) };
  }

  if (hash.startsWith('#checkout=')) {
    const hashId = hash.slice('#checkout='.length).trim();
    if (hashId) {
      return { view: 'checkout', invoiceId: decodeURIComponent(hashId) };
    }
  }

  if (cleanPath === '/dashboard') {
    return { view: 'dashboard' };
  }

  return { view: 'website' };
}
