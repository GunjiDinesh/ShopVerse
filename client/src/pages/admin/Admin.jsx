import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { IndianRupee, ShoppingBag, Users, Package, AlertTriangle, LayoutDashboard, Tag, Star, Image, Megaphone, ListOrdered, Layers, Store, TicketPercent } from 'lucide-react';
import { api, inr, fdate } from '../../api';
import { useAuth } from '../../context/Auth';
import { useToast } from '../../context/Toast';
import { Alert, Spinner, StatusBadge, Modal, Field, Stars } from '../../components/ui';
import { AdminProducts, AdminCategories, AdminCoupons, AdminBanners } from './Catalog';

const NAV = [['', 'Dashboard', LayoutDashboard], ['products', 'Products', Package], ['categories', 'Categories', Layers], ['orders', 'Orders', ListOrdered], ['customers', 'Customers', Users], ['coupons', 'Coupons', TicketPercent], ['reviews', 'Reviews', Star], ['banners', 'Banners', Image], ['notifications', 'Notifications', Megaphone]];
export default function Admin() {
  const { user } = useAuth();
  return (
    <>
      <header className="header"><div className="container bar"><Link to="/admin" className="logo">🛍️ ShopVerse <span className="badge">Admin</span></Link><div className="grow" /><span className="muted small desktop-only">{user.email}</span><Link to="/" className="btn sec sm"><Store size={16} /> View store</Link></div></header>
      <div className="container" style={{ padding: '20px 16px' }}><div className="shell">
        <nav className="side card" style={{ padding: 8 }} aria-label="Admin">{NAV.map(([to, n, Icon]) => <NavLink key={to} end={to === ''} to={to === '' ? '/admin' : `/admin/${to}`}><Icon size={18} /> {n}</NavLink>)}</nav>
        <div style={{ minWidth: 0 }}><Routes>
          <Route index element={<Dashboard />} /><Route path="products" element={<AdminProducts />} /><Route path="categories" element={<AdminCategories />} /><Route path="orders" element={<AdminOrders />} />
          <Route path="customers" element={<Customers />} /><Route path="coupons" element={<AdminCoupons />} /><Route path="reviews" element={<Reviews />} /><Route path="banners" element={<AdminBanners />} /><Route path="notifications" element={<Broadcast />} />
        </Routes></div>
      </div></div>
    </>
  );
}
const Stat = ({ icon: I, label, value, warn }) => <div className="card stat"><div className="ic" style={warn ? { background: '#fef3c7', color: '#92400e' } : {}}><I size={22} /></div><div><b>{value}</b><span className="muted small">{label}</span></div></div>;

