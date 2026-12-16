/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NextFunction, Request, Response } from 'express';
import { isOriginAllowed } from '../config/cors.ts';

export function createApiCorsAndLoggingMiddleware(allowedOrigins: Set<string>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const start = Date.now();
    const requestOrigin = req.headers.origin;
    const originPermitted = isOriginAllowed(requestOrigin, allowedOrigins);

    if (requestOrigin) {
      if (originPermitted) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      } else {
        console.warn(`[WEYVORA CORS] Blocked request from unauthorized origin: ${requestOrigin}`);
      }
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Accept, Cache-Control, X-Requested-With'
    );
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      if (requestOrigin && !originPermitted) {
        res.status(403).json({ error: `CORS origin not allowed: ${requestOrigin}` });
        return;
      }
      res.status(204).end();
      return;
    }

    if (req.path !== '/events') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    res.on('finish', () => {
      const elapsed = Date.now() - start;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'log';
      console[level](
        `[WEYVORA API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${elapsed}ms) origin=${requestOrigin || 'same-origin'}`
      );
    });

    next();
  };
}

export function apiNotFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `API route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error(`[WEYVORA API ERROR] ${req.method} ${req.originalUrl}:`, err);
  if (!res.headersSent) {
    res.status(500).json({
      error: message,
      path: req.originalUrl,
    });
  }
}
