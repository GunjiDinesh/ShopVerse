import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Star } from 'lucide-react';
import { inr } from '../api';
import { useShop } from '../context/Shop';
export default function ProductCard({ p }) {
  const { add, wish, toggleWish } = useShop();
  const on = wish.includes(p.id);
  const hasVariants = Object.keys(p.variants || {}).length > 0;
  return (
    <div className="pcard">
      {p.discount_percent > 0 && p.stock > 0 && <span className="tag">{p.discount_percent}% OFF</span>}
      {p.stock <= 0 && <span className="tag oos">Out of stock</span>}
      <button className={`wishbtn ${on ? 'on' : ''}`} onClick={() => toggleWish(p)} aria-label={on ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={on}><Heart size={18} /></button>
      <Link to={`/products/${p.slug}`} className="img"><img src={p.images[0]} alt={p.name} loading="lazy" /></Link>
      <div className="body">
        <span className="muted small">{p.brand}</span>
        <Link to={`/products/${p.slug}`} className="name">{p.name}</Link>
        {p.rating_count > 0 ? <div className="row" style={{ gap: 6 }}><span className="rbadge">{p.rating.toFixed(1)} <Star size={11} fill="#fff" /></span><span className="muted small">({p.rating_count})</span></div> : <span className="muted small">No reviews yet</span>}
        <div className="price"><b>{inr(p.sale_price)}</b>{p.discount_percent > 0 && <><s>{inr(p.price)}</s><span className="off">{p.discount_percent}% off</span></>}</div>
        <div style={{ marginTop: 'auto', paddingTop: 8 }}>
          {hasVariants ? <Link className="btn sec sm block" to={`/products/${p.slug}`}>Choose options</Link>
            : <button className="btn sm block" disabled={p.stock <= 0} onClick={() => add(p, 1, '')}><ShoppingCart size={16} /> {p.stock > 0 ? 'Add to cart' : 'Unavailable'}</button>}
        </div>
      </div>
    </div>
  );
}
