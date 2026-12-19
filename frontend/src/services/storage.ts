/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  BusinessProfile,
  Customer,
  Invoice,
  PaymentLink,
  PaymentRecord,
  RefundRecord,
  ActivityNotification,
} from '../types/index.ts';
import {
  SUPPORTED_TOKENS,
  SEPOLIA_CONFIG,
  DEFAULT_DEMO_PROFILE,
  DEFAULT_SEPOLIA_PROFILE,
  DEFAULT_CUSTOMERS,
  DEFAULT_INVOICES,
  DEFAULT_PAYMENT_LINKS,
  DEFAULT_TRANSACTIONS,
  DEFAULT_REFUNDS,
  DEFAULT_NOTIFICATIONS,
} from './defaultData.ts';
import { apiUrl, getApiTargetDescription } from '../config/api.ts';
import {
  authFetch,
  getCurrentAuthUser,
  getOptionalIdToken,
  subscribeToAuthState,
} from '../lib/firebase.ts';

export { SUPPORTED_TOKENS, SEPOLIA_CONFIG };

const APP_MODE_KEY = 'weyvora_app_mode_v2';

type StorageSubscriber = () => void;

export type BackendConnectionStatus = 'connecting' | 'connected' | 'unreachable';

interface ServerModeBucket {
  profile: BusinessProfile;
  customers: Customer[];
  invoices: Invoice[];
  paymentLinks: PaymentLink[];
  transactions: PaymentRecord[];
  refunds: RefundRecord[];
  notifications: ActivityNotification[];
}

export interface CheckoutInvoiceResolution {
  invoice: Invoice;
  merchantProfile: BusinessProfile;
  mode: 'demo' | 'sepolia';
}

export interface CheckoutPaymentLinkResolution {
  paymentLink: PaymentLink;
  merchantProfile: BusinessProfile;
  mode: 'demo' | 'sepolia';
}

export type CheckoutLookupResult<T> =
  | { status: 'found'; data: T }
  | { status: 'not_found'; message: string }
  | { status: 'backend_unavailable'; message: string };

export interface SettleInvoiceResponse {
  ok: boolean;
  invoice?: Invoice;
  transaction?: PaymentRecord;
  mode?: 'demo' | 'sepolia';
  error?: string;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createInitialDemoState(): ServerModeBucket {
  return {
    profile: clone(DEFAULT_DEMO_PROFILE),
    customers: clone(DEFAULT_CUSTOMERS),
    invoices: clone(DEFAULT_INVOICES),
    paymentLinks: clone(DEFAULT_PAYMENT_LINKS),
    transactions: clone(DEFAULT_TRANSACTIONS),
    refunds: clone(DEFAULT_REFUNDS),
    notifications: clone(DEFAULT_NOTIFICATIONS),
  };
}

function createInitialSepoliaState(): ServerModeBucket {
  return {
    profile: clone(DEFAULT_SEPOLIA_PROFILE),
    customers: [],
    invoices: [],
    paymentLinks: [],
    transactions: [],
    refunds: [],
    notifications: [],
  };
}

class WeyvoraStorageService {
  private subscribers: Set<StorageSubscriber> = new Set();
  private broadcastChannel: BroadcastChannel | null = null;
  private eventSource: EventSource | null = null;
  private syncInFlight: Record<'demo' | 'sepolia', boolean> = {
    demo: false,
    sepolia: false,
  };
  private syncVersion: Record<'demo' | 'sepolia', number> = {
    demo: 0,
    sepolia: 0,
  };
  private memoryState: Record<'demo' | 'sepolia', ServerModeBucket> = {
    demo: createInitialDemoState(),
    sepolia: createInitialSepoliaState(),
  };
  private backendStatus: BackendConnectionStatus = 'connecting';
  private lastBackendError: string | null = null;
  private authReady = false;
  private authenticatedEmail: string | null = null;
  private authenticatedUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
  } | null = null;
  private merchantRegistered = false;

  constructor() {
    this.initRealtimeSync();
  }

