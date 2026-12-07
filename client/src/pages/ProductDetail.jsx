import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, ShoppingCart, Zap, ShieldCheck, Truck } from 'lucide-react';
import { api, inr, fdate } from '../api';
import { useAuth } from '../context/Auth';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';
import ProductCard from '../components/ProductCard';
import { Stars, Spinner, Empty, Alert, Field } from '../components/ui';

export default function ProductDetail() {
  const { slug } = useParams(); const nav = useNavigate();
  const { user } = useAuth(); const { add, wish, toggleWish, busy } = useShop(); const toast = useToast();
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [img, setImg] = useState(0); const [sel, setSel] = useState({}); const [qty, setQty] = useState(1);
  const [related, setRelated] = useState([]); const [reviews, setReviews] = useState([]); const [tab, setTab] = useState('desc'); const [rf, setRf] = useState({ rating: 5, title: '', body: '' }); const [rerr, setRerr] = useState('');
  const load = () => api('/products/' + slug).then((r) => { setD(r); return r; });
  useEffect(() => {
    setD(null); setErr(''); setImg(0); setQty(1); setSel({}); setTab('desc');
    load().then((r) => { api(`/products/${r.product.id}/related`).then((x) => setRelated(x.products)); api(`/products/${r.product.id}/reviews`).then((x) => setReviews(x.reviews)); }).catch((e) => setErr(e.message));
  }, [slug, user?.id]); // eslint-disable-line
  if (err) return <Empty title="Product not found"><p>{err}</p><Link to="/products" className="btn">Browse products</Link></Empty>;
  if (!d) return <Spinner />;
  const p = d.product; const opts = Object.entries(p.variants);
  const missing = opts.find(([k]) => !sel[k]);
  const variant = opts.map(([k]) => sel[k]).filter(Boolean).join(' / ');
  const addNow = async (buy) => {
    if (missing) return toast(`Please select ${missing[0].toLowerCase()}`, 'error');
    if (await add(p, qty, variant) && buy) nav('/cart');
  };
  const submitReview = async (e) => {
    e.preventDefault(); setRerr('');
    try { await api('/reviews', { method: 'POST', body: { productId: p.id, ...rf } }); toast('Review submitted'); setRf({ rating: 5, title: '', body: '' }); await load(); setReviews((await api(`/products/${p.id}/reviews`)).reviews); }
    catch (er) { setRerr(er.message); }
  };
  const dist = Object.fromEntries(d.ratingDistribution.map((x) => [x.rating, x.n]));
  return (
    <>
      <p className="small muted"><Link to="/">Home</Link> / <Link to={`/products?category=${p.category_slug}`}>{p.category_name}</Link> / {p.name}</p>
      <div className="detail">
        <div className="gallery">
          <div className="main"><img src={p.images[img]} alt={p.name} /></div>
          <div className="thumbs">{p.images.map((s, i) => <button key={i} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`}><img src={s} alt="" /></button>)}</div>
        </div>
        <div>
          <span className="muted">{p.brand}</span><h1>{p.name}</h1>
          <div className="row mb" style={{ gap: 8 }}>{p.rating_count > 0 ? <><Stars value={p.rating} size={18} /><b>{p.rating.toFixed(1)}</b><span className="muted">({p.rating_count} reviews)</span></> : <span className="muted">No reviews yet</span>}</div>
          <div className="price"><b style={{ fontSize: '1.8rem' }}>{inr(p.sale_price)}</b>{p.discount_percent > 0 && <><s>{inr(p.price)}</s><span className="off">{p.discount_percent}% off</span></>}</div>
          <p className="small muted">Inclusive of all taxes (GST). {p.sale_price >= 499 ? 'Free standard delivery.' : 'Free delivery above ₹499.'}</p>
          <p>{p.stock <= 0 ? <span className="badge bad">Out of stock</span> : p.stock <= 10 ? <span className="badge warn">Only {p.stock} left</span> : <span className="badge ok">In stock</span>}</p>
          {opts.map(([k, vals]) => <div key={k} className="mb"><b>{k}</b>: <span className="muted">{sel[k] || 'Select'}</span><div className="opts mt" style={{ marginTop: 6 }}>{vals.map((v) => <button key={v} type="button" className={`opt ${sel[k] === v ? 'on' : ''}`} onClick={() => setSel({ ...sel, [k]: v })}>{v}</button>)}</div></div>)}
          <div className="row mb"><span><b>Quantity</b></span><div className="qty"><button onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} aria-label="Decrease">−</button><span>{qty}</span><button onClick={() => setQty(Math.min(p.stock, 10, qty + 1))} disabled={qty >= Math.min(p.stock, 10)} aria-label="Increase">+</button></div></div>
          <div className="row wrap">
            <button className="btn" disabled={p.stock <= 0 || busy} onClick={() => addNow(false)}><ShoppingCart size={18} /> Add to cart</button>
            <button className="btn sec" disabled={p.stock <= 0 || busy} onClick={() => addNow(true)}><Zap size={18} /> Buy now</button>
            <button className="btn sec" onClick={() => toggleWish(p)} aria-pressed={wish.includes(p.id)}><Heart size={18} fill={wish.includes(p.id) ? '#dc2626' : 'none'} color={wish.includes(p.id) ? '#dc2626' : 'currentColor'} /> {wish.includes(p.id) ? 'Wishlisted' : 'Wishlist'}</button>
          </div>
          <div className="row mt small muted wrap"><span className="row" style={{ gap: 4 }}><Truck size={16} /> Fast delivery across India</span><span className="row" style={{ gap: 4 }}><ShieldCheck size={16} /> Easy returns on delivered orders</span></div>
        </div>
      </div>
      <div className="mt card" style={{ marginTop: 32 }}>
        <div className="tabs"><button className={tab === 'desc' ? 'on' : ''} onClick={() => setTab('desc')}>Description</button><button className={tab === 'spec' ? 'on' : ''} onClick={() => setTab('spec')}>Specifications</button><button className={tab === 'rev' ? 'on' : ''} onClick={() => setTab('rev')}>Reviews ({p.rating_count})</button></div>
        {tab === 'desc' && <p>{p.description}</p>}
        {tab === 'spec' && <table className="spec"><tbody>{Object.entries(p.specs).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}<tr><td>Category</td><td>{p.category_name}</td></tr></tbody></table>}
        {tab === 'rev' && <div>
          {p.rating_count > 0 && <div className="mb" style={{ maxWidth: 380 }}>{[5, 4, 3, 2, 1].map((s) => <div className="meter-row" key={s}><span>{s}★</span><div className="meter"><i style={{ width: `${((dist[s] || 0) / p.rating_count) * 100}%` }} /></div><span>{dist[s] || 0}</span></div>)}</div>}
          {d.canReview && <form onSubmit={submitReview} className="card mb" style={{ background: 'var(--bg)' }}><h3>Write a review <span className="badge ok">Verified purchase</span></h3><Alert>{rerr}</Alert>
            <Field label="Rating"><select className="input" value={rf.rating} onChange={(e) => setRf({ ...rf, rating: +e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 && 's'}</option>)}</select></Field>
            <Field label="Title (optional)"><input className="input" maxLength={100} value={rf.title} onChange={(e) => setRf({ ...rf, title: e.target.value })} /></Field>
            <Field label="Your review"><textarea className="input" rows={3} required minLength={5} maxLength={1000} value={rf.body} onChange={(e) => setRf({ ...rf, body: e.target.value })} /></Field><button className="btn">Submit review</button></form>}
          {!d.canReview && <p className="muted small">{user ? 'Only customers with a delivered order for this product can write a verified review.' : 'Log in to review products you have purchased.'}</p>}
          {reviews.length === 0 ? <p className="muted">No reviews yet.</p> : reviews.map((r) => <div className="rev" key={r.id}><div className="row between"><Stars value={r.rating} /><span className="muted small">{fdate(r.created_at)}</span></div><b>{r.title}</b><p style={{ margin: '4px 0' }}>{r.body}</p><span className="small muted">{r.user_name} {r.verified ? <span className="badge ok">Verified purchase</span> : null}</span></div>)}
        </div>}
      </div>
      {related.length > 0 && <section className="section"><h2>Related products</h2><div className="grid">{related.slice(0, 4).map((r) => <ProductCard key={r.id} p={r} />)}</div></section>}
    </>
  );
}
