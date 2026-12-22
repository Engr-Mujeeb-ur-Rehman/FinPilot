import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ApiRequestError,
  changePasswordRequest,
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  registerRequest,
  setAuthToken,
  setUnauthorizedHandler,
  updateProfileRequest,
} from '../services/api';
import { AuthResponse, AuthUser } from '../types/finpilot';
import { useAppData } from './AppDataContext';

export type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

interface StoredSession {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  isAdmin: boolean;
  /** Short message shown on the sign-in screen after a forced sign-out. */
  notice: string | null;
  clearNotice: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { fullName: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (fullName: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isExpired(expiresAt: string): boolean {
  const ts = Date.parse(expiresAt);
  return Number.isNaN(ts) || ts <= Date.now();
}

function forcedSignOutMessage(code?: string): string {
  switch (code) {
    case 'TOKEN_EXPIRED':
      return 'Your session expired. Please sign in again.';
    case 'ACCOUNT_DISABLED':
      return 'This account has been disabled by an administrator.';
    default:
      return 'Your session ended. Please sign in again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const {
    hydrated,
    apiBaseUrl,
    testBackendConnection,
    openUserWorkspace,
    syncAuthenticatedWorkspace,
    clearUserWorkspace,
  } = useAppData();
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const restoredRef = useRef<string | null>(null);
  const legacyKey = `finpilot.authSession.v2:${apiBaseUrl}`;
  const sessionKey = Platform.OS === 'web' ? legacyKey
    : 'finpilot.v3.' + Array.from(apiBaseUrl, c => c.charCodeAt(0).toString(16)).join('-');
  const sessionRevision = useRef(0);

  const persist = useCallback(async (next: StoredSession | null) => {
    ++sessionRevision.current;
    if (!next) clearUserWorkspace();
    setAuthToken(next?.token ?? null, apiBaseUrl);
    setSession(next);
    setStatus(next ? 'signedIn' : 'signedOut');
    try {
      if (next) {
        if (Platform.OS === 'web') await AsyncStorage.setItem(sessionKey, JSON.stringify(next));
        else await SecureStore.setItemAsync(sessionKey, JSON.stringify(next));
      } else {
        if (Platform.OS === 'web') await AsyncStorage.removeItem(sessionKey);
        else await SecureStore.deleteItemAsync(sessionKey);
      }
    } catch {
      // Non-fatal: session simply won't survive an app restart.
    }
  }, [apiBaseUrl, clearUserWorkspace, sessionKey]);

  const adoptAuthResponse = useCallback(
    async (response: AuthResponse, fresh = false) => {
      setNotice(null);
      await openUserWorkspace(response.user, fresh);
      await persist({
        token: response.access_token,
        expiresAt: response.expires_at,
        user: response.user,
      });
      // A successful connection refreshes this account's portfolio and preferences.
      testBackendConnection().catch(() => {});
    },
    [openUserWorkspace, persist, testBackendConnection],
  );

  // Any authenticated request that returns 401 signs the user out.
  useEffect(() => {
    setUnauthorizedHandler((code) => {
      setNotice(forcedSignOutMessage(code));
      persist(null);
    });
    return () => setUnauthorizedHandler(null);
  }, [persist]);

  // Restore a saved session once the API base URL has been hydrated.
  useEffect(() => {
    if (!hydrated || restoredRef.current === sessionKey) return;
    restoredRef.current = sessionKey;
    const revision = ++sessionRevision.current;
    setAuthToken(null, apiBaseUrl);
    setSession(null);
    setStatus('restoring');
    clearUserWorkspace();

    (async () => {
      let stored: StoredSession | null = null;
      try {
        // Discard plaintext native sessions and ask for a fresh login after upgrade.
        if (Platform.OS !== 'web') await AsyncStorage.removeItem(legacyKey);
        const raw = Platform.OS === 'web' ? await AsyncStorage.getItem(sessionKey)
          : await SecureStore.getItemAsync(sessionKey);
        stored = raw ? (JSON.parse(raw) as StoredSession) : null;
      } catch {
        stored = null;
      }

      if (revision !== sessionRevision.current) return;
      if (!stored?.token || !stored.user || isExpired(stored.expiresAt)) {
        if (stored) setNotice('Your session expired. Please sign in again.');
        await persist(null);
        return;
      }

      // Optimistically restore so the app works offline, then re-validate.
      await openUserWorkspace(stored.user);
      if (revision !== sessionRevision.current) return;
      setAuthToken(stored.token, apiBaseUrl);
      setSession(stored);
      setStatus('signedIn');
      try {
        const freshUser = await fetchCurrentUser(apiBaseUrl);
        if (revision !== sessionRevision.current) return;
        await persist({ ...stored, user: freshUser });
        syncAuthenticatedWorkspace().catch(() => {});
      } catch {
        // 401 is handled by the unauthorized handler; offline keeps the cached user.
      }
    })();
  }, [hydrated, apiBaseUrl, legacyKey, sessionKey, clearUserWorkspace, openUserWorkspace, persist, syncAuthenticatedWorkspace]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const response = await loginRequest(apiBaseUrl, email.trim(), password);
      await adoptAuthResponse(response);
    },
    [apiBaseUrl, adoptAuthResponse],
  );

  const signUp = useCallback(
    async (input: { fullName: string; email: string; password: string }) => {
      const response = await registerRequest(apiBaseUrl, {
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        password: input.password,
      });
      await adoptAuthResponse(response, true);
    },
    [apiBaseUrl, adoptAuthResponse],
  );

  const signOut = useCallback(async () => {
    try {
      await logoutRequest(apiBaseUrl);
    } catch {
      // Still sign out locally if the server is unreachable.
    }
    setNotice(null);
    await persist(null);
  }, [apiBaseUrl, persist]);

  const refreshUser = useCallback(async () => {
    if (!session) return;
    const freshUser = await fetchCurrentUser(apiBaseUrl);
    await persist({ ...session, user: freshUser });
  }, [apiBaseUrl, persist, session]);

  const updateProfile = useCallback(
    async (fullName: string) => {
      if (!session) return;
      const updated = await updateProfileRequest(apiBaseUrl, fullName.trim());
      await persist({ ...session, user: updated });
    },
    [apiBaseUrl, persist, session],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await changePasswordRequest(apiBaseUrl, currentPassword, newPassword);
    },
    [apiBaseUrl],
  );

  const clearNotice = useCallback(() => setNotice(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      isAdmin: session?.user.role === 'admin',
      notice,
      clearNotice,
      signIn,
      signUp,
      signOut,
      refreshUser,
      updateProfile,
      changePassword,
    }),
    [
      status,
      session,
      notice,
      clearNotice,
      signIn,
      signUp,
      signOut,
      refreshUser,
      updateProfile,
      changePassword,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

/** Turn an API error into a short, user-facing sentence. */
export function describeAuthError(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.isOffline && !err.status) {
      return 'Cannot reach the FinPilot server. Check the server address below and that the backend is running.';
    }
    return err.message;
  }
  return 'Something went wrong. Please try again.';
}
