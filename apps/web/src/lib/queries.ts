'use client';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from './api';

export interface Money { toString(): string }
export interface ProductSize { id: string; nameAr: string; nameEn: string; priceDelta: string; isAvailable: boolean; sortOrder: number }
export interface ProductOption { id: string; nameAr: string; nameEn: string; additionalPrice: string; isAvailable: boolean }
export interface ProductGroup { id: string; nameAr: string; nameEn: string; type: 'SINGLE' | 'MULTIPLE'; isRequired: boolean; minSelect: number; maxSelect: number; isActive: boolean; options: ProductOption[] }
export interface Product {
  id: string; slug: string; nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string;
  basePrice: string; discountPrice: string | null; imageUrl: string | null;
  isActive: boolean; isAvailable: boolean; isFeatured: boolean; isBestseller: boolean; isNew: boolean; isPromotional: boolean;
  prepTimeMinutes: number | null; sortOrder: number;
  category: { id: string; slug: string; nameAr: string; nameEn: string };
  sizes: ProductSize[]; customizationGroups: ProductGroup[];
}
export interface Paged<T> { items: T[]; page: number; pageSize: number; total: number; totalPages: number }
export interface Category { id: string; slug: string; nameAr: string; nameEn: string; imageUrl: string | null; sortOrder: number }
export interface Offer {
  id: string; nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string;
  discountType: 'PERCENT' | 'FIXED'; value: string; minOrderValue: string; startsAt: string | null; endsAt: string | null;
  products: Array<{ id: string; slug: string; nameAr: string; nameEn: string }>;
  categories: Array<{ id: string; slug: string; nameAr: string; nameEn: string }>;
}
export interface Settings {
  nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string; logoUrl: string | null;
  phone: string | null; whatsappNumber: string | null; addressAr: string | null; addressEn: string | null;
  googleMapsUrl: string | null; workingHours: Record<string, { open: string; close: string; closed?: boolean }>;
  deliveryFee: string; minimumOrder: string; estimatedPrepMinutes: number; socialLinks: Record<string, string>;
  isOpen: boolean; closedMessageAr: string | null; closedMessageEn: string | null;
}

export const useSettings = () => useQuery<Settings, ApiError>({ queryKey: ['settings'], queryFn: () => api('/settings', { auth: false }) });
export const useCategories = () => useQuery<Category[], ApiError>({ queryKey: ['categories'], queryFn: () => api('/categories', { auth: false }) });
export const useOffers = () => useQuery<Offer[], ApiError>({ queryKey: ['offers'], queryFn: () => api('/offers/active', { auth: false }) });

export interface ProductFilters { categorySlug?: string; search?: string; flag?: 'featured' | 'bestseller' | 'new' | 'promotional'; page?: number; pageSize?: number }
export const useProducts = (f: ProductFilters) =>
  useQuery<Paged<Product>, ApiError>({
    queryKey: ['products', f],
    queryFn: () => {
      const q = new URLSearchParams();
      Object.entries(f).forEach(([k, v]) => v !== undefined && v !== '' && q.set(k, String(v)));
      return api(`/products?${q.toString()}`, { auth: false });
    },
  });

export const useProduct = (slug: string) =>
  useQuery<Product, ApiError>({ queryKey: ['product', slug], queryFn: () => api(`/products/${slug}`, { auth: false }), retry: false });

/** Accept a numeric string as money in JSON bodies, e.g. "2.500". */
export const isMoneyLike = (v: string) => /^\d+(\.\d{1,3})?$/.test(v);
