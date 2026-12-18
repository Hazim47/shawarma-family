import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, onSessionExpired, refreshSession, setAccessToken } from './api';

function jsonResponse(status: number, body: unknown) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let unsubscribe: (() => void) | null = null;

beforeEach(() => {
  setAccessToken(null);
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
  vi.unstubAllGlobals();
});

describe('session expiry', () => {
  it('tells listeners and drops the token when the server rejects the refresh with 401', async () => {
    const expired = vi.fn();
    unsubscribe = onSessionExpired(expired);
    setAccessToken('old-token');
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 'TOKEN_INVALID', message: 'expired' })) // first request
      .mockResolvedValueOnce(jsonResponse(401, { code: 'REFRESH_REVOKED', message: 'revoked' })); // refresh

    const err = await api('/customers/me').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(expired).toHaveBeenCalledTimes(1);

    // The next call does not try to refresh again: there is no session left to refresh.
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { code: 'UNAUTHENTICATED', message: 'Missing access token' }));
    await expect(api('/customers/me')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringContaining('/customers/me')]);
  });

  it('treats a 403 refresh response as an ended session too', async () => {
    const expired = vi.fn();
    unsubscribe = onSessionExpired(expired);
    fetchMock.mockResolvedValueOnce(jsonResponse(403, { code: 'FORBIDDEN', message: 'no' }));
    await expect(refreshSession()).resolves.toBe(false);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('does not end the session on a network failure', async () => {
    const expired = vi.fn();
    unsubscribe = onSessionExpired(expired);
    setAccessToken('still-good');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(refreshSession()).resolves.toBe(false);
    expect(expired).not.toHaveBeenCalled();
  });

  it('stops notifying a listener after it unsubscribes', async () => {
    const expired = vi.fn();
    const stop = onSessionExpired(expired);
    stop();
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { code: 'REFRESH_REVOKED', message: 'x' }));
    await refreshSession();
    expect(expired).not.toHaveBeenCalled();
  });
});

describe('token renewal', () => {
  it('shares one refresh request between concurrent callers', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { accessToken: 'new' }));
    const results = await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(results).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries the original request once with the renewed token', async () => {
    setAccessToken('expired');
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 'TOKEN_INVALID', message: 'expired' }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'fresh' }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await expect(api<{ ok: boolean }>('/customers/me')).resolves.toEqual({ ok: true });
    const retried = fetchMock.mock.calls[2][1] as RequestInit;
    expect((retried.headers as Record<string, string>).Authorization).toBe('Bearer fresh');
  });

  it('does not loop when the retried request is also unauthorized', async () => {
    setAccessToken('expired');
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 'TOKEN_INVALID', message: 'expired' }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'fresh' }))
      .mockResolvedValueOnce(jsonResponse(401, { code: 'TOKEN_INVALID', message: 'expired' }));
    await expect(api('/customers/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not try to refresh the auth routes themselves', async () => {
    setAccessToken('x');
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { code: 'INVALID_CREDENTIALS', message: 'bad' }));
    await expect(api('/auth/login', { method: 'POST', body: {}, auth: false })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('request bodies', () => {
  it('sends a FormData body as-is, without a JSON content type', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { url: 'https://img.example/a.jpg' }));
    const form = new FormData();
    form.append('file', new Blob(['x'], { type: 'image/png' }), 'a.png');
    await api('/admin/uploads/image?folder=products', { method: 'POST', body: form });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(form);
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('sends a plain object as JSON', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await api('/cart', { method: 'POST', body: { a: 1 }, auth: false });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe('{"a":1}');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });
});