  public subscribe(cb: StorageSubscriber): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private notify(): void {
    this.subscribers.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error('Subscriber notify error:', err);
      }
    });
  }

  public getBackendStatus(): BackendConnectionStatus {
    return this.backendStatus;
  }

  public getLastBackendError(): string | null {
    return this.lastBackendError;
  }

  public isAuthReady(): boolean {
    return this.authReady;
  }

  public isAuthenticated(): boolean {
    return Boolean(this.authenticatedUser?.uid);
  }

  public getAuthenticatedUser(): {
    uid: string;
    email: string | null;
    displayName: string | null;
  } | null {
    return this.authenticatedUser;
  }

  public getAuthenticatedEmail(): string | null {
    return this.authenticatedEmail;
  }

  public isMerchantRegistered(): boolean {
    return this.merchantRegistered;
  }

  private markBackendConnected(): void {
    const changed = this.backendStatus !== 'connected' || this.lastBackendError !== null;
    this.backendStatus = 'connected';
    this.lastBackendError = null;
    if (changed) {
      this.notify();
    }
  }

  private markBackendUnreachable(reason: string): void {
    this.backendStatus = 'unreachable';
    this.lastBackendError = reason;
    console.error('[WEYVORA API]', reason);
    this.notify();
  }

  private postLocalBroadcast(mode: 'demo' | 'sepolia'): void {
    try {
      this.broadcastChannel?.postMessage({ type: 'sync', mode, timestamp: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  private initRealtimeSync(): void {
    if (typeof window === 'undefined') return;

    if (!localStorage.getItem(APP_MODE_KEY)) {
      localStorage.setItem(APP_MODE_KEY, 'demo');
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel('weyvora_sync_channel');
        this.broadcastChannel.onmessage = (msg) => {
          const mode = (msg.data as { mode?: 'demo' | 'sepolia' })?.mode;
          if (mode) {
            void this.syncFromServer(mode);
          }
        };
      } catch {
        this.broadcastChannel = null;
      }
    }

    window.addEventListener('storage', (e) => {
      if (e.key === APP_MODE_KEY) {
        this.notify();
      }
    });

    void getCurrentAuthUser().then((user) => {
      this.authReady = true;
      this.authenticatedEmail = user?.email || null;
      this.authenticatedUser = user
        ? { uid: user.uid, email: user.email, displayName: user.displayName }
        : null;
      if (user) {
        void this.ensureBackendMerchantSession(this.getAppMode());
        void this.syncFromServer('sepolia');
        void this.syncFromServer('demo');
      } else {
        this.notify();
      }
    });

    subscribeToAuthState((user) => {
      this.authReady = true;
      this.authenticatedEmail = user?.email || null;
      this.authenticatedUser = user
        ? { uid: user.uid, email: user.email, displayName: user.displayName }
        : null;
      if (user) {
        void this.ensureBackendMerchantSession(this.getAppMode());
        void this.syncFromServer('sepolia');
        void this.syncFromServer('demo');
      } else {
        this.merchantRegistered = false;
        this.notify();
      }
    });

    if (typeof EventSource !== 'undefined') {
      try {
        this.eventSource = new EventSource(apiUrl('/api/events'));
        this.eventSource.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data) as { type?: string; mode?: 'demo' | 'sepolia' };
            if (payload.type === 'connected') {
              this.markBackendConnected();
            } else if (payload.type === 'sync' && payload.mode) {
              this.markBackendConnected();
              void this.syncFromServer(payload.mode);
            }
          } catch {
            // Ignore malformed SSE heartbeats
          }
        };
        this.eventSource.onerror = () => {
          if (this.backendStatus === 'unreachable') {
            this.eventSource?.close();
          }
        };
      } catch {
        this.eventSource = null;
      }
    }

    window.addEventListener('focus', () => {
      void this.syncFromServer(this.getAppMode());
    });
  }

  private applyServerBucket(mode: 'demo' | 'sepolia', bucket: ServerModeBucket): void {
    this.memoryState[mode] = {
      profile: bucket.profile,
      customers: bucket.customers || [],
      invoices: bucket.invoices || [],
      paymentLinks: bucket.paymentLinks || [],
      transactions: bucket.transactions || [],
      refunds: bucket.refunds || [],
      notifications: bucket.notifications || [],
    };
    this.notify();
  }

  public async syncFromServer(mode?: 'demo' | 'sepolia'): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const targetMode = mode || this.getAppMode();
    if (this.syncInFlight[targetMode]) return false;

    const token = await getOptionalIdToken();
    if (!token) {
      return false;
    }

    this.syncInFlight[targetMode] = true;
    const startVersion = this.syncVersion[targetMode];
    const endpoint = apiUrl(`/api/state?mode=${targetMode}`);

    try {
      let response = await fetch(endpoint, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });
      if (response.status === 401) {
        const refreshedToken = await getOptionalIdToken(true);
        if (refreshedToken) {
          response = await fetch(endpoint, {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${refreshedToken}`,
            },
            cache: 'no-store',
          });
        }
      }
      const contentType = response.headers.get('content-type') || '';
      if (response.status === 401) {
        return false;
      }
      if (!response.ok || !contentType.includes('application/json')) {
        this.markBackendUnreachable(
          `Shared merchant API (${getApiTargetDescription()}) returned HTTP ${response.status}.`
        );
        return false;
      }

      const bucket = (await response.json()) as ServerModeBucket;
      if (bucket && bucket.profile && Array.isArray(bucket.invoices)) {
        this.markBackendConnected();
        if (this.syncVersion[targetMode] === startVersion) {
          this.applyServerBucket(targetMode, bucket);
        }
        return true;
      }
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      this.markBackendUnreachable(
        `Unable to reach the merchant API (${getApiTargetDescription()}): ${msg}`
      );
      return false;
    } finally {
      this.syncInFlight[targetMode] = false;
    }
  }

  private async postToServer(
    path: string,
    method: 'POST' | 'PUT' | 'PATCH',
    body: unknown
  ): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const token = await getOptionalIdToken();
      if (!token) return;
      const res = await fetch(apiUrl(path), {
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        this.markBackendConnected();
      }
    } catch (err: unknown) {
      console.error(`[WEYVORA API] ${method} ${path} failed:`, err);
    }
  }

  public getAppMode(): 'demo' | 'sepolia' {
    if (typeof window === 'undefined') return 'demo';
    return (localStorage.getItem(APP_MODE_KEY) as 'demo' | 'sepolia') || 'demo';
  }

  public setAppMode(mode: 'demo' | 'sepolia'): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(APP_MODE_KEY, mode);
    void this.syncFromServer(mode);
    this.notify();
  }

  public getProfile(mode?: 'demo' | 'sepolia'): BusinessProfile {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].profile;
  }

  public async ensureBackendMerchantSession(
    mode?: 'demo' | 'sepolia'
  ): Promise<{ authenticated: boolean; registered: boolean }> {
    if (typeof window === 'undefined') {
      return { authenticated: false, registered: false };
    }
    const targetMode = mode || this.getAppMode();
    try {
      const response = await authFetch(apiUrl(`/api/auth/me?mode=${targetMode}`), {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        return { authenticated: false, registered: false };
      }
      const payload = (await response.json()) as {
        authenticated?: boolean;
        user?: { uid?: string; email?: string; name?: string };
        merchant?: { registered?: boolean; profile?: BusinessProfile };
      };
      this.markBackendConnected();
      this.merchantRegistered = Boolean(payload.merchant?.registered);
      if (payload.user?.email) {
        this.authenticatedEmail = payload.user.email;
      }
      if (payload.merchant?.profile) {
        this.memoryState[targetMode].profile = payload.merchant.profile;
      }
      this.notify();
      return {
        authenticated: Boolean(payload.authenticated),
        registered: Boolean(payload.merchant?.registered),
      };
    } catch {
      return { authenticated: false, registered: false };
    }
  }

  public async registerMerchantProfileAsync(
    updates: Partial<BusinessProfile>,
    mode?: 'demo' | 'sepolia'
  ): Promise<BusinessProfile> {
    const targetMode = mode || this.getAppMode();
    const response = await authFetch(apiUrl('/api/auth/register-merchant'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ mode: targetMode, profile: updates }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        `Shared backend API at ${getApiTargetDescription()} is unreachable (HTTP ${response.status}).`
      );
    }
    const payload = (await response.json()) as {
      merchant?: { registered?: boolean; profile?: BusinessProfile };
      error?: string;
    };
    if (!response.ok || !payload.merchant?.profile) {
      throw new Error(payload.error || 'Failed to register merchant profile.');
    }

    this.markBackendConnected();
    this.merchantRegistered = Boolean(payload.merchant.registered);
    this.syncVersion[targetMode] += 1;
    this.memoryState[targetMode].profile = payload.merchant.profile;
    void this.syncFromServer(targetMode);
    this.postLocalBroadcast(targetMode);
    this.notify();
    return payload.merchant.profile;
  }

  public async updateProfileAsync(
    updates: Partial<BusinessProfile>,
    mode?: 'demo' | 'sepolia'
  ): Promise<BusinessProfile> {
    const targetMode = mode || this.getAppMode();
    const response = await authFetch(apiUrl('/api/profile'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ mode: targetMode, updates }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        `Shared backend API at ${getApiTargetDescription()} is unreachable (HTTP ${response.status}).`
      );
    }
    const payload = (await response.json()) as BusinessProfile & { error?: string };
    if (!response.ok || payload.error) {
      throw new Error(payload.error || 'Failed to save business profile.');
    }
    this.markBackendConnected();
    this.syncVersion[targetMode] += 1;
    this.memoryState[targetMode].profile = payload;
    this.postLocalBroadcast(targetMode);
    this.notify();
    return payload;
  }

  public async verifyCustomTokenAsync(
    chainId: number,
    contractAddress: string
  ): Promise<{
    verified: true;
    alreadyInRegistry: boolean;
    token: import('../config/tokenRegistry.ts').RegistryToken;
  }> {
    const response = await authFetch(apiUrl('/api/tokens/verify'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ chainId, contractAddress }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        `Shared backend API at ${getApiTargetDescription()} is unreachable (HTTP ${response.status}).`
      );
    }
    const payload = (await response.json()) as {
      verified?: boolean;
      alreadyInRegistry?: boolean;
      token?: import('../config/tokenRegistry.ts').RegistryToken;
      error?: string;
    };
    if (!response.ok || !payload.verified || !payload.token) {
      throw new Error(payload.error || 'Failed to verify ERC-20 token contract on-chain.');
    }
    return {
      verified: true,
      alreadyInRegistry: Boolean(payload.alreadyInRegistry),
      token: payload.token,
    };
  }

  public updateProfile(
    updates: Partial<BusinessProfile>,
    mode?: 'demo' | 'sepolia'
  ): BusinessProfile {
    const targetMode = mode || this.getAppMode();
    const current = this.getProfile(targetMode);
    const updated = { ...current, ...updates };
    this.syncVersion[targetMode] += 1;
    this.memoryState[targetMode].profile = updated;
    void this.postToServer('/api/profile', 'PUT', { mode: targetMode, updates });
    this.postLocalBroadcast(targetMode);
    this.notify();
    return updated;
  }

  public getInvoices(mode?: 'demo' | 'sepolia'): Invoice[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].invoices;
  }

  public getInvoiceById(id: string, mode?: 'demo' | 'sepolia'): Invoice | undefined {
    if (mode) {
      return this.getInvoices(mode).find((inv) => inv.id.toLowerCase() === id.toLowerCase());
    }
    const activeMode = this.getAppMode();
    const current = this.getInvoices(activeMode).find(
      (inv) => inv.id.toLowerCase() === id.toLowerCase()
    );
    if (current) return current;

    const otherMode = activeMode === 'demo' ? 'sepolia' : 'demo';
    return this.getInvoices(otherMode).find((inv) => inv.id.toLowerCase() === id.toLowerCase());
  }

  /**
   * Authoritative lookup for /pay/{invoiceId} directly from the shared backend API.
   */
  public async lookupInvoiceForCheckout(
    invoiceId: string
  ): Promise<CheckoutLookupResult<CheckoutInvoiceResolution>> {
    const trimmed = invoiceId.trim();
    if (!trimmed) {
      return { status: 'not_found', message: 'No invoice ID provided.' };
    }

    const endpoint = apiUrl(`/api/invoices/${encodeURIComponent(trimmed)}`);

    try {
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        const msg = `Unable to reach the shared merchant API at ${getApiTargetDescription()} (HTTP ${res.status}).`;
        this.markBackendUnreachable(msg);
        return { status: 'backend_unavailable', message: msg };
      }

      this.markBackendConnected();

      if (res.ok) {
        const data = (await res.json()) as CheckoutInvoiceResolution;
        if (data && data.invoice && data.merchantProfile) {
          return { status: 'found', data };
        }
      }

      if (res.status === 404 || res.status === 400) {
        const errBody = (await res.json()) as { error?: string };
        return {
          status: 'not_found',
          message: errBody.error || `No active invoice matching ${trimmed} was found.`,
        };
      }

      const errPayload = (await res.json()) as { error?: string };
      return {
        status: 'backend_unavailable',
        message: errPayload.error || `Backend API returned HTTP ${res.status}.`,
      };
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'Network connection failed';
      const msg = `Unable to reach the shared merchant API (${getApiTargetDescription()}): ${reason}`;
      this.markBackendUnreachable(msg);
      return { status: 'backend_unavailable', message: msg };
    }
  }

  public async fetchInvoiceForCheckout(
    invoiceId: string
  ): Promise<CheckoutInvoiceResolution | null> {
    const res = await this.lookupInvoiceForCheckout(invoiceId);
    return res.status === 'found' ? res.data : null;
  }

  public async lookupPaymentLinkForCheckout(
    linkId: string
  ): Promise<CheckoutLookupResult<CheckoutPaymentLinkResolution>> {
    const trimmed = linkId.trim();
    if (!trimmed) {
      return { status: 'not_found', message: 'No payment link ID provided.' };
    }

    const endpoint = apiUrl(`/api/payment-links/${encodeURIComponent(trimmed)}`);

    try {
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        const msg = `Unable to reach the shared merchant API at ${getApiTargetDescription()} (HTTP ${res.status}).`;
        this.markBackendUnreachable(msg);
        return { status: 'backend_unavailable', message: msg };
      }

      this.markBackendConnected();

      if (res.ok) {
        const data = (await res.json()) as CheckoutPaymentLinkResolution;
        if (data && data.paymentLink && data.merchantProfile) {
          return { status: 'found', data };
        }
      }

      if (res.status === 404 || res.status === 400) {
        const errBody = (await res.json()) as { error?: string };
        return {
          status: 'not_found',
          message: errBody.error || `Payment link ${trimmed} not found.`,
        };
      }

      return {
        status: 'backend_unavailable',
        message: `Backend API returned HTTP ${res.status}.`,
      };
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'Network connection failed';
      const msg = `Unable to reach the shared merchant API (${getApiTargetDescription()}): ${reason}`;
      this.markBackendUnreachable(msg);
      return { status: 'backend_unavailable', message: msg };
    }
  }

  public async fetchPaymentLinkForCheckout(
    linkId: string
  ): Promise<CheckoutPaymentLinkResolution | null> {
    const res = await this.lookupPaymentLinkForCheckout(linkId);
    return res.status === 'found' ? res.data : null;
  }

  /**
   * Awaits authenticated persistence on the server BEFORE returning
   * the invoice so the generated /pay/{invoiceId} link resolves across devices.
   */
  public async createInvoiceAsync(
    invoiceData: Omit<Invoice, 'id' | 'createdAt' | 'status' | 'businessId'>,
    mode?: 'demo' | 'sepolia'
  ): Promise<{ invoice: Invoice; persistedToServer: boolean }> {
    const targetMode = mode || this.getAppMode();
    const customer = this.getCustomers(targetMode).find(
      (c) =>
        c.id === invoiceData.customerId ||
        c.email.toLowerCase() === invoiceData.customerEmail.toLowerCase()
    );

    const response = await authFetch(apiUrl('/api/invoices'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        mode: targetMode,
        invoice: {
          ...invoiceData,
          paymentMode: targetMode === 'sepolia' ? 'blockchain' : 'demo',
        },
        customer: customer || {
          id: invoiceData.customerId,
          name: invoiceData.customerName,
          email: invoiceData.customerEmail,
        },
      }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const msg = `Shared backend API at ${getApiTargetDescription()} is unreachable (HTTP ${response.status}).`;
      this.markBackendUnreachable(msg);
      throw new Error(msg);
    }

    this.markBackendConnected();

    const body = (await response.json()) as {
      invoice?: Invoice;
      customer?: Customer;
      error?: string;
    };

    if (!response.ok || !body.invoice) {
      throw new Error(body.error || 'Failed to save invoice.');
    }

    const savedInvoice = body.invoice;
    this.syncVersion[targetMode] += 1;

    this.memoryState[targetMode].invoices = [
      savedInvoice,
      ...this.memoryState[targetMode].invoices.filter((i) => i.id !== savedInvoice.id),
    ];

    if (body.customer) {
      this.memoryState[targetMode].customers = [
        body.customer,
        ...this.memoryState[targetMode].customers.filter((c) => c.id !== body.customer!.id),
      ];
    }

    void this.syncFromServer(targetMode);
    this.postLocalBroadcast(targetMode);
    this.notify();

    return { invoice: savedInvoice, persistedToServer: true };
  }

  /**
   * Authoritative server-side invoice payment verification and settlement.
   */
  public async settleInvoicePaymentAsync(
    invoiceId: string,
    params: {
      transactionHash: string;
      payerAddress: string;
      executionMode: 'demo' | 'blockchain';
      selectedTokenId?: string;
      selectedTokenAddress?: string;
    }
  ): Promise<SettleInvoiceResponse> {
    const response = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(invoiceId)}/pay`), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(params),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        error: `Shared backend API (${getApiTargetDescription()}) is unreachable for payment verification.`,
      };
    }

    const payload = (await response.json()) as {
      ok?: boolean;
      invoice?: Invoice;
      transaction?: PaymentRecord;
      mode?: 'demo' | 'sepolia';
      error?: string;
    };

    if (!response.ok || !payload.ok || !payload.invoice) {
      return {
        ok: false,
        error: payload.error || 'Payment verification failed on server.',
      };
    }

    const targetMode = payload.mode || (params.executionMode === 'blockchain' ? 'sepolia' : 'demo');
    this.syncVersion[targetMode] += 1;

    const invoiceList = [...this.memoryState[targetMode].invoices];
    const idx = invoiceList.findIndex((i) => i.id.toLowerCase() === payload.invoice!.id.toLowerCase());
    if (idx !== -1) {
      invoiceList[idx] = payload.invoice;
    } else {
      invoiceList.unshift(payload.invoice);
    }
    this.memoryState[targetMode].invoices = invoiceList;

    if (payload.transaction) {
      this.memoryState[targetMode].transactions = [
        payload.transaction,
        ...this.memoryState[targetMode].transactions.filter((t) => t.id !== payload.transaction!.id),
      ];
    }

    void this.syncFromServer(targetMode);
    this.postLocalBroadcast(targetMode);
    this.notify();

    return {
      ok: true,
      invoice: payload.invoice,
      transaction: payload.transaction,
      mode: targetMode,
    };
  }

  public async cancelInvoiceAsync(id: string, mode?: 'demo' | 'sepolia'): Promise<boolean> {
    const targetMode = mode || this.getAppMode();
    const profile = this.getProfile(targetMode);
    const res = await authFetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}/status`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        mode: targetMode,
        businessId: profile.id,
        status: 'cancelled',
      }),
    });
    if (!res.ok) return false;
    this.syncVersion[targetMode] += 1;
    await this.syncFromServer(targetMode);
    this.postLocalBroadcast(targetMode);
    return true;
  }

  public getPaymentLinks(mode?: 'demo' | 'sepolia'): PaymentLink[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].paymentLinks;
  }

  public getPaymentLinkById(id: string, mode?: 'demo' | 'sepolia'): PaymentLink | undefined {
    if (mode) {
      return this.getPaymentLinks(mode).find((p) => p.id.toLowerCase() === id.toLowerCase());
    }
    const activeMode = this.getAppMode();
    const current = this.getPaymentLinks(activeMode).find(
      (p) => p.id.toLowerCase() === id.toLowerCase()
    );
    if (current) return current;

    const otherMode = activeMode === 'demo' ? 'sepolia' : 'demo';
    return this.getPaymentLinks(otherMode).find((p) => p.id.toLowerCase() === id.toLowerCase());
  }

  public async createPaymentLinkAsync(
    linkData: Omit<PaymentLink, 'id' | 'createdAt' | 'timesUsed' | 'totalCollected'>,
    mode?: 'demo' | 'sepolia'
  ): Promise<PaymentLink> {
    const targetMode = mode || this.getAppMode();
    const response = await authFetch(apiUrl('/api/payment-links'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ mode: targetMode, paymentLink: linkData }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      const errBody = contentType.includes('application/json')
        ? ((await response.json()) as { error?: string })
        : null;
      throw new Error(errBody?.error || 'Failed to save payment link.');
    }
    const saved = (await response.json()) as PaymentLink;
    this.syncVersion[targetMode] += 1;
    this.memoryState[targetMode].paymentLinks = [
      saved,
      ...this.memoryState[targetMode].paymentLinks.filter((l) => l.id !== saved.id),
    ];
    this.postLocalBroadcast(targetMode);
    this.notify();
    return saved;
  }

  public togglePaymentLink(id: string, mode?: 'demo' | 'sepolia'): boolean {
    const targetMode = mode || this.getAppMode();
    const links = this.memoryState[targetMode].paymentLinks;
    const link = links.find((l) => l.id === id);
    if (!link) return false;
    this.syncVersion[targetMode] += 1;
    link.isActive = !link.isActive;
    void this.postToServer(`/api/payment-links/${encodeURIComponent(id)}/toggle`, 'PATCH', {
      mode: targetMode,
    });
    this.postLocalBroadcast(targetMode);
    this.notify();
    return true;
  }

  public getTransactions(mode?: 'demo' | 'sepolia'): PaymentRecord[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].transactions;
  }

  public async addPaymentLinkTransactionAsync(
    record: Omit<PaymentRecord, 'id' | 'submittedAt'>,
    mode?: 'demo' | 'sepolia'
  ): Promise<{ ok: boolean; transaction?: PaymentRecord; error?: string }> {
    const targetMode: 'demo' | 'sepolia' =
      record.mode === 'blockchain'
        ? 'sepolia'
        : mode || (record.mode === 'demo' ? 'demo' : this.getAppMode());

    const response = await fetch(apiUrl('/api/transactions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ mode: targetMode, transaction: record }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        error: `Shared backend API (${getApiTargetDescription()}) is unreachable.`,
      };
    }
    const payload = (await response.json()) as PaymentRecord & { error?: string };
    if (!response.ok || payload.error) {
      return { ok: false, error: payload.error || 'Transaction verification failed.' };
    }

    this.syncVersion[targetMode] += 1;
    void this.syncFromServer(targetMode);
    this.postLocalBroadcast(targetMode);
    this.notify();
    return { ok: true, transaction: payload };
  }

  public getRefunds(mode?: 'demo' | 'sepolia'): RefundRecord[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].refunds;
  }

  public processRefund(
    paymentId: string,
    amount: number,
    reason: string,
    mode: 'demo' | 'blockchain',
    confirmedTxHash?: string
  ): RefundRecord | null {
    const targetMode: 'demo' | 'sepolia' = mode === 'blockchain' ? 'sepolia' : 'demo';
    const txs = this.memoryState[targetMode].transactions;
    const payment = txs.find((t) => t.id === paymentId);
    if (!payment) return null;

    const alreadyRefunded = payment.refundedAmount || 0;
    const remaining = payment.amount - alreadyRefunded;
    if (amount <= 0 || amount > remaining) return null;

    this.syncVersion[targetMode] += 1;
    payment.refundedAmount = alreadyRefunded + amount;

    const refundList = this.memoryState[targetMode].refunds;
    const hash =
      confirmedTxHash ||
      (mode === 'demo'
        ? `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`
        : undefined);

    const newRefund: RefundRecord = {
      id: `REF-${targetMode === 'sepolia' ? 'SEP-' : ''}${refundList.length + 501}`,
      paymentId: payment.id,
      invoiceId: payment.invoiceId,
      amount,
      tokenSymbol: payment.tokenSymbol,
      reason,
      status: 'confirmed',
      mode,
      transactionHash: hash,
      requestedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    refundList.unshift(newRefund);
    this.addNotification(
      {
        title: 'Refund Executed',
        message: `Refund of ${amount} ${payment.tokenSymbol} processed for ${payment.invoiceId}.`,
        type: 'refund',
      },
      targetMode
    );

    void this.postToServer('/api/refunds', 'POST', { refund: newRefund });
    this.postLocalBroadcast(targetMode);
    this.notify();
    return newRefund;
  }

  public getCustomers(mode?: 'demo' | 'sepolia'): Customer[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].customers;
  }

  public createCustomer(
    name: string,
    email: string,
    company?: string,
    mode?: 'demo' | 'sepolia'
  ): Customer {
    const targetMode = mode || this.getAppMode();
    const newCust: Customer = {
      id: `cust-${Date.now().toString().slice(-4)}`,
      name,
      email,
      company,
      totalInvoiced: 0,
      totalPaid: 0,
      outstanding: 0,
      invoiceCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.syncVersion[targetMode] += 1;
    this.memoryState[targetMode].customers.unshift(newCust);
    void this.postToServer('/api/customers', 'POST', { mode: targetMode, customer: newCust });
    this.postLocalBroadcast(targetMode);
    this.notify();
    return newCust;
  }

  public getNotifications(mode?: 'demo' | 'sepolia'): ActivityNotification[] {
    const targetMode = mode || this.getAppMode();
    return this.memoryState[targetMode].notifications;
  }

  public addNotification(
    notif: Omit<ActivityNotification, 'id' | 'timestamp' | 'read'>,
    mode?: 'demo' | 'sepolia'
  ): void {
    const targetMode = mode || this.getAppMode();
    const list = this.memoryState[targetMode].notifications;
    list.unshift({
      ...notif,
      id: `notif-${Date.now()}`,
      timestamp: new Date().toISOString(),
      read: false,
    });
    this.memoryState[targetMode].notifications = list.slice(0, 30);
    this.notify();
  }

  public markNotificationsAsRead(mode?: 'demo' | 'sepolia'): void {
    const targetMode = mode || this.getAppMode();
    this.memoryState[targetMode].notifications.forEach((n) => {
      n.read = true;
    });
    void this.postToServer('/api/notifications/read', 'POST', { mode: targetMode });
    this.postLocalBroadcast(targetMode);
    this.notify();
  }

  public resetToDemoData(): void {
    if (typeof window === 'undefined') return;
    this.syncVersion.demo += 1;
    this.memoryState.demo = createInitialDemoState();
    void this.postToServer('/api/reset-demo', 'POST', {});
    this.postLocalBroadcast('demo');
    this.notify();
  }

  public clearSepoliaData(): void {
    if (typeof window === 'undefined') return;
    this.syncVersion.sepolia += 1;
    this.memoryState.sepolia = createInitialSepoliaState();
    void this.postToServer('/api/clear-sepolia', 'POST', {});
    this.postLocalBroadcast('sepolia');
    this.notify();
  }
}

export const weyvoraStorage = new WeyvoraStorageService();
