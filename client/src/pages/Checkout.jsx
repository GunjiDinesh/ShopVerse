import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Plus } from 'lucide-react';
import { api, inr } from '../api';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';
import AddressForm from '../components/AddressForm';
import { Summary } from './Cart';
import { Alert, Empty, Spinner, Field } from '../components/ui';

export default function Checkout() {
  const nav = useNavigate(); const toast = useToast(); const { refresh, syncing } = useShop();
  const [cart, setCart] = useState(null); const [addrs, setAddrs] = useState(null); const [addrId, setAddrId] = useState(null); const [adding, setAdding] = useState(false);
  const [ship, setShip] = useState('standard'); const [coupon, setCoupon] = useState(''); const [applied, setApplied] = useState(''); const [cErr, setCErr] = useState('');
  const [offers, setOffers] = useState([]); const [pay, setPay] = useState('cod'); const [upi, setUpi] = useState(''); const [cardOutcome, setCardOutcome] = useState('success');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);

  const load = async (c = applied, s = ship) => { const r = await api(`/cart?shipping=${s}${c ? '&coupon=' + encodeURIComponent(c) : ''}`); setCart(r); setCErr(r.couponError || ''); if (r.couponError) setApplied(''); return r; };
  useEffect(() => {
    if (syncing) return;
    load('', 'standard').catch((e) => setErr(e.message));
    api('/auth/addresses').then((r) => { setAddrs(r.addresses); setAddrId((r.addresses.find((a) => a.is_default) || r.addresses[0])?.id ?? null); if (!r.addresses.length) setAdding(true); });
    api('/coupons/active').then((r) => setOffers(r.coupons)).catch(() => {});
  }, [syncing]); // eslint-disable-line
  const applyCoupon = async (code) => { if (!code.trim()) return; setApplied(code.trim()); const r = await load(code.trim(), ship); if (!r.couponError) toast(`Coupon ${code.trim().toUpperCase()} applied`); };
  const place = async () => {
    setErr('');
    if (!addrId) return setErr('Please select or add a delivery address');
    if (pay === 'upi' && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim())) return setErr('Enter a valid UPI ID, for example name@bank');
    setBusy(true);
    try {
      const r = await api('/orders', { method: 'POST', body: { addressId: addrId, shippingMethod: ship, couponCode: applied || undefined, paymentMethod: pay, upiId: upi.trim(), sandboxOutcome: cardOutcome } });
      await refresh(); window.dispatchEvent(new Event('sv:notif')); setDone(r);
    } catch (e) { setErr(e.message); await load().catch(() => {}); } finally { setBusy(false); }
  };
  if (done) return (
    <div className="card" style={{ maxWidth: 560, margin: '24px auto', textAlign: 'center' }}>
      <CheckCircle2 size={56} color={done.paymentFailed ? '#dc2626' : '#16a34a'} />
      <h1>{done.paymentFailed ? 'Payment failed' : 'Order placed!'}</h1>
      <p>Order <b>{done.order.order_no}</b> · {inr(done.order.total)}</p>
      <p className="muted">{done.paymentFailed ? 'Your sandbox card payment was declined, so the order is pending payment. No money was charged (this is a simulation).' : done.order.payment_method === 'cod' ? 'Pay in cash when your order arrives.' : 'Payment received (simulated - no real money moved).'}</p>
      <div className="row wrap" style={{ justifyContent: 'center' }}><Link to={`/account/orders/${done.order.id}`} className="btn">Track order</Link><Link to="/products" className="btn sec">Continue shopping</Link></div>
    </div>);
  if (!cart || !addrs) return err ? <Alert>{err}</Alert> : <Spinner />;
  if (!cart.items.length) return <Empty title="Your cart is empty"><Link to="/products" className="btn">Browse products</Link></Empty>;
  const t = cart.totals;
  return (
    <>
      <h1>Checkout</h1>
      <div className="steps"><span className="on">1 Address</span><span className="on">2 Shipping</span><span className="on">3 Payment</span><span>4 Confirm</span></div>
      <Alert>{err}</Alert>
      <div className="two">
        <div>
          <div className="card mb"><h3>1. Delivery address</h3>
            {addrs.map((a) => <label key={a.id} className={`choice ${addrId === a.id ? 'on' : ''}`}><input type="radio" name="addr" checked={addrId === a.id} onChange={() => setAddrId(a.id)} /><div><b>{a.full_name}</b> {a.is_default ? <span className="badge">Default</span> : null}<div className="small">{a.line1} {a.line2}, {a.city}, {a.state} - {a.pincode}</div><div className="small muted">Phone: {a.phone}</div></div></label>)}
            {adding ? <div className="mt"><h3>New address</h3><AddressForm onSaved={(a) => { setAddrs([a, ...addrs.map((x) => (a.is_default ? { ...x, is_default: 0 } : x))]); setAddrId(a.id); setAdding(false); }} onCancel={addrs.length ? () => setAdding(false) : undefined} /></div>
              : <button className="btn sec sm" onClick={() => setAdding(true)}><Plus size={16} /> Add new address</button>}
          </div>
          <div className="card mb"><h3>2. Shipping method</h3>
            {[['standard', 'Standard delivery', '3-5 business days', t.subtotal - t.discount >= t.freeShippingAbove ? 'FREE' : '₹49'], ['express', 'Express delivery', '1-2 business days', '₹99']].map(([k, n, d, p]) => <label key={k} className={`choice ${ship === k ? 'on' : ''}`}><input type="radio" name="ship" checked={ship === k} onChange={() => { setShip(k); load(applied, k); }} /><div className="grow"><b>{n}</b><div className="small muted">{d}</div></div><b>{p}</b></label>)}
          </div>
          <div className="card mb"><h3>3. Coupon</h3>
            <form className="row" onSubmit={(e) => { e.preventDefault(); applyCoupon(coupon); }}><input className="input" placeholder="Enter coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} aria-label="Coupon code" /><button className="btn sec">Apply</button>{applied && <button type="button" className="btn ghost" onClick={() => { setApplied(''); setCoupon(''); load('', ship); }}>Remove</button>}</form>
            {cErr && <p className="err">{cErr}</p>}{t.discount > 0 && <p style={{ color: 'var(--ok)' }}>✓ You saved {inr(t.discount)} with {t.couponCode}</p>}
            <div className="row wrap mt small">{offers.slice(0, 3).map((o) => <button key={o.code} className="badge" style={{ border: 0, cursor: 'pointer' }} onClick={() => { setCoupon(o.code); applyCoupon(o.code); }} title={o.description}>{o.code}</button>)}</div>
          </div>
          <div className="card"><h3>4. Payment</h3>
            <div className="alert info small">This is a demo store: payments are <b>simulated</b>. No real money moves and no card details are collected.</div>
            <label className={`choice ${pay === 'cod' ? 'on' : ''}`}><input type="radio" name="pay" checked={pay === 'cod'} onChange={() => setPay('cod')} /><div><b>Cash on Delivery</b><div className="small muted">Pay when the order arrives</div></div></label>
            <label className={`choice ${pay === 'upi' ? 'on' : ''}`}><input type="radio" name="pay" checked={pay === 'upi'} onChange={() => setPay('upi')} /><div className="grow"><b>UPI (simulated)</b><div className="small muted">Enter any UPI ID format, e.g. name@bank</div>{pay === 'upi' && <input className="input mt" style={{ marginTop: 8 }} placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value)} aria-label="UPI ID" />}</div></label>
            <label className={`choice ${pay === 'card' ? 'on' : ''}`}><input type="radio" name="pay" checked={pay === 'card'} onChange={() => setPay('card')} /><div className="grow"><b>Card (sandbox)</b><div className="small muted">Test-mode only. No card number is requested or stored.</div>{pay === 'card' && <Field label="Simulate sandbox result"><select className="input" value={cardOutcome} onChange={(e) => setCardOutcome(e.target.value)}><option value="success">Payment succeeds</option><option value="fail">Payment is declined</option></select></Field>}</div></label>
          </div>
        </div>
        <div className="card" style={{ position: 'sticky', top: 130 }}>
          <h3>Order summary</h3>
          {cart.items.map((i) => <div key={i.id} className="row between small" style={{ padding: '4px 0' }}><span>{i.name} × {i.qty}</span><span>{inr(i.unit_price * i.qty)}</span></div>)}
          <hr style={{ border: 0, borderTop: '1px solid var(--line)' }} /><Summary t={t} />
          <button className="btn block mt" onClick={place} disabled={busy || cart.items.some((i) => !i.available)}>{busy ? 'Placing order…' : `Place order · ${inr(t.total)}`}</button>
          <Link to="/cart" className="btn ghost block" style={{ marginTop: 8 }}>Back to cart</Link>
        </div>
      </div>
    </>
  );
}
