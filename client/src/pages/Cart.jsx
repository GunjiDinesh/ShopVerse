import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { inr } from '../api';
import { useAuth } from '../context/Auth';
import { useShop } from '../context/Shop';
import { Empty } from '../components/ui';

export function Summary({ t }) {
  if (!t) return null;
  return (
    <div className="sum">
      <div className="r"><span>Subtotal</span><span>{inr(t.subtotal)}</span></div>
      {t.discount != null && t.discount > 0 && <div className="r" style={{ color: 'var(--ok)' }}><span>Coupon ({t.couponCode})</span><span>−{inr(t.discount)}</span></div>}
      {t.shipping != null && <div className="r"><span>Shipping</span><span>{t.shipping === 0 ? 'FREE' : inr(t.shipping)}</span></div>}
      {t.tax != null && <div className="r muted small"><span>incl. GST (18%)</span><span>{inr(t.tax)}</span></div>}
      <div className="r total"><span>{t.total != null ? 'Total payable' : 'Estimated total'}</span><span>{inr(t.total ?? t.subtotal)}</span></div>
    </div>
  );
}
export default function Cart() {
  const { cart, setQty, remove } = useShop(); const { user } = useAuth(); const nav = useNavigate();
  if (!cart.items.length) return <Empty icon={ShoppingBag} title="Your cart is empty"><p>Looks like you haven't added anything yet.</p><Link to="/products" className="btn">Start shopping</Link></Empty>;
  const blocked = cart.items.some((i) => i.stock < i.qty || i.stock <= 0);
  return (
    <>
      <h1>Shopping cart <span className="muted small">({cart.count} items)</span></h1>
      <div className="two">
        <div className="card">
          {cart.items.map((i) => (
            <div className="line" key={i.id}>
              <Link to={`/products/${i.slug}`}><img src={i.image} alt={i.name} /></Link>
              <div><Link to={`/products/${i.slug}`}><b>{i.name}</b></Link><div className="muted small">{i.brand}{i.variant ? ` · ${i.variant}` : ''}</div>
                <div className="price"><b>{inr(i.unit_price)}</b>{i.discount_percent > 0 && <><s>{inr(i.mrp)}</s><span className="off">{i.discount_percent}% off</span></>}</div>
                {i.stock < i.qty && <div className="err">Only {i.stock} left - please reduce quantity</div>}
                <div className="row mt" style={{ marginTop: 8 }}>
                  <div className="qty"><button onClick={() => setQty(i, i.qty - 1)} disabled={i.qty <= 1} aria-label="Decrease quantity">−</button><span>{i.qty}</span><button onClick={() => setQty(i, i.qty + 1)} disabled={i.qty >= i.stock} aria-label="Increase quantity">+</button></div>
                  <button className="btn ghost sm" onClick={() => remove(i)}><Trash2 size={16} /> Remove</button></div></div>
              <div className="right"><b>{inr(i.unit_price * i.qty)}</b></div>
            </div>
          ))}
        </div>
        <div className="card"><h3>Order summary</h3><Summary t={user ? cart.totals : { subtotal: cart.totals.subtotal }} />
          {!user && <p className="small muted">Log in to apply coupons, see shipping and check out. Your cart will be saved to your account.</p>}
          <button className="btn block mt" disabled={blocked} onClick={() => nav(user ? '/checkout' : '/login', { state: { from: '/checkout' } })}>{user ? 'Proceed to checkout' : 'Log in to checkout'}</button>
          <Link to="/products" className="btn ghost block" style={{ marginTop: 8 }}>Continue shopping</Link></div>
      </div>
    </>
  );
}
