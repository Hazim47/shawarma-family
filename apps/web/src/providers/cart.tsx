'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';

export interface CartOption { id: string; nameAr: string; nameEn: string; groupNameAr: string; groupNameEn: string; additionalPrice: string }
export interface CartItem {
  id: string; productId: string; nameAr: string; nameEn: string; sizeId: string | null; sizeNameAr: string | null; sizeNameEn: string | null;
  options: CartOption[]; specialInstructions: string | null; quantity: number; unitPrice: string; lineTotal: string; offerDiscount: string;
}
export interface Cart { token: string; itemCount: number; subtotal: string; items: CartItem[] }

export interface AddItemInput { productId: string; sizeId?: string | null; optionIds: string[]; quantity: number; specialInstructions?: string }

interface CartCtx {
  token: string | null;
  cart: Cart | undefined;
  isLoading: boolean;
  error: ApiError | null;
  count: number;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  addItem: (input: AddItemInput) => Promise<void>;
  updateItem: (id: string, patch: Partial<{ quantity: number; sizeId: string | null; optionIds: string[]; specialInstructions: string }>) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  clear: () => Promise<void>;
  setToken: (t: string) => void;
}

const Ctx = createContext<CartCtx | null>(null);
const KEY = 'sf_cart';

export function CartProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [token, setTokenState] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setTokenState(localStorage.getItem(KEY));
  }, []);

  const setToken = useCallback((t: string) => {
    localStorage.setItem(KEY, t);
    setTokenState(t);
  }, []);

  /** Creates a guest cart on first use; a deleted/unknown cart is replaced transparently. */
  const ensureToken = useCallback(async (): Promise<string> => {
    if (token) return token;
    const { token: t } = await api<{ token: string }>('/cart', { method: 'POST', auth: false });
    setToken(t);
    return t;
  }, [token, setToken]);

  const query = useQuery<Cart, ApiError>({
    queryKey: ['cart', token],
    enabled: !!token,
    queryFn: async () => {
      try {
        return await api<Cart>('/cart', { cartToken: token, auth: false });
      } catch (e) {
        if (e instanceof ApiError && e.code === 'CART_NOT_FOUND') {
          localStorage.removeItem(KEY);
          setTokenState(null);
        }
        throw e;
      }
    },
    retry: (count, err) => err.code !== 'CART_NOT_FOUND' && count < 2,
  });

  const mutate = useMutation({
    mutationFn: async (fn: (t: string) => Promise<Cart>) => fn(await ensureToken()),
    onSuccess: (cart) => {
      qc.setQueryData(['cart', cart.token], cart);
      if (!token) setTokenState(cart.token);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['cart'] }),
  });

  const addItem = useCallback(
    async (input: AddItemInput) => {
      await mutate.mutateAsync((t) =>
        api<Cart>('/cart/items', { method: 'POST', body: { ...input, sizeId: input.sizeId ?? undefined }, cartToken: t, auth: false }),
      );
    },
    [mutate],
  );

  const updateItem = useCallback(
    async (id: string, patch: Partial<{ quantity: number; sizeId: string | null; optionIds: string[]; specialInstructions: string }>) => {
      if (!token) return;
      await mutate.mutateAsync((t) => api<Cart>(`/cart/items/${id}`, { method: 'PATCH', body: patch, cartToken: t, auth: false }));
    },
    [mutate, token],
  );

  const removeItem = useCallback(
    async (id: string) => {
      if (!token) return;
      await mutate.mutateAsync((t) => api<Cart>(`/cart/items/${id}`, { method: 'DELETE', cartToken: t, auth: false }));
    },
    [mutate, token],
  );

  const clear = useCallback(async () => {
    if (!token) return;
    await mutate.mutateAsync((t) => api<Cart>('/cart/items', { method: 'DELETE', cartToken: t, auth: false }));
  }, [mutate, token]);

  const value = useMemo<CartCtx>(
    () => ({
      token,
      cart: query.data,
      isLoading: query.isLoading,
      error: query.error ?? null,
      count: query.data?.itemCount ?? 0,
      drawerOpen,
      setDrawerOpen,
      addItem,
      updateItem,
      removeItem,
      clear,
      setToken,
    }),
    [token, query.data, query.isLoading, query.error, drawerOpen, addItem, updateItem, removeItem, clear, setToken],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCart must be used inside CartProvider');
  return v;
}
