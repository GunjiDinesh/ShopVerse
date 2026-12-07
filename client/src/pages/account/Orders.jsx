import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Package, Printer } from 'lucide-react';
import { api, inr, fdate, openInvoice } from '../../api';
import { useToast } from '../../context/Toast';
import { Alert, Empty, Spinner, StatusBadge, Modal, Field } from '../../components/ui';

const STAGES = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
export function Orders() {
  const [o, setO] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api('/orders').then((r) => setO(r.orders)).catch((e) => setErr(e.message)); }, []);
  if (err) return <Alert>{err}</Alert>; if (!o) return <Spinner />;
  if (!o.length) return <Empty icon={Package} title="No orders yet"><Link to="/products" className="btn">Start shopping</Link></Empty>;
  return (<><h2>My orders</h2>{o.map((x) => (
    <div className="card mb" key={x.id}><div className="row between wrap"><div><b>{x.order_no}</b><div className="muted small">{fdate(x.created_at)}</div></div><div className="row"><StatusBadge s={x.status} /><b>{inr(x.total)}</b><Link className="btn sm sec" to={`/account/orders/${x.id}`}>View / track</Link></div></div>
      <div className="row mt wrap" style={{ gap: 8 }}>{x.items.slice(0, 5).map((i) => <img key={i.id} src={i.image} alt={i.name} title={i.name} style={{ width: 52, height: 52, borderRadius: 8, objectFit: 'cover' }} />)}{x.items.length > 5 && <span className="muted">+{x.items.length - 5}</span>}</div></div>))}</>);
}
export function OrderDetail() {
  const { id } = useParams(); const toast = useToast();
  const [o, setO] = useState(null); const [err, setErr] = useState(''); const [ret, setRet] = useState(false); const [reason, setReason] = useState('');
  const load = () => api('/orders/' + id).then((r) => setO(r.order)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [id]); // eslint-disable-line
  const act = async (path, body, msg) => { try { const r = await api(`/orders/${id}/${path}`, { method: 'POST', body }); setO(r.order); toast(msg); window.dispatchEvent(new Event('sv:notif')); setRet(false); } catch (e) { toast(e.message, 'error'); } };
  if (err) return <Alert>{err}</Alert>; if (!o) return <Spinner />;
  const idx = STAGES.indexOf(o.status); const a = o.address; const terminal = ['Cancelled', 'Returned'].includes(o.status);
  return (
    <>
      <p><Link to="/account/orders" style={{ color: 'var(--p)' }}>← All orders</Link></p>
      <div className="card mb"><div className="row between wrap"><div><h2 style={{ margin: 0 }}>Order {o.order_no}</h2><span className="muted small">Placed {fdate(o.created_at)}</span></div><StatusBadge s={o.status} /></div>
        {!terminal && o.status !== 'Pending' && <div className="progress">{STAGES.map((s, i) => <div key={s} className={i <= idx ? 'done' : ''}><i>{i <= idx ? '✓' : i + 1}</i>{s}</div>)}</div>}
        {o.status === 'Pending' && o.payment_status === 'Failed' && <Alert type="info">Payment failed. This order is waiting for payment and will not be processed.</Alert>}
        {o.return_requested && o.status === 'Delivered' && <Alert type="info">Return requested: {o.return_reason}. We'll process it shortly.</Alert>}
        <div className="row wrap mt"><button className="btn sec sm" onClick={() => openInvoice(o.id).catch((e) => toast(e.message, 'error'))}><Printer size={16} /> Invoice</button>
          {o.canCancel && <button className="btn danger sm" onClick={() => window.confirm('Cancel this order?') && act('cancel', {}, 'Order cancelled')}>Cancel order</button>}
          {o.canReturn && <button className="btn sec sm" onClick={() => setRet(true)}>Request return</button>}</div></div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
        <div className="card"><h3>Items</h3>{o.items.map((i) => <div className="row mb" key={i.id}><img src={i.image} alt="" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover' }} /><div className="grow"><div>{i.name}</div><div className="muted small">{i.variant && `${i.variant} · `}Qty {i.qty} × {inr(i.unit_price)}</div>{o.status === 'Delivered' && <Link className="small" style={{ color: 'var(--p)' }} to={`/products/${i.product_id}`}>Write a review</Link>}</div><b>{inr(i.unit_price * i.qty)}</b></div>)}
          <hr style={{ border: 0, borderTop: '1px solid var(--line)' }} />
          <div className="sum"><div className="r"><span>Subtotal</span><span>{inr(o.subtotal)}</span></div>{o.discount > 0 && <div className="r"><span>Discount ({o.coupon_code})</span><span>−{inr(o.discount)}</span></div>}<div className="r"><span>Shipping</span><span>{o.shipping ? inr(o.shipping) : 'FREE'}</span></div><div className="r muted small"><span>incl. GST</span><span>{inr(o.tax)}</span></div><div className="r total"><span>Total</span><span>{inr(o.total)}</span></div></div></div>
        <div>
          <div className="card mb"><h3>Delivery address</h3><div className="small"><b>{a.full_name}</b><br />{a.line1} {a.line2}<br />{a.city}, {a.state} - {a.pincode}<br />{a.phone}</div></div>
          <div className="card mb"><h3>Payment</h3><div className="small">{o.payment?.method.toUpperCase()} · <StatusBadge s={o.payment_status} /><br /><span className="muted">Simulated payment · provider: {o.payment?.provider}{o.payment?.method === 'upi' ? ` · ${o.payment.reference}` : ''}</span></div></div>
          <div className="card"><h3>Tracking</h3><ul className="timeline">{[...o.events].reverse().map((e, i) => <li key={i}><b>{e.status}</b>{e.note && <span className="muted small"> - {e.note}</span>}<div className="muted small">{fdate(e.created_at)}</div></li>)}</ul></div>
        </div>
      </div>
      {ret && <Modal title="Request a return" onClose={() => setRet(false)}><Field label="Why are you returning this order?"><textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field><button className="btn" onClick={() => act('return', { reason }, 'Return requested')}>Submit request</button></Modal>}
    </>
  );
}
