'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from '@/lib/config';
import { hasAccessToken, refreshSession } from '@/lib/api';
import { useToast } from './toast';
import { useLang } from './lang';
import { useAuth } from './auth';

interface AdminCtx {
  soundOn: boolean;
  toggleSound: () => void;
  highlighted: Set<string>;
  connected: boolean;
}
const Ctx = createContext<AdminCtx | null>(null);

/**
 * Live admin feed. New orders trigger a toast, an optional chime, a highlight, and a refetch of orders and stats.
 * The socket authenticates with the same access token the API accepted.
 */
export function AdminRealtimeProvider({ children, token }: { children: ReactNode; token: () => string | null }) {
  const qc = useQueryClient();
  const { notify } = useToast();
  const { t } = useLang();
  const { user } = useAuth();
  const [soundOn, setSoundOn] = useState(true);
  const [connected, setConnected] = useState(false);
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    setSoundOn(localStorage.getItem('sf_admin_sound') !== 'off');
  }, []);

  const chime = useCallback(() => {
    try {
      const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return;
      audioRef.current ??= new Ctor();
      const ctx = audioRef.current!;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(880, ctx.currentTime);
      o.frequency.setValueAtTime(1175, ctx.currentTime + 0.15);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.5);
    } catch {}
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'ADMIN' || !hasAccessToken()) return;
    // The auth callback runs on every connect and reconnect, so a renewed token is always the one sent.
    const socket: Socket = io(SOCKET_URL, { auth: (cb) => cb({ token: token() }), transports: ['websocket', 'polling'] });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // The server closes the socket itself when the token expires or the account changes. Socket.IO does not
      // reconnect after a server-side close, so renew the session first. If that fails, the session listener signs the user out.
      if (reason === 'io server disconnect') {
        void refreshSession().then((ok) => {
          if (ok) socket.connect();
        });
      }
    });
    socket.on('order:new', (payload: { id: string; orderNumber: string }) => {
      notify(`${t('admin.orders.new')}: ${payload.orderNumber}`, 'success');
      setHighlighted((prev) => new Set(prev).add(payload.id));
      setTimeout(() => setHighlighted((prev) => { const n = new Set(prev); n.delete(payload.id); return n; }), 12_000);
      if (localStorage.getItem('sf_admin_sound') !== 'off') chime();
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-analytics'] });
    });
    socket.on('order:status', () => {
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-analytics'] });
    });
    socket.on('notification:new', () => qc.invalidateQueries({ queryKey: ['admin-notifications'] }));
    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [user, token, notify, t, qc, chime]);

  const toggleSound = useCallback(() => {
    setSoundOn((on) => {
      localStorage.setItem('sf_admin_sound', on ? 'off' : 'on');
      return !on;
    });
  }, []);

  const value = useMemo(() => ({ soundOn, toggleSound, highlighted, connected }), [soundOn, toggleSound, highlighted, connected]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminLive(): AdminCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdminLive must be used inside AdminRealtimeProvider');
  return v;
}
