import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api';
import { useToast } from './Toast';
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const toast = useToast();
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me').then((r) => setUser(r.user)).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);
  const logout = useCallback((msg) => { setToken(null); setUser(null); if (msg) toast(msg, 'info'); }, [toast]);
  useEffect(() => {
    const h = () => logout('Your session expired. Please log in again.');
    window.addEventListener('sv:session-expired', h);
    return () => window.removeEventListener('sv:session-expired', h);
  }, [logout]);
  const finish = (r) => { setToken(r.token); setUser(r.user); return r.user; };
  const login = async (email, password) => finish(await api('/auth/login', { method: 'POST', body: { email, password } }));
  const register = async (name, email, password) => finish(await api('/auth/register', { method: 'POST', body: { name, email, password } }));
  return <Ctx.Provider value={{ user, setUser, ready, login, register, logout }}>{children}</Ctx.Provider>;
}
