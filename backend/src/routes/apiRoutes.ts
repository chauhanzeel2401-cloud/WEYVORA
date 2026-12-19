/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import type { Router } from 'express';
import { createAuthController } from '../controllers/authController.ts';
import { createHealthController } from '../controllers/healthController.ts';
import { createInvoiceController } from '../controllers/invoiceController.ts';
import { createPaymentController } from '../controllers/paymentController.ts';
import { createRefundController } from '../controllers/refundController.ts';
import { createTokenController } from '../controllers/tokenController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { handleSseEvents } from '../services/sseService.ts';

export function createApiRouter(allowedOrigins: Set<string>): Router {
  const router = express.Router();

  const authController = createAuthController();
  const healthController = createHealthController(allowedOrigins);
  const invoiceController = createInvoiceController();
  const paymentController = createPaymentController();
  const refundController = createRefundController();
  const tokenController = createTokenController();

  // Public real-time SSE signal, healthcheck, and verified token registry
  router.get('/events', handleSseEvents);
  router.get('/health', healthController.getHealth);
  router.get('/tokens/registry', tokenController.getRegistry);

  // Authenticated merchant session & dashboard endpoints (Firebase ID token required)
  router.post('/tokens/verify', requireAuth, tokenController.verifyCustomToken);
  router.get('/auth/me', requireAuth, authController.getSession);
  router.post('/auth/register-merchant', requireAuth, authController.registerMerchant);
  router.get('/state', requireAuth, healthController.getState);
  router.post('/notifications/read', requireAuth, healthController.markNotificationsRead);
  router.post('/reset-demo', requireAuth, healthController.resetDemo);
  router.post('/clear-sepolia', requireAuth, healthController.clearSepolia);

  router.post('/invoices', requireAuth, invoiceController.createInvoice);
  router.patch('/invoices/:id/status', requireAuth, invoiceController.updateInvoiceStatus);

  router.put('/profile', requireAuth, paymentController.updateProfile);
  router.post('/customers', requireAuth, paymentController.createCustomer);
  router.post('/payment-links', requireAuth, paymentController.createPaymentLink);
  router.patch('/payment-links/:id/toggle', requireAuth, paymentController.togglePaymentLink);
  router.post('/refunds', requireAuth, refundController.processRefund);

  // Public customer checkout lookup & blockchain-verified settlement endpoints
  router.get('/invoices/:id', invoiceController.getInvoiceById);
  router.post('/invoices/:id/pay', invoiceController.payInvoice);
  router.get('/payment-links/:id', paymentController.getPaymentLinkById);
  router.post('/transactions', paymentController.recordTransaction);

  return router;
}
