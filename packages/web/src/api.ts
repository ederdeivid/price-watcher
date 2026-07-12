const BASE = '/api';

export interface Product {
  id: string;
  title: string;
  imageUrl: string;
  productUrl: string;
  averagePrice: number;
  discountPercent: number;
  currentPrice: number | null;
  lowestPriceSeen: number | null;
  status: 'watching' | 'buying' | 'purchased' | 'paused' | 'error';
  autoBuyEnabled: boolean;
  purchasedAt: string | null;
  purchasedPrice: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PriceHistory {
  id: number;
  productId: string;
  price: number;
  checkedAt: string;
}

export interface PurchaseHistory {
  id: number;
  productId: string;
  pricePaid: number;
  purchasedAt: string;
  status: 'success' | 'failed';
  notes: string | null;
}

export interface Notification {
  id: number;
  productId: string;
  type: 'good_price' | 'purchase_success' | 'purchase_failed';
  price: number;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface Settings {
  id: number;
  pollingIntervalNormalMs: number;
  pollingIntervalPromoMs: number;
  promoModeEnabled: boolean;
  currency: string;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  products: {
    list: () => request<Product[]>('/products'),
    get: (id: string) =>
      request<{ product: Product; history: PriceHistory[]; purchases: PurchaseHistory[] }>(
        `/products/${id}`
      ),
    create: (data: { input: string; averagePrice: number; discountPercent: number }) =>
      request<Product>('/products', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<Product>) =>
      request<Product>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<void>(`/products/${id}`, { method: 'DELETE' }),
  },
  settings: {
    get: () => request<Settings>('/settings'),
    update: (data: Partial<Settings>) =>
      request<Settings>('/settings', { method: 'PATCH', body: JSON.stringify(data) }),
  },
  notifications: {
    list: () => request<Notification[]>('/notifications'),
    markRead: (id: number) =>
      request<void>(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () => request<void>('/notifications/read-all', { method: 'POST' }),
  },
  buyer: {
    login: () => request<{ message: string }>('/buyer/login', { method: 'POST' }),
  },
};
