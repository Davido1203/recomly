export function apiBase() {
  return process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000';
}
export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}
export async function apiFetch(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const resp = await fetch(`${apiBase()}${path}`, { ...opts, headers });
  if (!resp.ok) {
    const err = await safeJson(resp);
    throw new Error(err?.error || `HTTP ${resp.status}`);
  }
  return safeJson(resp);
}
async function safeJson(resp) {
  const ct = resp.headers.get('content-type') || '';
  if (ct.includes('application/json')) return resp.json();
  return resp.text();
}
