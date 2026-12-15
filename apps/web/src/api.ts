export type GroceryItem = {
  id: string;
  name: string;
  brand: string | null;
  store: string;
  purchaseDate: string;
  upc: string | null;
  lotCode: string | null;
  expirationDate: string | null;
  quantity: number;
  status: 'MONITORING' | 'CONSUMED';
};

export type NewGrocery = {
  name: string;
  brand: string;
  store: string;
  purchaseDate: string;
  upc: string;
  quantity: number;
  lotCode?: string;
  expirationDate?: string;
};

type ApiIssue = { path: string; message: string };

export class ApiError extends Error {
  status: number;
  issues: ApiIssue[];
  constructor(status: number, issues: ApiIssue[] = []) {
    super(`API error ${status}`);
    this.status = status;
    this.issues = issues;
  }
}

export type AlertTier = 'CONFIRMED' | 'POSSIBLE' | 'SAME_PRODUCT_LOT_UNLISTED' | 'UNLIKELY';

// One human-readable explanation produced by the matcher.
export type AlertReason = { code: string; detail: string };

export type RecallAlert = {
  id: string;
  tier: AlertTier;
  reasons: AlertReason[];
  createdAt: string;
  readAt: string | null;
  item: {
    id: string;
    name: string;
    brand: string | null;
    lotCode: string | null;
    expirationDate: string | null;
  };
  recall: {
    id: string;
    source: 'FDA' | 'FSIS';
    productDescription: string;
    reason: string;
    classification: string | null;
    sourceUrl: string | null;
    announcedAt: string;
    upcs: string[];
    lotCodes: string[];
    bestByDates: string[];
  };
};

export type RefreshSummary = { created: number; updated: number; unchanged: number; removed: number };

// The caller's alerts, strongest tier first.
export const listAlerts = () => request<{ alerts: RecallAlert[] }>('/alerts').then((r) => r.alerts);

// Re-runs matching on the server for the caller's monitored items.
export const refreshAlerts = () => request<RefreshSummary>('/alerts/refresh', { method: 'POST' });

// TEMPORARY stand-in for login. Visiting /?as=someone@example.com acts as that user,
// which lets each Playwright test use its own isolated data.
const userEmail = new URLSearchParams(window.location.search).get('as') ?? 'demo@example.com';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'x-user-email': userEmail,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.issues ?? []);
  if (data === null) throw new ApiError(res.status); // 200 but not JSON, e.g. a misconfigured proxy
  return data as T;
}

export const listGroceries = (q: string) =>
  request<GroceryItem[]>(`/groceries${q ? `?q=${encodeURIComponent(q)}` : ''}`);

// Creates an item. Empty optional fields are left out so the API sees "not provided", not "".
export const createGrocery = (body: NewGrocery) => {
  const { lotCode, expirationDate, ...rest } = body;
  const payload = {
    ...rest,
    ...(lotCode ? { lotCode } : {}),
    ...(expirationDate ? { expirationDate } : {}),
  };
  return request<GroceryItem>('/groceries', { method: 'POST', body: JSON.stringify(payload) });
};

export const deleteGrocery = (id: string) => request<void>(`/groceries/${id}`, { method: 'DELETE' });