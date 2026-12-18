import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}



let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
const sessionExpiredListeners = new Set<() => void>();

export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const hasAccessToken = () => !!accessToken;

/**
 * Subscribes to the moment the server refuses to renew the session (refresh rejected with 401 or 403).
 * Network failures do not count: a dropped connection does not mean the session has ended.
 * Returns an unsubscribe function.
 */
export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function expireSession() {
  accessToken = null;
  for (const listener of sessionExpiredListeners) listener();
}

/**
 * Renews the access token using the httpOnly refresh cookie. Concurrent callers share one request.
 * When the server rejects the refresh, the in-memory token is dropped and session listeners are told,
 * so the UI does not keep showing a signed-in state the server no longer accepts.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      let res: Response;
      try {
        res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
      } catch {
        return false; // network failure: keep the current state and let the next request decide
      }
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) expireSession();
        return false;
      }
      try {
        const body = (await res.json()) as { accessToken: string };
        accessToken = body.accessToken;
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** A plain object is sent as JSON. A FormData instance (file uploads) is sent as-is. */
  body?: unknown;
  cartToken?: string | null;
  auth?: boolean;
  signal?: AbortSignal;
}

/** Typed JSON client. Errors carry the backend's stable `code` so the UI can translate them. */
export async function api<T>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = {};
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (accessToken && opts.auth !== false) headers.Authorization = `Bearer ${accessToken}`;
  if (opts.cartToken) headers['X-Cart-Token'] = opts.cartToken;

  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    credentials: 'include',
    signal: opts.signal,
    cache: 'no-store',
  });

  if (res.status === 401 && accessToken && !retried && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, opts, true);
  }
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.code ?? 'ERROR', data.message ?? 'Request failed', data.details);
  }
  return data as T;
}

/** Used by the admin socket handshake only; the token is never stored in localStorage. */
export const getAccessTokenForSocket = (): string | null => accessToken;
