/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.addScope('email');
googleAuthProvider.addScope('profile');

const persistenceReadyPromise: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserLocalPersistence).catch(() => undefined)
    : Promise.resolve();

const redirectResultPromise: Promise<void> =
  typeof window !== 'undefined'
    ? persistenceReadyPromise
        .then(() => getRedirectResult(auth))
        .then(() => undefined)
        .catch(() => undefined)
    : Promise.resolve();

export async function getCurrentAuthUser(): Promise<User | null> {
  await persistenceReadyPromise;
  await redirectResultPromise;
  await auth.authStateReady();
  return auth.currentUser;
}

export async function signInWithGoogle(): Promise<User | null> {
  await persistenceReadyPromise;
  try {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    return credential.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleAuthProvider);
      return null;
    }
    throw err;
  }
}

export const logOut = () => signOut(auth);

export function subscribeToAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function getOptionalIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const user = await getCurrentAuthUser();
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const user = await getCurrentAuthUser();
  if (!user) {
    throw new Error('Please sign in with Google to access your merchant workspace.');
  }

  const sendWithToken = async (token: string): Promise<Response> => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };

  const token = await user.getIdToken();
  const response = await sendWithToken(token);
  if (response.status === 401) {
    const refreshedToken = await user.getIdToken(true);
    return sendWithToken(refreshedToken);
  }
  return response;
}
