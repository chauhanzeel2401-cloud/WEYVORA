/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import type { Router } from 'express';
import type { WeyvoraDb } from '../../database/models/ledgerTypes.ts';
import { createHealthController } from '../controllers/healthController.ts';
import { createInvoiceController } from '../controllers/invoiceController.ts';
import { createPaymentController } from '../controllers/paymentController.ts';
import { createRefundController } from '../controllers/refundController.ts';
import { handleSseEvents } from '../services/sseService.ts';

export function createApiRouter(db: WeyvoraDb, allowedOrigins: Set<string>): Router {
  const router = express.Router();

  const healthController = createHealthController(db, allowedOrigins);
  const invoiceController = createInvoiceController(db);
  const paymentController = createPaymentController(db);
  const refundController = createRefundController(db);

  // Real-time SSE sync & health/state endpoints
  router.get('/events', handleSseEvents);
  router.get('/health', healthController.getHealth);
  router.get('/state', healthController.getState);
  router.post('/notifications/read', healthController.markNotificationsRead);
  router.post('/reset-demo', healthController.resetDemo);
  router.post('/clear-sepolia', healthController.clearSepolia);

  // Invoices & settlement verification
  router.get('/invoices/:id', invoiceController.getInvoiceById);
  router.post('/invoices', invoiceController.createInvoice);
  router.post('/invoices/:id/pay', invoiceController.payInvoice);
  router.patch('/invoices/:id/status', invoiceController.updateInvoiceStatus);

  // Merchant profile, customers, transactions & payment links
  router.put('/profile', paymentController.updateProfile);
  router.post('/customers', paymentController.createCustomer);
  router.post('/transactions', paymentController.recordTransaction);
  router.get('/payment-links/:id', paymentController.getPaymentLinkById);
  router.post('/payment-links', paymentController.createPaymentLink);
  router.patch('/payment-links/:id/toggle', paymentController.togglePaymentLink);

  // Refunds
  router.post('/refunds', refundController.processRefund);

  return router;
}
