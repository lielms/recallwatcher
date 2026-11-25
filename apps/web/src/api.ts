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

export const createGrocery = (body: NewGrocery) =>
  request<GroceryItem>('/groceries', { method: 'POST', body: JSON.stringify(body) });

export const deleteGrocery = (id: string) => request<void>(`/groceries/${id}`, { method: 'DELETE' });