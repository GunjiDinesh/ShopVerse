import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, Heart, Bell, User, LogOut, Package, LayoutDashboard, Menu } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/Auth';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';

function SearchBox() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const box = useRef();
  useEffect(() => { // debounced live suggestions from the backend
    if (q.trim().length < 2) return setRes(null);
    const t = setTimeout(() => api('/products/suggest?q=' + encodeURIComponent(q.trim())).then(setRes).catch(() => setRes(null)), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { const h = (e) => !box.current?.contains(e.target) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const go = (e) => { e.preventDefault(); if (q.trim()) { setOpen(false); nav('/products?q=' + encodeURIComponent(q.trim())); } };
  return (
    <form className="search" ref={box} onSubmit={go} role="search">
      <Search size={18} />
      <input className="input" placeholder="Search products, brands and categories" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} aria-label="Search" />
      {open && res && (res.suggestions.length > 0 || res.categories?.length > 0) && (
        <div className="suggest">
          {res.categories?.map((c) => <Link key={c.slug} to={`/products?category=${c.slug}`} onClick={() => setOpen(false)}>🗂️ <span>in <b>{c.name}</b></span></Link>)}
          {res.suggestions.map((p) => <Link key={p.id} to={`/products/${p.slug}`} onClick={() => setOpen(false)}><img src={p.image} alt="" /><span className="grow">{p.name}<br /><span className="muted small">{p.brand}</span></span></Link>)}
        </div>
      )}
      {open && res && res.suggestions.length === 0 && !res.categories?.length && <div className="suggest"><div className="muted" style={{ padding: 12 }}>No matches for "{q}"</div></div>}
    </form>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { cart, wish } = useShop();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [cats, setCats] = useState([]);
  const [unread, setUnread] = useState(0);
  const [menu, setMenu] = useState(false);
  useEffect(() => { api('/categories').then((r) => setCats(r.categories)).catch(() => {}); }, []);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    if (!user) return setUnread(0);
    const load = () => api('/notifications').then((r) => setUnread(r.unread)).catch(() => {});
    load(); const t = setInterval(load, 45000); window.addEventListener('sv:notif', load);
    return () => { clearInterval(t); window.removeEventListener('sv:notif', load); };
  }, [user, loc.pathname]);
  const params = new URLSearchParams(loc.search);
  return (
    <>
      <div className="topbar">Free shipping on orders above ₹499 · Demo store - sample data only, no real payments</div>
      <header className="header">
        <div className="container bar">
          <Link to="/" className="logo">🛍️ ShopVerse</Link>
          <SearchBox />
          <div className="icons">
            <Link to="/account/wishlist" className="iconbtn" aria-label="Wishlist"><Heart size={21} />{wish.length > 0 && <span className="dot">{wish.length}</span>}</Link>
            {user && <Link to="/account/notifications" className="iconbtn" aria-label="Notifications"><Bell size={21} />{unread > 0 && <span className="dot">{unread}</span>}</Link>}
            <Link to="/cart" className="iconbtn" aria-label="Cart"><ShoppingCart size={21} />{cart.count > 0 && <span className="dot">{cart.count}</span>}</Link>
            {user ? (
              <div className="menu">
                <button className="iconbtn" onClick={() => setMenu(!menu)} aria-label="Account menu" aria-expanded={menu}><User size={21} /></button>
                {menu && <div className="dropdown">
                  <div style={{ padding: '8px 12px' }}><b>{user.name}</b><div className="muted small">{user.email}</div></div>
                  {user.role === 'admin' && <Link to="/admin"><LayoutDashboard size={16} /> Admin dashboard</Link>}
                  <Link to="/account"><User size={16} /> My account</Link>
                  <Link to="/account/orders"><Package size={16} /> My orders</Link>
                  <button onClick={() => { logout('Logged out'); nav('/'); }}><LogOut size={16} /> Log out</button>
                </div>}
              </div>
            ) : <Link to="/login" className="btn sm" state={{ from: loc.pathname + loc.search }}>Log in</Link>}
          </div>
        </div>
      </header>
      <nav className="catnav" aria-label="Categories"><div className="container">
        <NavLink to="/products" end className={() => (loc.pathname === '/products' && !params.get('category') ? 'active' : '')}>All</NavLink>
        {cats.map((c) => <Link key={c.id} to={`/products?category=${c.slug}`} className={params.get('category') === c.slug ? 'active' : ''}>{c.name}</Link>)}
        <Link to="/products?sort=discount" className={params.get('sort') === 'discount' ? 'active' : ''} style={{ color: 'var(--bad)' }}>🔥 Offers</Link>
      </div></nav>
      <main className="container" style={{ paddingTop: 20, minHeight: '60vh' }}><Outlet /></main>
      <Footer />
    </>
  );
}

function Footer() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const sub = async (e) => {
    e.preventDefault();
    try { const r = await api('/subscribe', { method: 'POST', body: { email } }); toast(r.message); setEmail(''); } catch (er) { toast(er.message, 'error'); }
  };
  return (
    <footer className="footer"><div className="container">
      <div className="fgrid">
        <div><h4>🛍️ ShopVerse</h4><p className="small">A full-stack demo e-commerce platform. All products, prices and reviews are sample data. Payments are simulated.</p></div>
        <div><h4>Shop</h4><Link to="/products">All products</Link><Link to="/products?sort=newest">New arrivals</Link><Link to="/products?sort=discount">Offers</Link></div>
        <div><h4>Account</h4><Link to="/account">My account</Link><Link to="/account/orders">Orders</Link><Link to="/account/wishlist">Wishlist</Link></div>
        <div><h4>Newsletter</h4><form onSubmit={sub} className="row"><input className="input" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email for newsletter" /><button className="btn">Join</button></form></div>
      </div>
      <p className="small" style={{ marginTop: 24, opacity: .7 }}>© {new Date().getFullYear()} ShopVerse demo. Not a real store.</p>
    </div></footer>
  );
}
