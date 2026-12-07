import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MapPin, Bell, Star as StarI, Clock, Trash2, ShoppingCart } from 'lucide-react';
import { api, fdate } from '../../api';
import { useShop } from '../../context/Shop';
import { useToast } from '../../context/Toast';
import ProductCard from '../../components/ProductCard';
import AddressForm from '../../components/AddressForm';
import { Alert, Empty, Spinner, Stars, GridSkeleton } from '../../components/ui';

function useLoad(path, key) {
  const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api(path).then((r) => setD(r[key])).catch((e) => setErr(e.message)); }, [path, key]);
  return [d, setD, err];
}
export function Wishlist() {
  const { wish, toggleWish, add } = useShop(); const [items, setItems, err] = useLoad('/wishlist', 'products'); const nav = useNavigate();
  const remove = async (p) => { await toggleWish(p); setItems((x) => x.filter((i) => i.id !== p.id)); };
  const move = async (p) => { if (Object.keys(p.variants).length) return nav(`/products/${p.slug}`); if (await add(p, 1, '')) remove(p); };
  if (err) return <Alert>{err}</Alert>; if (!items) return <GridSkeleton n={4} />;
  if (!items.length) return <Empty icon={Heart} title="Your wishlist is empty"><Link to="/products" className="btn">Discover products</Link></Empty>;
  return (<><h2>Wishlist ({items.length})</h2><div className="grid">{items.map((p) => (
    <div key={p.id} className="card" style={{ padding: 0 }}><Link to={`/products/${p.slug}`}><img src={p.images[0]} alt={p.name} style={{ aspectRatio: 1, objectFit: 'cover', width: '100%', borderRadius: '14px 14px 0 0' }} /></Link>
      <div style={{ padding: 12 }}><b>{p.name}</b><div className="price"><b>₹{p.sale_price}</b></div>
        <div className="row mt wrap"><button className="btn sm grow" disabled={p.stock <= 0} onClick={() => move(p)}><ShoppingCart size={15} /> Move to cart</button><button className="btn sec sm" onClick={() => remove(p)} aria-label="Remove"><Trash2 size={15} /></button></div></div></div>))}</div></>);
}
export function Addresses() {
  const [list, setList, err] = useLoad('/auth/addresses', 'addresses'); const [edit, setEdit] = useState(null); const toast = useToast();
  const reload = () => api('/auth/addresses').then((r) => setList(r.addresses));
  const del = async (a) => { if (!window.confirm('Delete this address?')) return; try { await api(`/auth/addresses/${a.id}`, { method: 'DELETE' }); toast('Address deleted', 'info'); reload(); } catch (e) { toast(e.message, 'error'); } };
  if (err) return <Alert>{err}</Alert>; if (!list) return <Spinner />;
  return (<><div className="row between mb"><h2 style={{ margin: 0 }}>Saved addresses</h2>{!edit && <button className="btn sm" onClick={() => setEdit({})}>+ Add address</button>}</div>
    {edit && <div className="card mb"><AddressForm initial={edit.id ? edit : null} onSaved={() => { setEdit(null); reload(); toast('Address saved'); }} onCancel={() => setEdit(null)} /></div>}
    {!list.length && !edit && <Empty icon={MapPin} title="No saved addresses" />}
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>{list.map((a) => <div key={a.id} className="card"><b>{a.full_name}</b> {a.is_default ? <span className="badge">Default</span> : null}<p className="small">{a.line1} {a.line2}<br />{a.city}, {a.state} - {a.pincode}<br />{a.phone}</p><div className="row"><button className="btn sec sm" onClick={() => setEdit(a)}>Edit</button><button className="btn ghost sm" onClick={() => del(a)}>Delete</button></div></div>)}</div></>);
}
export function Notifications() {
  const [n, setN, err] = useLoad('/notifications', 'notifications'); const toast = useToast();
  const markAll = async () => { await api('/notifications/read-all', { method: 'PUT' }); setN((x) => x.map((i) => ({ ...i, is_read: 1 }))); window.dispatchEvent(new Event('sv:notif')); toast('All marked as read', 'info'); };
  const read = async (i) => { if (!i.is_read) { await api(`/notifications/${i.id}/read`, { method: 'PUT' }).catch(() => {}); setN((x) => x.map((y) => (y.id === i.id ? { ...y, is_read: 1 } : y))); window.dispatchEvent(new Event('sv:notif')); } };
  if (err) return <Alert>{err}</Alert>; if (!n) return <Spinner />;
  const ICON = { order: '📦', shipping: '🚚', delivery: '✅', payment: '💳', new_product: '🆕', promo: '🏷️', account: '👋' };
  return (<><div className="row between mb"><h2 style={{ margin: 0 }}>Notifications</h2>{n.some((i) => !i.is_read) && <button className="btn sec sm" onClick={markAll}>Mark all read</button>}</div>
    {!n.length ? <Empty icon={Bell} title="You're all caught up" /> : n.map((i) => (
      <Link key={i.id} to={i.link || '#'} onClick={() => read(i)} className="card mb row" style={{ borderLeft: i.is_read ? undefined : '4px solid var(--p)', padding: 14 }}>
        <span style={{ fontSize: '1.4rem' }}>{ICON[i.type] || '🔔'}</span><div className="grow"><b>{i.title}</b><div className="small">{i.message}</div><div className="muted small">{fdate(i.created_at)}</div></div></Link>))}</>);
}
export function MyReviews() {
  const [r, , err] = useLoad('/reviews/mine', 'reviews');
  if (err) return <Alert>{err}</Alert>; if (!r) return <Spinner />;
  return (<><h2>My reviews</h2>{!r.length ? <Empty icon={StarI} title="No reviews yet"><p>After an order is delivered, you can review the products you bought.</p></Empty> : r.map((x) => (
    <div className="card mb row" key={x.id}><img src={x.product_image} alt="" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover' }} /><div className="grow"><Link to={`/products/${x.product_slug}`}><b>{x.product_name}</b></Link><div><Stars value={x.rating} /> {x.status === 'hidden' && <span className="badge grey">Hidden by moderator</span>}</div><b>{x.title}</b><div className="small">{x.body}</div><div className="muted small">{fdate(x.created_at)}</div></div></div>))}</>);
}
export function Recent() {
  const [p, , err] = useLoad('/products/recent', 'products');
  if (err) return <Alert>{err}</Alert>; if (!p) return <GridSkeleton n={4} />;
  return (<><h2>Recently viewed</h2>{!p.length ? <Empty icon={Clock} title="Nothing viewed yet"><Link to="/products" className="btn">Browse products</Link></Empty> : <div className="grid">{p.map((x) => <ProductCard key={x.id} p={x} />)}</div>}</>);
}
