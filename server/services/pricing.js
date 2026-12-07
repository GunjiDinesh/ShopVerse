const { bad } = require('../utils/http');
const sale = (p) => Math.round(p.price * (100 - (p.discount_percent || 0)) / 100);
const FREE_SHIPPING_ABOVE = 499;
const SHIPPING = { standard: 49, express: 99 };
const GST_RATE = 18; // prices are GST-inclusive; tax is shown as the included component

function checkCoupon(db, code, subtotal) {
  const c = db.prepare('SELECT * FROM coupons WHERE code=?').get(String(code || '').trim());
  if (!c || !c.is_active) throw bad('Invalid coupon code');
  if (c.expires_at && new Date(c.expires_at) < new Date()) throw bad('This coupon has expired');
  if (c.usage_limit != null && c.used_count >= c.usage_limit) throw bad('This coupon has reached its usage limit');
  if (subtotal < c.min_purchase) throw bad(`Add items worth ₹${c.min_purchase - subtotal} more to use this coupon (minimum ₹${c.min_purchase})`);
  let d = c.type === 'percent' ? Math.round(subtotal * c.value / 100) : c.value;
  if (c.max_discount) d = Math.min(d, c.max_discount);
  return { coupon: c, discount: Math.min(d, subtotal) };
}

function totals(db, lines, { shippingMethod = 'standard', couponCode } = {}) {
  if (!SHIPPING[shippingMethod]) throw bad('Invalid shipping method');
  const subtotal = lines.reduce((s, l) => s + l.unit_price * l.qty, 0);
  let discount = 0, coupon = null;
  if (couponCode) ({ coupon, discount } = checkCoupon(db, couponCode, subtotal));
  const after = subtotal - discount;
  const shipping = shippingMethod === 'standard' && after >= FREE_SHIPPING_ABOVE ? 0 : (lines.length ? SHIPPING[shippingMethod] : 0);
  const tax = Math.round(after * GST_RATE / (100 + GST_RATE));
  return { subtotal, discount, shipping, tax, total: after + shipping, couponCode: coupon ? coupon.code : null, freeShippingAbove: FREE_SHIPPING_ABOVE };
}
module.exports = { sale, totals, checkCoupon, SHIPPING };
