import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from './Auth';
import { useToast } from './Toast';
const Ctx = createContext(null);
export const useShop = () => useContext(Ctx);
const GUEST = 'sv_guest_cart';
const readGuest = () => { try { return JSON.parse(localStorage.getItem(GUEST)) || []; } catch { return []; } };

// Cart + wishlist. Logged-in users: stored in the database. Guests: kept in localStorage and merged into the account at login.
export function ShopProvider({ children }) {
  const { user, ready } = useAuth();
  const toast = useToast();
  const [cart, setCart] = useState({ items: [], totals: null, count: 0 });
  const [wish, setWish] = useState([]);
  const [busy, setBusy] = useState(false);
  const merged = useRef(null);
  const [syncing, setSyncing] = useState(false);
  // true from the moment a user logs in with a guest cart until the merge finishes (pages that read the cart should wait)
  const pendingMerge = !!user && merged.current !== user.id && readGuest().length > 0;

  const guestCart = (items) => ({ items, count: items.reduce((s, i) => s + i.qty, 0), totals: { subtotal: items.reduce((s, i) => s + i.unit_price * i.qty, 0) } });
  const refresh = useCallback(async (q = '') => {
    if (!user) return setCart(guestCart(readGuest()));
    const r = await api('/cart' + q);
    setCart(r);
    return r;
  }, [user]);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      if (!user) { merged.current = null; setWish([]); return setCart(guestCart(readGuest())); }
      try {
        const g = readGuest();
        if (g.length && merged.current !== user.id) {
          merged.current = user.id; setSyncing(true);
          const r = await api('/cart/merge', { method: 'POST', body: { items: g.map((i) => ({ productId: i.product_id, qty: i.qty, variant: i.variant })) } });
          localStorage.removeItem(GUEST);
          setCart(r);
          toast('Your cart has been synced to your account', 'info');
          r.skipped?.forEach((m) => toast(m, 'error'));
        } else await refresh();
        setWish((await api('/wishlist')).products.map((p) => p.id));
      } catch (e) { toast(e.message, 'error'); } finally { setSyncing(false); }
    })();
  }, [user, ready]); // eslint-disable-line

  const add = async (product, qty = 1, variant = '') => {
    setBusy(true);
    try {
      if (user) setCart(await api('/cart', { method: 'POST', body: { productId: product.id, qty, variant } }));
      else {
        if (product.stock <= 0) throw new Error(`${product.name} is out of stock`);
        const g = readGuest(); const ex = g.find((i) => i.product_id === product.id && i.variant === variant);
        if ((ex ? ex.qty : 0) + qty > product.stock) throw new Error(`Only ${product.stock} unit(s) available`);
        if (ex) ex.qty += qty;
        else g.push({ id: `g${product.id}-${variant}`, product_id: product.id, name: product.name, slug: product.slug, brand: product.brand, image: product.images[0], variant, qty, stock: product.stock, mrp: product.price, unit_price: product.sale_price, discount_percent: product.discount_percent });
        localStorage.setItem(GUEST, JSON.stringify(g)); setCart(guestCart(g));
      }
      toast('Added to cart');
      return true;
    } catch (e) { toast(e.message, 'error'); return false; } finally { setBusy(false); }
  };
  const setQty = async (line, qty) => {
    try {
      if (user) setCart(await api(`/cart/${line.id}`, { method: 'PUT', body: { qty } }));
      else { const g = readGuest().map((i) => (i.id === line.id ? { ...i, qty: Math.min(qty, i.stock) } : i)); localStorage.setItem(GUEST, JSON.stringify(g)); setCart(guestCart(g)); }
    } catch (e) { toast(e.message, 'error'); }
  };
  const remove = async (line) => {
    try {
      if (user) setCart(await api(`/cart/${line.id}`, { method: 'DELETE' }));
      else { const g = readGuest().filter((i) => i.id !== line.id); localStorage.setItem(GUEST, JSON.stringify(g)); setCart(guestCart(g)); }
      toast('Removed from cart', 'info');
    } catch (e) { toast(e.message, 'error'); }
  };
  const toggleWish = async (product) => {
    if (!user) { toast('Please log in to use your wishlist', 'info'); return false; }
    const has = wish.includes(product.id);
    try {
      const r = await api(`/wishlist/${product.id}`, { method: has ? 'DELETE' : 'POST' });
      setWish(r.products.map((p) => p.id));
      toast(has ? 'Removed from wishlist' : 'Saved to wishlist', has ? 'info' : 'success');
    } catch (e) { toast(e.message, 'error'); }
  };
  return <Ctx.Provider value={{ syncing: syncing || pendingMerge, cart, refresh, add, setQty, remove, wish, toggleWish, busy }}>{children}</Ctx.Provider>;
}
