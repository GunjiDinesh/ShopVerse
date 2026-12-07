import { useEffect, useState } from 'react';
import { api, inr } from '../../api';
import { useToast } from '../../context/Toast';
import { Alert, Spinner, Modal, Field } from '../../components/ui';

const confirmDo = (m) => window.confirm(m);
export function AdminProducts() {
  const toast = useToast(); const [d, setD] = useState(null); const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [cats, setCats] = useState([]); const [edit, setEdit] = useState(null); const [stock, setStock] = useState(null);
  const load = () => api(`/admin/products?q=${encodeURIComponent(q)}&page=${page}`).then(setD).catch((e) => toast(e.message, 'error'));
  useEffect(() => { api('/categories').then((r) => setCats(r.categories)); }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, page]); // eslint-disable-line
  const del = async (p) => { if (!confirmDo(`Delete "${p.name}"?`)) return; try { const r = await api(`/admin/products/${p.id}`, { method: 'DELETE' }); toast(r.message, r.deactivated ? 'info' : 'success'); load(); } catch (e) { toast(e.message, 'error'); } };
  return (<>
    <div className="row between wrap mb"><h1 style={{ margin: 0 }}>Products & inventory</h1><button className="btn" onClick={() => setEdit({})}>+ Add product</button></div>
    <input className="input mb" placeholder="Search by name or brand" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search products" />
    {!d ? <Spinner /> : <div className="card tablewrap"><table className="t"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead><tbody>
      {d.products.length === 0 && <tr><td colSpan="6" className="muted">No products match.</td></tr>}
      {d.products.map((p) => <tr key={p.id}><td><div className="row"><img src={p.images[0]} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover' }} /><div><b>{p.name}</b><div className="muted small">{p.brand}</div></div></div></td><td>{p.category_name}</td><td>{inr(p.sale_price)} {p.discount_percent > 0 && <s className="muted small">{inr(p.price)}</s>}</td>
        <td><span className={`badge ${p.stock === 0 ? 'bad' : p.stock <= 10 ? 'warn' : 'ok'}`}>{p.stock}</span></td><td>{p.is_active ? <span className="badge ok">Active</span> : <span className="badge grey">Inactive</span>}</td>
        <td><div className="row" style={{ gap: 4 }}><button className="btn sec sm" onClick={() => setStock(p)}>Stock</button><button className="btn sec sm" onClick={() => setEdit(p)}>Edit</button><button className="btn ghost sm" onClick={() => del(p)}>Delete</button></div></td></tr>)}</tbody></table></div>}
    {d && d.pages > 1 && <div className="pager">{Array.from({ length: d.pages }, (_, i) => i + 1).map((n) => <button key={n} className={n === page ? 'on' : ''} onClick={() => setPage(n)}>{n}</button>)}</div>}
    {edit && <ProductForm p={edit} cats={cats} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    {stock && <StockForm p={stock} onClose={() => setStock(null)} onSaved={() => { setStock(null); load(); }} />}
  </>);
}
function StockForm({ p, onClose, onSaved }) {
  const toast = useToast(); const [change, setChange] = useState(0); const [reason, setReason] = useState('restock');
  const go = async (e) => { e.preventDefault(); try { await api(`/admin/products/${p.id}/stock`, { method: 'PUT', body: { change: Number(change), reason } }); toast('Stock updated'); onSaved(); } catch (er) { toast(er.message, 'error'); } };
  return <Modal title={`Adjust stock: ${p.name}`} onClose={onClose}><p>Current stock: <b>{p.stock}</b></p><form onSubmit={go}><Field label="Change (+ to add, − to remove)"><input className="input" type="number" value={change} onChange={(e) => setChange(e.target.value)} /></Field><Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field><button className="btn">Apply</button></form></Modal>;
}
function ProductForm({ p, cats, onClose, onSaved }) {
  const toast = useToast(); const isNew = !p.id;
  const [f, setF] = useState({ name: p.name || '', brand: p.brand || '', categoryId: p.category_id || cats[0]?.id || '', description: p.description || '', price: p.price ?? '', discountPercent: p.discount_percent ?? 0, stock: p.stock ?? 0, featured: !!p.featured, isActive: p.is_active !== false,
    images: p.images || [], variants: Object.entries(p.variants || {}).map(([k, v]) => `${k}: ${v.join(', ')}`).join('\n'), specs: Object.entries(p.specs || {}).map(([k, v]) => `${k}: ${v}`).join('\n') });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const upload = async (e) => { const file = e.target.files[0]; if (!file) return; if (file.size > 2 * 1024 * 1024) return toast('Image must be 2 MB or smaller', 'error'); try { const fd = new FormData(); fd.append('image', file); const r = await api('/uploads', { method: 'POST', form: fd }); setF((x) => ({ ...x, images: [...x.images, r.url] })); toast('Image uploaded'); } catch (er) { toast(er.message, 'error'); } e.target.value = ''; };
  const parse = (t, list) => Object.fromEntries(t.split('\n').map((l) => l.split(':')).filter((a) => a.length >= 2 && a[0].trim()).map(([k, ...v]) => [k.trim(), list ? v.join(':').split(',').map((s) => s.trim()).filter(Boolean) : v.join(':').trim()]));
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const body = { ...f, price: Number(f.price), discountPercent: Number(f.discountPercent), stock: Number(f.stock), categoryId: Number(f.categoryId), variants: parse(f.variants, true), specs: parse(f.specs, false) };
      await api(isNew ? '/admin/products' : `/admin/products/${p.id}`, { method: isNew ? 'POST' : 'PUT', body }); toast(isNew ? 'Product created. Customers notified.' : 'Product updated'); onSaved(); } catch (er) { setErr(er.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={isNew ? 'Add product' : 'Edit product'} onClose={onClose}><Alert>{err}</Alert>
      <form onSubmit={save}>
        <Field label="Name"><input className="input" required minLength={3} value={f.name} onChange={set('name')} /></Field>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '0 12px' }}>
          <Field label="Brand"><input className="input" required value={f.brand} onChange={set('brand')} /></Field>
          <Field label="Category"><select className="input" value={f.categoryId} onChange={set('categoryId')}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="MRP (₹)"><input className="input" type="number" min="1" required value={f.price} onChange={set('price')} /></Field>
          <Field label="Discount %"><input className="input" type="number" min="0" max="90" value={f.discountPercent} onChange={set('discountPercent')} /></Field>
          <Field label="Stock"><input className="input" type="number" min="0" required value={f.stock} onChange={set('stock')} /></Field></div>
        <Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={set('description')} /></Field>
        <Field label="Images" hint="Upload JPG/PNG/WebP up to 2 MB. If none is added, a generated placeholder is used."><div className="row wrap">{f.images.map((u, i) => <div key={u} style={{ position: 'relative' }}><img src={u} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover' }} /><button type="button" className="badge" style={{ position: 'absolute', top: -6, right: -6, border: 0, cursor: 'pointer' }} onClick={() => setF({ ...f, images: f.images.filter((_, k) => k !== i) })} aria-label="Remove image">×</button></div>)}<label className="btn sec sm">+ Upload<input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={upload} /></label></div></Field>
        <Field label="Variants (one per line)" hint="Example: Size: S, M, L"><textarea className="input" rows={2} value={f.variants} onChange={set('variants')} /></Field>
        <Field label="Specifications (one per line)" hint="Example: Battery: 5000 mAh"><textarea className="input" rows={2} value={f.specs} onChange={set('specs')} /></Field>
        <div className="row wrap mb"><label className="row"><input type="checkbox" checked={f.featured} onChange={set('featured')} /> Featured</label><label className="row"><input type="checkbox" checked={f.isActive} onChange={set('isActive')} /> Visible in store</label></div>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
      </form></Modal>
  );
}
export function AdminCategories() {
  const toast = useToast(); const [c, setC] = useState(null); const [f, setF] = useState({ name: '', icon: '', description: '' }); const [edit, setEdit] = useState(null);
  const load = () => api('/categories').then((r) => setC(r.categories));
  useEffect(() => { load(); }, []);
  const save = async (e) => { e.preventDefault(); try { await api(edit ? `/admin/categories/${edit}` : '/admin/categories', { method: edit ? 'PUT' : 'POST', body: f }); toast(edit ? 'Category updated' : 'Category created'); setF({ name: '', icon: '', description: '' }); setEdit(null); load(); } catch (er) { toast(er.message, 'error'); } };
  const del = async (x) => { if (!confirmDo(`Delete category "${x.name}"?`)) return; try { await api(`/admin/categories/${x.id}`, { method: 'DELETE' }); toast('Category deleted', 'info'); load(); } catch (er) { toast(er.message, 'error'); } };
  if (!c) return <Spinner />;
  return (<><h1>Categories</h1><div className="two"><div className="card tablewrap"><table className="t" style={{ minWidth: 400 }}><thead><tr><th>Category</th><th>Products</th><th /></tr></thead><tbody>{c.map((x) => <tr key={x.id}><td>{x.icon} {x.name}</td><td>{x.product_count}</td><td><button className="btn sec sm" onClick={() => { setEdit(x.id); setF({ name: x.name, icon: x.icon || '', description: x.description || '' }); }}>Edit</button> <button className="btn ghost sm" onClick={() => del(x)}>Delete</button></td></tr>)}</tbody></table></div>
    <form className="card" onSubmit={save}><h3>{edit ? 'Edit category' : 'New category'}</h3><Field label="Name"><input className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Icon (emoji)"><input className="input" maxLength={8} value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} /></Field><Field label="Description"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field><div className="row"><button className="btn">{edit ? 'Update' : 'Create'}</button>{edit && <button type="button" className="btn sec" onClick={() => { setEdit(null); setF({ name: '', icon: '', description: '' }); }}>Cancel</button>}</div></form></div></>);
}
export function AdminCoupons() {
  const toast = useToast(); const blank = { code: '', type: 'percent', value: 10, minPurchase: 0, maxDiscount: '', expiresAt: '', usageLimit: '', description: '', isActive: true };
  const [c, setC] = useState(null); const [f, setF] = useState(blank); const [edit, setEdit] = useState(null); const [err, setErr] = useState('');
  const load = () => api('/admin/coupons').then((r) => setC(r.coupons));
  useEffect(() => { load(); }, []);
  const save = async (e) => { e.preventDefault(); setErr(''); try { await api(edit ? `/admin/coupons/${edit}` : '/admin/coupons', { method: edit ? 'PUT' : 'POST', body: { ...f, value: Number(f.value), minPurchase: Number(f.minPurchase) || 0, maxDiscount: f.maxDiscount ? Number(f.maxDiscount) : null, usageLimit: f.usageLimit ? Number(f.usageLimit) : null, expiresAt: f.expiresAt || null } }); toast('Coupon saved'); setF(blank); setEdit(null); load(); } catch (er) { setErr(er.message); } };
  const del = async (x) => { if (!confirmDo(`Delete coupon ${x.code}?`)) return; await api(`/admin/coupons/${x.id}`, { method: 'DELETE' }); toast('Coupon deleted', 'info'); load(); };
  const startEdit = (x) => { setEdit(x.id); setF({ code: x.code, type: x.type, value: x.value, minPurchase: x.min_purchase, maxDiscount: x.max_discount || '', expiresAt: x.expires_at ? x.expires_at.slice(0, 10) : '', usageLimit: x.usage_limit || '', description: x.description || '', isActive: !!x.is_active }); };
  if (!c) return <Spinner />;
  return (<><h1>Coupons</h1><div className="two"><div className="card tablewrap"><table className="t"><thead><tr><th>Code</th><th>Discount</th><th>Min</th><th>Used</th><th>Expires</th><th /></tr></thead><tbody>{c.map((x) => <tr key={x.id}><td><b>{x.code}</b> {!x.is_active && <span className="badge grey">off</span>}</td><td>{x.type === 'percent' ? `${x.value}%` : inr(x.value)}{x.max_discount ? ` (max ${inr(x.max_discount)})` : ''}</td><td>{inr(x.min_purchase)}</td><td>{x.used_count}{x.usage_limit ? `/${x.usage_limit}` : ''}</td><td className="small">{x.expires_at ? x.expires_at.slice(0, 10) : '-'}</td><td><button className="btn sec sm" onClick={() => startEdit(x)}>Edit</button> <button className="btn ghost sm" onClick={() => del(x)}>Delete</button></td></tr>)}</tbody></table></div>
    <form className="card" onSubmit={save}><h3>{edit ? 'Edit coupon' : 'New coupon'}</h3><Alert>{err}</Alert>
      <Field label="Code"><input className="input" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
      <div className="row"><Field label="Type"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="percent">Percentage</option><option value="fixed">Fixed ₹</option></select></Field><Field label="Value"><input className="input" type="number" min="1" required value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field></div>
      <div className="row"><Field label="Min purchase ₹"><input className="input" type="number" min="0" value={f.minPurchase} onChange={(e) => setF({ ...f, minPurchase: e.target.value })} /></Field><Field label="Max discount ₹"><input className="input" type="number" min="0" value={f.maxDiscount} onChange={(e) => setF({ ...f, maxDiscount: e.target.value })} /></Field></div>
      <div className="row"><Field label="Expires on"><input className="input" type="date" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} /></Field><Field label="Usage limit"><input className="input" type="number" min="1" value={f.usageLimit} onChange={(e) => setF({ ...f, usageLimit: e.target.value })} /></Field></div>
      <Field label="Description"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <label className="row mb"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active</label>
      <div className="row"><button className="btn">{edit ? 'Update' : 'Create'}</button>{edit && <button type="button" className="btn sec" onClick={() => { setEdit(null); setF(blank); }}>Cancel</button>}</div></form></div></>);
}
export function AdminBanners() {
  const toast = useToast(); const blank = { title: '', subtitle: '', ctaText: 'Shop now', link: '/products', color: '#4f46e5', position: 0, isActive: true };
  const [b, setB] = useState(null); const [f, setF] = useState(blank); const [edit, setEdit] = useState(null); const [err, setErr] = useState('');
  const load = () => api('/admin/banners').then((r) => setB(r.banners));
  useEffect(() => { load(); }, []);
  const save = async (e) => { e.preventDefault(); setErr(''); try { await api(edit ? `/admin/banners/${edit}` : '/admin/banners', { method: edit ? 'PUT' : 'POST', body: { ...f, position: Number(f.position) } }); toast('Banner saved'); setF(blank); setEdit(null); load(); } catch (er) { setErr(er.message); } };
  const del = async (x) => { if (!confirmDo('Delete this banner?')) return; await api(`/admin/banners/${x.id}`, { method: 'DELETE' }); toast('Banner deleted', 'info'); load(); };
  if (!b) return <Spinner />;
  return (<><h1>Homepage banners</h1><div className="two"><div>{b.map((x) => <div key={x.id} className="card mb" style={{ background: `linear-gradient(120deg,${x.color},#0f172a)`, color: '#fff' }}><b>{x.title}</b> {!x.is_active && <span className="badge grey">hidden</span>}<div className="small">{x.subtitle}</div><div className="row mt"><button className="btn sec sm" onClick={() => { setEdit(x.id); setF({ title: x.title, subtitle: x.subtitle || '', ctaText: x.cta_text, link: x.link, color: x.color, position: x.position, isActive: !!x.is_active }); }}>Edit</button><button className="btn sec sm" onClick={() => del(x)}>Delete</button></div></div>)}</div>
    <form className="card" onSubmit={save}><h3>{edit ? 'Edit banner' : 'New banner'}</h3><Alert>{err}</Alert><Field label="Title"><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Subtitle"><input className="input" value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} /></Field>
      <div className="row"><Field label="Button text"><input className="input" value={f.ctaText} onChange={(e) => setF({ ...f, ctaText: e.target.value })} /></Field><Field label="Link"><input className="input" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></Field></div>
      <div className="row"><Field label="Colour"><input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field><Field label="Order"><input className="input" type="number" min="0" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></Field></div>
      <label className="row mb"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Visible</label><div className="row"><button className="btn">{edit ? 'Update' : 'Create'}</button>{edit && <button type="button" className="btn sec" onClick={() => { setEdit(null); setF(blank); }}>Cancel</button>}</div></form></div></>);
}
