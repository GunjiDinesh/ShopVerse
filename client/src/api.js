const KEY = 'sv_token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and that the API is running.');
  }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (res.status === 401 && t) window.dispatchEvent(new Event('sv:session-expired'));
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
export async function openInvoice(orderId) {
  const w = window.open('', '_blank');
  const res = await fetch(`/api/orders/${orderId}/invoice`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) { w?.close(); throw new Error('Could not load invoice'); }
  const html = await res.text();
  w.document.open(); w.document.write(html); w.document.close();
}
export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const fdate = (s) => new Date(s.replace(' ', 'T') + (s.includes('T') ? '' : 'Z')).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
