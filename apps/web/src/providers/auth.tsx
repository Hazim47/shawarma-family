'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api, setAccessToken, refreshSession, onSessionExpired } from '@/lib/api';

/** Shared across tabs of one browser, so a logout or an expired session clears every open tab. */
export const SESSION_EVENT_KEY = 'sf_session_event';
const broadcastSession = (kind: 'logout' | 'expired') => {
  try {
    localStorage.setItem(SESSION_EVENT_KEY, `${kind}:${Date.now()}`);
  } catch {
    // Storage can be unavailable (private mode, blocked cookies). The refresh cookie still ends the session on the server.
  }
};

export interface SessionUser {
  id: string;
  email: string;
  role: 'ADMIN' | 'CUSTOMER';
}

interface AuthCtx {
  user: SessionUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  register: (input: { email: string; password: string; fullName: string; phone: string }) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

/** Access token lives in memory only; the refresh token is an httpOnly cookie restored on load. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  // The API refused to renew the session: clear the signed-in state here and in every other tab.
  useEffect(() => {
    return onSessionExpired(() => {
      setUser(null);
      broadcastSession('expired');
    });
  }, []);

  // Another tab logged out or its session expired: follow it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_EVENT_KEY || !e.newValue) return;
      setAccessToken(null);
      setUser(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (await refreshSession()) {
        try {
          const me = await api<SessionUser>('/auth/me');
          if (!cancelled) setUser(me);
        } catch {
          if (!cancelled) setUser(null);
        }
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<{ accessToken: string; user: SessionUser }>('/auth/login', { method: 'POST', body: { email, password }, auth: false });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (input: { email: string; password: string; fullName: string; phone: string }) => {
    const res = await api<{ accessToken: string; user: SessionUser }>('/auth/register', { method: 'POST', body: input, auth: false });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
      setUser(null);
      broadcastSession('logout');
    }
  }, []);

  const value = useMemo(() => ({ user, ready, login, register, logout }), [user, ready, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