function Dashboard() {
  const [s, setS] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api('/admin/stats').then(setS).catch((e) => setErr(e.message)); }, []);
  if (err) return <Alert>{err}</Alert>; if (!s) return <Spinner />;
  const max = Math.max(1, ...s.revenueByDay.map((d) => d.revenue)); const cmax = Math.max(1, ...s.categoryPerformance.map((c) => c.revenue));
  return (<>
    <h1>Dashboard</h1>
    <div className="stats"><Stat icon={IndianRupee} label="Revenue (paid orders)" value={inr(s.revenue)} /><Stat icon={ShoppingBag} label="Total orders" value={s.orders} /><Stat icon={Users} label="Customers" value={s.customers} /><Stat icon={Package} label="Active products" value={s.products} /><Stat icon={AlertTriangle} label={`Low stock (≤${s.lowStockThreshold})`} value={s.lowStock.length} warn /></div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', alignItems: 'start' }}>
      <div className="card"><h3>Revenue - last 14 days</h3>{s.revenueByDay.length === 0 ? <p className="muted">No paid orders in this period.</p> :
        <svg className="chart" viewBox={`0 0 ${s.revenueByDay.length * 40} 200`} preserveAspectRatio="none" role="img" aria-label="Revenue by day">{s.revenueByDay.map((d, i) => { const h = (d.revenue / max) * 160; return <g key={d.day}><rect x={i * 40 + 6} y={170 - h} width="28" height={h} rx="4" fill="#4f46e5"><title>{d.day}: {inr(d.revenue)} ({d.orders} orders)</title></rect><text x={i * 40 + 20} y="190" fontSize="9" textAnchor="middle" fill="#64748b">{d.day.slice(5)}</text></g>; })}</svg>}</div>
      <div className="card"><h3>Category performance</h3>{s.categoryPerformance.map((c) => <div key={c.name} className="mb"><div className="row between small"><span>{c.name}</span><b>{inr(c.revenue)}</b></div><div className="meter"><i style={{ width: `${(c.revenue / cmax) * 100}%`, background: '#4f46e5' }} /></div></div>)}</div>
      <div className="card"><h3>Popular products</h3>{s.popularProducts.map((p) => <div key={p.id} className="row mb"><img src={p.images[0]} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover' }} /><span className="grow small">{p.name}</span><span className="badge">{p.sold_count} sold</span></div>)}</div>
      <div className="card"><h3>Low-stock products</h3>{s.lowStock.length === 0 ? <p className="muted">All products are well stocked.</p> : s.lowStock.map((p) => <div key={p.id} className="row between small mb"><span>{p.name}</span><span className={`badge ${p.stock === 0 ? 'bad' : 'warn'}`}>{p.stock} left</span></div>)}<Link to="/admin/products" className="btn sec sm">Manage inventory</Link></div>
    </div>
    <div className="card mt" style={{ marginTop: 16 }}><h3>Recent orders</h3><div className="tablewrap"><table className="t"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Date</th></tr></thead><tbody>{s.recentOrders.map((o) => <tr key={o.id}><td><Link to="/admin/orders" style={{ color: 'var(--p)' }}>{o.order_no}</Link></td><td>{o.customer}</td><td>{inr(o.total)}</td><td><StatusBadge s={o.status} /></td><td>{fdate(o.created_at)}</td></tr>)}</tbody></table></div></div>
  </>);
}

function AdminOrders() {
  const [list, setList] = useState(null); const [f, setF] = useState(''); const [sel, setSel] = useState(null); const [err, setErr] = useState(''); const toast = useToast();
  const load = () => api('/admin/orders' + (f ? '?status=' + encodeURIComponent(f) : '')).then((r) => setList(r.orders)).catch((e) => setErr(e.message));
  useEffect(() => { setList(null); load(); }, [f]); // eslint-disable-line
  const open = async (id) => { try { setSel((await api('/admin/orders/' + id)).order); } catch (e) { toast(e.message, 'error'); } };
  const move = async (status) => { try { const r = await api(`/admin/orders/${sel.id}/status`, { method: 'PUT', body: { status } }); setSel({ ...sel, ...r.order }); toast(`Order marked ${status}. Customer notified.`); load(); } catch (e) { toast(e.message, 'error'); } };
  if (err) return <Alert>{err}</Alert>;
  return (<>
    <div className="row between wrap mb"><h1 style={{ margin: 0 }}>Orders</h1><select className="input" style={{ width: 'auto' }} value={f} onChange={(e) => setF(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'].map((s) => <option key={s}>{s}</option>)}</select></div>
    {!list ? <Spinner /> : <div className="card tablewrap"><table className="t"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th /></tr></thead><tbody>
      {list.length === 0 && <tr><td colSpan="7" className="muted">No orders found.</td></tr>}
      {list.map((o) => <tr key={o.id}><td><b>{o.order_no}</b></td><td>{o.customer}</td><td>{inr(o.total)}</td><td><span className="small">{o.payment_method.toUpperCase()}</span> <StatusBadge s={o.payment_status} /></td><td><StatusBadge s={o.status} />{o.return_requested ? <span className="badge warn">return req.</span> : null}</td><td className="small">{fdate(o.created_at)}</td><td><button className="btn sm sec" onClick={() => open(o.id)}>Manage</button></td></tr>)}</tbody></table></div>}
    {sel && <Modal title={`Order ${sel.order_no}`} onClose={() => setSel(null)}>
      <p><StatusBadge s={sel.status} /> <StatusBadge s={sel.payment_status} /> <span className="muted small">{sel.customer} · {sel.customer_email}</span></p>
      {sel.items.map((i) => <div key={i.id} className="row between small">{i.name} × {i.qty}<b>{inr(i.unit_price * i.qty)}</b></div>)}<p className="right"><b>Total {inr(sel.total)}</b></p>
      <p className="small muted">Ship to: {sel.address.full_name}, {sel.address.line1}, {sel.address.city} {sel.address.pincode}</p>
      {sel.return_requested ? <Alert type="info">Return requested: {sel.return_reason}</Alert> : null}
      <h3>Update status</h3>{sel.nextStatuses.length === 0 ? <p className="muted">This order is in a final state.</p> : <div className="row wrap">{sel.nextStatuses.map((s) => <button key={s} className={`btn sm ${s === 'Cancelled' ? 'danger' : ''}`} onClick={() => move(s)}>{s}</button>)}</div>}
      <h3 className="mt" style={{ marginTop: 16 }}>History</h3><ul className="timeline">{[...sel.events].reverse().map((e, i) => <li key={i}><b>{e.status}</b> <span className="muted small">{fdate(e.created_at)}{e.note ? ` - ${e.note}` : ''}</span></li>)}</ul></Modal>}
  </>);
}

function Customers() {
  const [u, setU] = useState(null); const toast = useToast();
  const load = () => api('/admin/users').then((r) => setU(r.users)).catch((e) => toast(e.message, 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const toggle = async (x) => { try { await api(`/admin/users/${x.id}/active`, { method: 'PUT', body: { active: !x.is_active } }); toast(x.is_active ? 'Account deactivated' : 'Account activated'); load(); } catch (e) { toast(e.message, 'error'); } };
  if (!u) return <Spinner />;
  return (<><h1>Customers</h1><div className="card tablewrap"><table className="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Orders</th><th>Spent</th><th>Joined</th><th /></tr></thead><tbody>{u.map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.email}</td><td><span className="badge grey">{x.role}</span></td><td>{x.orders}</td><td>{inr(x.spent)}</td><td className="small">{fdate(x.created_at)}</td><td>{x.role === 'customer' && <button className={`btn sm ${x.is_active ? 'sec' : ''}`} onClick={() => toggle(x)}>{x.is_active ? 'Deactivate' : 'Activate'}</button>}</td></tr>)}</tbody></table></div></>);
}

function Reviews() {
  const [r, setR] = useState(null); const toast = useToast();
  const load = () => api('/admin/reviews').then((x) => setR(x.reviews)).catch((e) => toast(e.message, 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const setStatus = async (x, status) => { await api(`/admin/reviews/${x.id}/status`, { method: 'PUT', body: { status } }); toast(`Review ${status}`); load(); };
  const del = async (x) => { if (!window.confirm('Delete this review permanently?')) return; await api(`/admin/reviews/${x.id}`, { method: 'DELETE' }); toast('Review deleted', 'info'); load(); };
  if (!r) return <Spinner />;
  return (<><h1>Review moderation</h1>{r.length === 0 && <p className="muted">No reviews yet.</p>}{r.map((x) => <div className="card mb" key={x.id}><div className="row between wrap"><div><Stars value={x.rating} /> <b>{x.title}</b> {x.status === 'hidden' && <span className="badge grey">hidden</span>}<div className="small">{x.body}</div><div className="muted small">{x.user_name} on {x.product_name} · {fdate(x.created_at)}</div></div>
    <div className="row"><button className="btn sec sm" onClick={() => setStatus(x, x.status === 'hidden' ? 'approved' : 'hidden')}>{x.status === 'hidden' ? 'Approve' : 'Hide'}</button><button className="btn danger sm" onClick={() => del(x)}>Delete</button></div></div></div>)}</>);
}

function Broadcast() {
  const toast = useToast(); const [f, setF] = useState({ title: '', message: '', link: '/products' }); const [err, setErr] = useState('');
  const send = async (e) => { e.preventDefault(); setErr(''); try { const r = await api('/admin/notifications', { method: 'POST', body: f }); toast(r.message); setF({ title: '', message: '', link: '/products' }); } catch (er) { setErr(er.message); } };
  return (<><h1>Promotional notifications</h1><div className="card" style={{ maxWidth: 560 }}><p className="muted small">Sends an in-app notification to every active customer. (New-product, order and shipping notifications are sent automatically.)</p><Alert>{err}</Alert>
    <form onSubmit={send}><Field label="Title"><input className="input" required minLength={3} maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Message"><textarea className="input" rows={3} required minLength={3} maxLength={300} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field><Field label="Link (path inside the store)"><input className="input" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></Field><button className="btn">Send to all customers</button></form></div></>);
}
