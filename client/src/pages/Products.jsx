import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, SearchX } from 'lucide-react';
import { api } from '../api';
import ProductCard from '../components/ProductCard';
import { GridSkeleton, Empty, Alert } from '../components/ui';

export default function Products() {
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState(null); const [err, setErr] = useState(''); const [facets, setFacets] = useState({ brands: [] }); const [cats, setCats] = useState([]);
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState({ min: sp.get('minPrice') || '', max: sp.get('maxPrice') || '' });
  const qs = sp.toString();
  useEffect(() => { api('/products/facets').then(setFacets).catch(() => {}); api('/categories').then((r) => setCats(r.categories)).catch(() => {}); }, []);
  useEffect(() => { setPrice({ min: sp.get('minPrice') || '', max: sp.get('maxPrice') || '' }); }, [qs]); // eslint-disable-line
  useEffect(() => {
    let live = true; setData(null); setErr('');
    api('/products?limit=12&' + qs).then((r) => live && setData(r)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [qs]);
  const set = (k, v) => { const n = new URLSearchParams(sp); v === '' || v == null || v === false ? n.delete(k) : n.set(k, v); if (k !== 'page') n.delete('page'); setSp(n); };
  const brands = (sp.get('brand') || '').split(',').filter(Boolean);
  const toggleBrand = (b) => set('brand', (brands.includes(b) ? brands.filter((x) => x !== b) : [...brands, b]).join(','));
  const applyPrice = (e) => { e.preventDefault(); const n = new URLSearchParams(sp); price.min ? n.set('minPrice', price.min) : n.delete('minPrice'); price.max ? n.set('maxPrice', price.max) : n.delete('maxPrice'); n.delete('page'); setSp(n); };
  const q = sp.get('q'); const cat = cats.find((c) => c.slug === sp.get('category'));
  const title = q ? `Results for "${q}"` : cat ? cat.name : 'All products';
  return (
    <>
      <div className="row between wrap mb">
        <div><h1 style={{ margin: 0 }}>{title}</h1>{data && <span className="muted small">{data.total} product{data.total === 1 ? '' : 's'}</span>}</div>
        <div className="row">
          <button className="btn sec sm filter-toggle" onClick={() => setOpen(!open)}><SlidersHorizontal size={16} /> Filters</button>
          <select className="input" style={{ width: 'auto' }} value={sp.get('sort') || ''} onChange={(e) => set('sort', e.target.value)} aria-label="Sort by">
            <option value="">{q ? 'Most relevant' : 'Newest first'}</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
            <option value="popularity">Popularity</option><option value="newest">Newest</option><option value="rating">Customer rating</option><option value="discount">Discount</option>
          </select>
        </div>
      </div>
      <div className="layout">
        <aside className={`filters card ${open ? 'open' : ''}`} aria-label="Filters">
          <div className="row between"><b>Filters</b><button className="btn ghost sm" onClick={() => { setSp(q ? { q } : {}); }}>Clear all</button></div>
          <h3>Category</h3>
          <label className="chk"><input type="radio" name="cat" checked={!sp.get('category')} onChange={() => set('category', '')} /> All</label>
          {cats.map((c) => <label key={c.id} className="chk"><input type="radio" name="cat" checked={sp.get('category') === c.slug} onChange={() => set('category', c.slug)} /> {c.name}</label>)}
          <h3>Price (₹)</h3>
          <form onSubmit={applyPrice} className="row"><input className="input" type="number" min="0" placeholder="Min" value={price.min} onChange={(e) => setPrice({ ...price, min: e.target.value })} aria-label="Minimum price" /><input className="input" type="number" min="0" placeholder="Max" value={price.max} onChange={(e) => setPrice({ ...price, max: e.target.value })} aria-label="Maximum price" /><button className="btn sm">Go</button></form>
          <h3>Customer rating</h3>
          {[4, 3, 2].map((r) => <label key={r} className="chk"><input type="radio" name="rt" checked={sp.get('rating') === String(r)} onChange={() => set('rating', r)} /> {r}★ & up</label>)}
          <label className="chk"><input type="radio" name="rt" checked={!sp.get('rating')} onChange={() => set('rating', '')} /> Any</label>
          <h3>Discount</h3>
          {[10, 30, 50].map((d) => <label key={d} className="chk"><input type="radio" name="dc" checked={sp.get('discount') === String(d)} onChange={() => set('discount', d)} /> {d}% or more</label>)}
          <label className="chk"><input type="radio" name="dc" checked={!sp.get('discount')} onChange={() => set('discount', '')} /> Any</label>
          <h3>Availability</h3>
          <label className="chk"><input type="checkbox" checked={sp.get('inStock') === 'true'} onChange={(e) => set('inStock', e.target.checked ? 'true' : '')} /> In stock only</label>
          <h3>Brand</h3>
          <div style={{ maxHeight: 220, overflow: 'auto' }}>{facets.brands.map((b) => <label key={b.brand} className="chk"><input type="checkbox" checked={brands.includes(b.brand)} onChange={() => toggleBrand(b.brand)} /> {b.brand} <span className="muted small">({b.n})</span></label>)}</div>
        </aside>
        <section>
          {err && <Alert>{err}</Alert>}
          {!data && !err && <GridSkeleton n={6} />}
          {data && data.products.length === 0 && <Empty icon={SearchX} title="No products found">Try removing some filters or searching for something else.</Empty>}
          {data && data.products.length > 0 && <div className="grid">{data.products.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
          {data && data.pages > 1 && <nav className="pager" aria-label="Pagination">
            <button disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>‹</button>
            {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => <button key={n} className={n === data.page ? 'on' : ''} onClick={() => set('page', n)}>{n}</button>)}
            <button disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>›</button></nav>}
        </section>
      </div>
    </>
  );
}
