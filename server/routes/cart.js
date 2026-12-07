const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { shape } = require('../services/products');
const { totals } = require('../services/pricing');
const { bad, notFound } = require('../utils/http');
const v = require('../utils/validate');

function cartLines(db, userId) {
  return db.prepare(`SELECT ci.id AS cart_id, ci.qty AS cart_qty, ci.variant AS cart_variant, p.* FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.user_id=? AND p.is_active=1 ORDER BY ci.id DESC`).all(userId)
    .map((r) => { const p = shape(r); return { id: r.cart_id, product_id: p.id, name: p.name, slug: p.slug, brand: p.brand, image: p.images[0], variant: r.cart_variant, qty: r.cart_qty,
      stock: p.stock, mrp: p.price, unit_price: p.sale_price, discount_percent: p.discount_percent, line_total: p.sale_price * r.cart_qty, available: p.stock >= r.cart_qty }; });
}
function payload(db, userId, q = {}) {
  const items = cartLines(db, userId);
  let t, couponError = null;
  try { t = totals(db, items, { shippingMethod: q.shipping || 'standard', couponCode: q.coupon }); }
  catch (e) { if (!q.coupon) throw e; couponError = e.message; t = totals(db, items, { shippingMethod: q.shipping || 'standard' }); }
  return { items, totals: t, couponError, count: items.reduce((s, i) => s + i.qty, 0) };
}
router.use(requireAuth);
router.get('/', (req, res) => res.json(payload(req.db, req.user.id, req.query)));

function addItem(db, userId, productId, qty, variant) {
  const p = db.prepare('SELECT * FROM products WHERE id=? AND is_active=1').get(productId);
  if (!p) throw notFound('Product not found');
  const cur = db.prepare('SELECT * FROM cart_items WHERE user_id=? AND product_id=? AND variant=?').get(userId, productId, variant);
  const want = (cur ? cur.qty : 0) + qty;
  if (p.stock <= 0) throw bad(`${p.name} is out of stock`);
  if (want > p.stock) throw bad(`Only ${p.stock} unit(s) of ${p.name} available`);
  if (cur) db.prepare('UPDATE cart_items SET qty=? WHERE id=?').run(want, cur.id);
  else db.prepare('INSERT INTO cart_items(user_id,product_id,variant,qty) VALUES(?,?,?,?)').run(userId, productId, variant, qty);
}
router.post('/', (req, res) => {
  addItem(req.db, req.user.id, v.int(req.body.productId, 'Product', { min: 1 }), v.int(req.body.qty, 'Quantity', { min: 1, max: 20, optional: true, def: 1 }), v.str(req.body.variant, 'Variant', { optional: true, max: 80 }));
  res.status(201).json(payload(req.db, req.user.id));
});
// merge a guest (localStorage) cart after login; items that cannot be added are reported, not silently dropped
router.post('/merge', (req, res) => {
  const skipped = [];
  for (const it of (Array.isArray(req.body.items) ? req.body.items : []).slice(0, 50)) {
    try { addItem(req.db, req.user.id, v.int(it.productId, 'Product', { min: 1 }), v.int(it.qty, 'Quantity', { min: 1, max: 20, optional: true, def: 1 }), v.str(it.variant, 'Variant', { optional: true, max: 80 })); }
    catch (e) { skipped.push(e.message); }
  }
  res.json({ ...payload(req.db, req.user.id), skipped });
});
router.put('/:id', (req, res) => {
  const row = req.db.prepare('SELECT ci.*, p.stock, p.name FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.id=? AND ci.user_id=?').get(req.params.id, req.user.id);
  if (!row) throw notFound('Cart item not found');
  const qty = v.int(req.body.qty, 'Quantity', { min: 1, max: 20 });
  if (qty > row.stock) throw bad(`Only ${row.stock} unit(s) of ${row.name} available`);
  req.db.prepare('UPDATE cart_items SET qty=? WHERE id=?').run(qty, row.id);
  res.json(payload(req.db, req.user.id));
});
router.delete('/:id', (req, res) => {
  req.db.prepare('DELETE FROM cart_items WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json(payload(req.db, req.user.id));
});
router.delete('/', (req, res) => { req.db.prepare('DELETE FROM cart_items WHERE user_id=?').run(req.user.id); res.json(payload(req.db, req.user.id)); });
module.exports = { router, cartLines };
