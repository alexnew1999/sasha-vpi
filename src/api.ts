import type { State, TKey } from './types';
export const getToken = () => localStorage.getItem('token');
export const setToken = (t: string | null) => (t ? localStorage.setItem('token', t) : localStorage.removeItem('token'));

async function req<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && getToken()) { setToken(null); location.reload(); }
  if (!r.ok) throw new Error(data.error || r.statusText);
  return data as T;
}
const e = encodeURIComponent;
export const api = {
  login: (name: string, password: string) => req<{ token: string }>('POST', '/api/login', { name, password }),
  adminLogin: (masterPassword: string) => req<{ token: string }>('POST', '/api/admin/login', { masterPassword }),
  publicPlayers: () => req<{ name: string; country: string }[]>('GET', '/api/players/public'),
  state: () => req<State>('GET', '/api/state'),
  saveOrders: (o: unknown) => req('PUT', '/api/orders', o),
  patchRow: (t: TKey, key: string, b: unknown) => req('PATCH', `/api/admin/${t}/${e(key)}`, b),
  addRow: (t: TKey, b: unknown) => req('POST', `/api/admin/${t}`, b),
  delRow: (t: TKey, key: string) => req('DELETE', `/api/admin/${t}/${e(key)}`),
  patchGame: (b: unknown) => req('PATCH', '/api/admin/game', b),
  endTurn: () => req<{ turn: number }>('POST', '/api/admin/end-turn'),
};
