/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type { AppMode } from '../../database/models/ledgerTypes.ts';

const sseClients = new Set<Response>();
let heartbeatTimer: NodeJS.Timeout | null = null;

export function startSseHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  heartbeatTimer.unref?.();
}

export function broadcastSync(mode: AppMode, invoiceId?: string): void {
  const payload = JSON.stringify({
    type: 'sync',
    mode,
    invoiceId: invoiceId || null,
    timestamp: new Date().toISOString(),
  });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function handleSseEvents(req: Request, res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(
    `data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`
  );
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
}
