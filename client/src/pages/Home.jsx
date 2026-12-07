import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ProductCard from '../components/ProductCard';
import { GridSkeleton, Stars, Alert } from '../components/ui';
import { useShop } from '../context/Shop';

const Row = ({ title, to, items }) => items?.length ? (
  <section className="section"><div className="head"><h2>{title}</h2>{to && <Link to={to} className="btn ghost sm">View all →</Link>}</div><div className="grid">{items.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} />)}</div></section>
) : null;

export default function Home() {
  const [d, setD] = useState(null); const [cats, setCats] = useState([]); const [err, setErr] = useState(''); const [i, setI] = useState(0);
  const { cart } = useShop();
  useEffect(() => { Promise.all([api('/home'), api('/categories')]).then(([h, c]) => { setD(h); setCats(c.categories); }).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { if (!d?.banners?.length) return; const t = setInterval(() => setI((x) => (x + 1) % d.banners.length), 5000); return () => clearInterval(t); }, [d]);
  if (err) return <Alert>{err}</Alert>;
  if (!d) return <GridSkeleton />;
  const b = d.banners[i];
  return (
    <>
      {b && <><div className="hero" style={{ background: `linear-gradient(120deg, ${b.color}, ${b.color}cc 55%, #0f172a)` }}>
        <span className="badge" style={{ alignSelf: 'flex-start', background: 'rgba(255,255,255,.2)', color: '#fff' }}>⏰ Limited-time promotion</span>
        <h1>{b.title}</h1><p>{b.subtitle}</p><Link className="btn" to={b.link}>{b.cta_text}</Link></div>
        <div className="dots">{d.banners.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Banner ${k + 1}`} />)}</div></>}
      <section className="section"><div className="head"><h2>Shop by category</h2></div>
        <div className="cats">{cats.map((c) => <Link key={c.id} to={`/products?category=${c.slug}`} className="cat"><div className="ic">{c.icon}</div><span>{c.name}</span></Link>)}</div></section>
      <Row title="🔥 Trending now" to="/products?sort=popularity" items={d.trending} />
      <Row title="⚡ Special offers" to="/products?sort=discount" items={d.offers} />
      <Row title="⭐ Featured products" to="/products?featured=true" items={d.featured} />
      <Row title="🏆 Best sellers" to="/products?sort=popularity" items={d.bestSellers} />
      <Row title="✨ Recommended for you" to="/products?sort=rating" items={d.recommended} />
      <Row title="🆕 Recently added" to="/products?sort=newest" items={d.newArrivals} />
      {d.reviews.length > 0 && <section className="section"><div className="head"><h2>What customers say</h2></div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>{d.reviews.map((r, k) => (
          <div className="card" key={k}><Stars value={r.rating} /><h3 className="mt">{r.title}</h3><p className="muted">{r.body}</p><div className="small"><b>{r.user_name}</b> on <Link to={`/products/${r.product_slug}`} style={{ color: 'var(--p)' }}>{r.product_name}</Link> <span className="badge ok">Verified purchase</span></div></div>))}</div></section>}
    </>
  );
}
