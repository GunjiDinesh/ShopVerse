const router = require('express').Router();
const { requireAdmin } = require('../middleware/auth');
const { bad, notFound, HttpError } = require('../utils/http');
const v = require('../utils/validate');
const { BASE, shape, shapeAll } = require('../services/products');
const { FLOW, setStatus, detail } = require('./orders');
const { broadcast } = require('../services/notify');
const { recalc } = require('./reviews');

router.use(requireAdmin);
const LOW = 10;
const REV = "o.status NOT IN ('Cancelled','Returned') AND o.payment_status='Paid'";

router.get('/stats', (req, res) => {
  const one = (sql, ...a) => req.db.prepare(sql).get(...a);
  res.json({
    revenue: one(`SELECT COALESCE(SUM(total),0) n FROM orders o WHERE ${REV}`).n,
    orders: one('SELECT COUNT(*) n FROM orders').n,
    customers: one("SELECT COUNT(*) n FROM users WHERE role='customer'").n,
    products: one('SELECT COUNT(*) n FROM products WHERE is_active=1').n,
    pendingOrders: one("SELECT COUNT(*) n FROM orders WHERE status IN ('Pending','Confirmed','Processing')").n,
    lowStock: shapeAll(req.db.prepare(`${BASE} WHERE p.is_active=1 AND p.stock<=? ORDER BY p.stock LIMIT 10`).all(LOW)),
    recentOrders: req.db.prepare('SELECT o.id,o.order_no,o.total,o.status,o.payment_status,o.created_at,u.name customer FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 8').all(),
    revenueByDay: req.db.prepare(`SELECT date(o.created_at) day, SUM(o.total) revenue, COUNT(*) orders FROM orders o WHERE ${REV} AND o.created_at>=date('now','-13 days') GROUP BY day ORDER BY day`).all(),
    categoryPerformance: req.db.prepare(`SELECT c.name, SUM(i.unit_price*i.qty) revenue, SUM(i.qty) units FROM order_items i JOIN orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id
      JOIN categories c ON c.id=p.category_id WHERE o.status NOT IN ('Cancelled','Returned') GROUP BY c.id ORDER BY revenue DESC`).all(),
    popularProducts: shapeAll(req.db.prepare(`${BASE} ORDER BY p.sold_count DESC LIMIT 5`).all()),
    lowStockThreshold: LOW,
  });
});

// ---- products ----
function productBody(b, db) {
  const images = Array.isArray(b.images) ? b.images.map(String).filter((s) => /^(\/uploads\/|\/api\/img\/|https:\/\/)/.test(s)).slice(0, 8) : [];
  const cat = db.prepare('SELECT id FROM categories WHERE id=?').get(b.categoryId);
  if (!cat) throw bad('Select a valid category');
  const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const name = v.str(b.name, 'Name', { min: 3, max: 150 });
  return { name, brand: v.str(b.brand, 'Brand', { max: 60 }), category_id: cat.id, description: v.str(b.description, 'Description', { optional: true, max: 3000 }),
    price: v.int(b.price, 'Price', { min: 1, max: 10000000 }), discount_percent: v.int(b.discountPercent, 'Discount', { min: 0, max: 90, optional: true, def: 0 }),
    stock: v.int(b.stock, 'Stock', { min: 0, max: 100000 }), images: JSON.stringify(images.length ? images : [`/api/img/${v.slugify(name)}.svg?t=${encodeURIComponent(name.slice(0, 20))}`]),
    variants: JSON.stringify(obj(b.variants)), specs: JSON.stringify(obj(b.specs)), featured: b.featured ? 1 : 0, is_active: b.isActive === false ? 0 : 1 };
}
const uniqueSlug = (db, name, ignoreId = 0) => { const base = v.slugify(name) || 'product'; let s = base, n = 1; while (db.prepare('SELECT 1 FROM products WHERE slug=? AND id<>?').get(s, ignoreId)) s = `${base}-${++n}`; return s; };

router.get('/products', (req, res) => {
  const t = `%${String(req.query.q || '').replace(/[%_]/g, '')}%`;
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = 15;
  const total = req.db.prepare('SELECT COUNT(*) n FROM products p WHERE p.name LIKE ? OR p.brand LIKE ?').get(t, t).n;
  const rows = req.db.prepare(`${BASE} WHERE p.name LIKE ? OR p.brand LIKE ? ORDER BY p.id DESC LIMIT ? OFFSET ?`).all(t, t, limit, (page - 1) * limit);
  res.json({ products: shapeAll(rows), page, pages: Math.max(1, Math.ceil(total / limit)), total });
});
router.post('/products', (req, res) => {
  const p = productBody(req.body, req.db);
  const id = req.db.transaction(() => {
    const id = req.db.prepare(`INSERT INTO products(name,slug,brand,category_id,description,price,discount_percent,stock,images,variants,specs,featured,is_active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(p.name, uniqueSlug(req.db, p.name), p.brand, p.category_id, p.description, p.price, p.discount_percent, p.stock, p.images, p.variants, p.specs, p.featured, p.is_active).lastInsertRowid;
    if (p.stock) req.db.prepare('INSERT INTO inventory_log(product_id,change,reason) VALUES(?,?,?)').run(id, p.stock, 'initial_stock');
    return id;
  })();
  if (p.is_active) broadcast(req.db, 'new_product', 'New arrival: ' + p.name, `${p.brand} ${p.name} is now available.`, `/products/${req.db.prepare('SELECT slug FROM products WHERE id=?').get(id).slug}`);
  res.status(201).json({ product: shape(req.db.prepare(`${BASE} WHERE p.id=?`).get(id)) });
});
router.put('/products/:id', (req, res) => {
  const cur = req.db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!cur) throw notFound('Product not found');
  const p = productBody(req.body, req.db);
  req.db.transaction(() => {
    req.db.prepare(`UPDATE products SET name=?,brand=?,category_id=?,description=?,price=?,discount_percent=?,stock=?,images=?,variants=?,specs=?,featured=?,is_active=?,updated_at=datetime('now') WHERE id=?`)
      .run(p.name, p.brand, p.category_id, p.description, p.price, p.discount_percent, p.stock, p.images, p.variants, p.specs, p.featured, p.is_active, cur.id);
    if (p.stock !== cur.stock) req.db.prepare('INSERT INTO inventory_log(product_id,change,reason) VALUES(?,?,?)').run(cur.id, p.stock - cur.stock, 'admin_edit');
  })();
  res.json({ product: shape(req.db.prepare(`${BASE} WHERE p.id=?`).get(cur.id)) });
});
router.put('/products/:id/stock', (req, res) => {
  const cur = req.db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!cur) throw notFound('Product not found');
  const change = v.int(req.body.change, 'Change', { min: -100000, max: 100000 });
  if (cur.stock + change < 0) throw bad('Stock cannot go below zero');
  req.db.transaction(() => {
    req.db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(change, cur.id);
    req.db.prepare('INSERT INTO inventory_log(product_id,change,reason) VALUES(?,?,?)').run(cur.id, change, v.str(req.body.reason, 'Reason', { optional: true, max: 100 }) || 'manual_adjustment');
  })();
  res.json({ product: shape(req.db.prepare(`${BASE} WHERE p.id=?`).get(cur.id)) });
});
router.get('/inventory-log', (req, res) => res.json({ log: req.db.prepare('SELECT l.*, p.name product_name FROM inventory_log l JOIN products p ON p.id=l.product_id ORDER BY l.id DESC LIMIT 100').all() }));
router.delete('/products/:id', (req, res) => {
  const cur = req.db.prepare('SELECT id FROM products WHERE id=?').get(req.params.id);
  if (!cur) throw notFound('Product not found');
  if (req.db.prepare('SELECT 1 FROM order_items WHERE product_id=?').get(cur.id)) {
    req.db.prepare('UPDATE products SET is_active=0 WHERE id=?').run(cur.id); // keep order history intact
    return res.json({ message: 'Product has past orders, so it was deactivated instead of deleted', deactivated: true });
  }
  req.db.prepare('DELETE FROM products WHERE id=?').run(cur.id);
  res.json({ message: 'Product deleted' });
});

// ---- categories ----
const catBody = (b) => ({ name: v.str(b.name, 'Name', { min: 2, max: 50 }), icon: v.str(b.icon, 'Icon', { optional: true, max: 8 }), description: v.str(b.description, 'Description', { optional: true, max: 200 }) });
router.post('/categories', (req, res) => {
  const c = catBody(req.body);
  if (req.db.prepare('SELECT 1 FROM categories WHERE name=? OR slug=?').get(c.name, v.slugify(c.name))) throw new HttpError(409, 'A category with this name already exists');
  const id = req.db.prepare('INSERT INTO categories(name,slug,icon,description) VALUES(?,?,?,?)').run(c.name, v.slugify(c.name), c.icon, c.description).lastInsertRowid;
  res.status(201).json({ category: req.db.prepare('SELECT * FROM categories WHERE id=?').get(id) });
});
router.put('/categories/:id', (req, res) => {
  const c = catBody(req.body);
  if (!req.db.prepare('UPDATE categories SET name=?, icon=?, description=? WHERE id=?').run(c.name, c.icon, c.description, req.params.id).changes) throw notFound('Category not found');
  res.json({ category: req.db.prepare('SELECT * FROM categories WHERE id=?').get(req.params.id) });
});
router.delete('/categories/:id', (req, res) => {
  if (req.db.prepare('SELECT 1 FROM products WHERE category_id=?').get(req.params.id)) throw bad('Move or delete this category\'s products first');
  if (!req.db.prepare('DELETE FROM categories WHERE id=?').run(req.params.id).changes) throw notFound('Category not found');
  res.json({ message: 'Category deleted' });
});

// ---- customers ----
router.get('/users', (req, res) => res.json({ users: req.db.prepare(`SELECT u.id,u.name,u.email,u.role,u.phone,u.is_active,u.created_at,
  (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id) orders, (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id=u.id AND o.status NOT IN ('Cancelled','Returned')) spent FROM users u ORDER BY u.id DESC`).all() }));
router.put('/users/:id/active', (req, res) => {
  const u = req.db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!u) throw notFound('User not found');
  if (u.id === req.user.id) throw bad('You cannot deactivate your own account');
  req.db.prepare('UPDATE users SET is_active=? WHERE id=?').run(req.body.active ? 1 : 0, u.id);
  res.json({ message: req.body.active ? 'Account activated' : 'Account deactivated' });
});

// ---- orders ----
router.get('/orders', (req, res) => {
  const st = req.query.status ? String(req.query.status) : null;
  const rows = req.db.prepare(`SELECT o.*, u.name customer, u.email customer_email FROM orders o JOIN users u ON u.id=o.user_id ${st ? 'WHERE o.status=?' : ''} ORDER BY o.id DESC LIMIT 200`).all(...(st ? [st] : []));
  res.json({ orders: rows.map((o) => ({ ...o, address: JSON.parse(o.address), nextStatuses: FLOW[o.status] || [] })) });
});
router.get('/orders/:id', (req, res) => {
  const o = req.db.prepare('SELECT o.*, u.name customer, u.email customer_email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?').get(req.params.id);
  if (!o) throw notFound('Order not found');
  res.json({ order: { ...detail(req.db, o), customer: o.customer, customer_email: o.customer_email, nextStatuses: FLOW[o.status] || [] } });
});
router.put('/orders/:id/status', (req, res) => {
  const o = req.db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  if (!o) throw notFound('Order not found');
  const to = String(req.body.status || '');
  if (!(FLOW[o.status] || []).includes(to)) throw bad(`Cannot move an order from "${o.status}" to "${to}". Allowed: ${(FLOW[o.status] || []).join(', ') || 'none'}`);
  if (o.status === 'Pending' && o.payment_status === 'Failed' && to === 'Confirmed') throw bad('Payment failed for this order, so it cannot be confirmed');
  setStatus(req.db, o, to, v.str(req.body.note, 'Note', { optional: true, max: 200 }));
  const n = req.db.prepare('SELECT * FROM orders WHERE id=?').get(o.id);
  res.json({ order: { ...detail(req.db, n), nextStatuses: FLOW[n.status] || [] } });
});

// ---- coupons ----
function couponBody(b) {
  const type = b.type === 'fixed' ? 'fixed' : 'percent';
  const value = v.int(b.value, 'Value', { min: 1, max: type === 'percent' ? 90 : 100000 });
  const exp = b.expiresAt ? new Date(b.expiresAt) : null;
  if (b.expiresAt && isNaN(exp)) throw bad('Invalid expiry date');
  const code = v.str(b.code, 'Code', { min: 3, max: 20 }).toUpperCase();
  if (!/^[A-Z0-9_-]+$/.test(code)) throw bad('Coupon code may only contain letters, numbers, - and _');
  return { code, type, value, min_purchase: v.int(b.minPurchase, 'Minimum purchase', { min: 0, optional: true, def: 0 }), max_discount: b.maxDiscount ? v.int(b.maxDiscount, 'Max discount', { min: 1 }) : null,
    expires_at: exp ? exp.toISOString() : null, usage_limit: b.usageLimit ? v.int(b.usageLimit, 'Usage limit', { min: 1 }) : null, is_active: b.isActive === false ? 0 : 1, description: v.str(b.description, 'Description', { optional: true, max: 150 }) };
}
router.get('/coupons', (req, res) => res.json({ coupons: req.db.prepare('SELECT * FROM coupons ORDER BY id DESC').all() }));
router.post('/coupons', (req, res) => {
  const c = couponBody(req.body);
  if (req.db.prepare('SELECT 1 FROM coupons WHERE code=?').get(c.code)) throw new HttpError(409, 'This coupon code already exists');
  const id = req.db.prepare('INSERT INTO coupons(code,type,value,min_purchase,max_discount,expires_at,usage_limit,is_active,description) VALUES(?,?,?,?,?,?,?,?,?)').run(c.code, c.type, c.value, c.min_purchase, c.max_discount, c.expires_at, c.usage_limit, c.is_active, c.description).lastInsertRowid;
  res.status(201).json({ coupon: req.db.prepare('SELECT * FROM coupons WHERE id=?').get(id) });
});
router.put('/coupons/:id', (req, res) => {
  const c = couponBody(req.body);
  if (!req.db.prepare('UPDATE coupons SET code=?,type=?,value=?,min_purchase=?,max_discount=?,expires_at=?,usage_limit=?,is_active=?,description=? WHERE id=?').run(c.code, c.type, c.value, c.min_purchase, c.max_discount, c.expires_at, c.usage_limit, c.is_active, c.description, req.params.id).changes) throw notFound('Coupon not found');
  res.json({ coupon: req.db.prepare('SELECT * FROM coupons WHERE id=?').get(req.params.id) });
});
router.delete('/coupons/:id', (req, res) => { req.db.prepare('DELETE FROM coupons WHERE id=?').run(req.params.id); res.json({ message: 'Coupon deleted' }); });

// ---- reviews ----
router.get('/reviews', (req, res) => res.json({ reviews: req.db.prepare(`SELECT r.*, u.name user_name, p.name product_name FROM reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id ORDER BY r.id DESC LIMIT 200`).all() }));
router.put('/reviews/:id/status', (req, res) => {
  const r = req.db.prepare('SELECT * FROM reviews WHERE id=?').get(req.params.id);
  if (!r) throw notFound('Review not found');
  const s = req.body.status === 'hidden' ? 'hidden' : 'approved';
  req.db.transaction(() => { req.db.prepare('UPDATE reviews SET status=? WHERE id=?').run(s, r.id); recalc(req.db, r.product_id); })();
  res.json({ message: `Review ${s}` });
});
router.delete('/reviews/:id', (req, res) => {
  const r = req.db.prepare('SELECT * FROM reviews WHERE id=?').get(req.params.id);
  if (!r) throw notFound('Review not found');
  req.db.transaction(() => { req.db.prepare('DELETE FROM reviews WHERE id=?').run(r.id); recalc(req.db, r.product_id); })();
  res.json({ message: 'Review deleted' });
});

// ---- banners ----
const banBody = (b) => ({ title: v.str(b.title, 'Title', { max: 80 }), subtitle: v.str(b.subtitle, 'Subtitle', { optional: true, max: 160 }), cta_text: v.str(b.ctaText, 'Button text', { optional: true, max: 30 }) || 'Shop now',
  link: /^\/[\w\-/?=&.]*$/.test(String(b.link || '')) ? b.link : '/products', color: /^#[0-9a-fA-F]{6}$/.test(b.color || '') ? b.color : '#4f46e5', position: v.int(b.position, 'Position', { min: 0, max: 99, optional: true, def: 0 }), is_active: b.isActive === false ? 0 : 1 });
router.get('/banners', (req, res) => res.json({ banners: req.db.prepare('SELECT * FROM banners ORDER BY position,id').all() }));
router.post('/banners', (req, res) => { const b = banBody(req.body); const id = req.db.prepare('INSERT INTO banners(title,subtitle,cta_text,link,color,position,is_active) VALUES(?,?,?,?,?,?,?)').run(b.title, b.subtitle, b.cta_text, b.link, b.color, b.position, b.is_active).lastInsertRowid; res.status(201).json({ banner: req.db.prepare('SELECT * FROM banners WHERE id=?').get(id) }); });
router.put('/banners/:id', (req, res) => { const b = banBody(req.body); if (!req.db.prepare('UPDATE banners SET title=?,subtitle=?,cta_text=?,link=?,color=?,position=?,is_active=? WHERE id=?').run(b.title, b.subtitle, b.cta_text, b.link, b.color, b.position, b.is_active, req.params.id).changes) throw notFound('Banner not found'); res.json({ banner: req.db.prepare('SELECT * FROM banners WHERE id=?').get(req.params.id) }); });
router.delete('/banners/:id', (req, res) => { req.db.prepare('DELETE FROM banners WHERE id=?').run(req.params.id); res.json({ message: 'Banner deleted' }); });

// ---- notifications ----
router.post('/notifications', (req, res) => {
  const title = v.str(req.body.title, 'Title', { min: 3, max: 100 }), message = v.str(req.body.message, 'Message', { min: 3, max: 300 });
  const sent = broadcast(req.db, 'promo', title, message, /^\/[\w\-/?=&.]*$/.test(req.body.link || '') ? req.body.link : '/products');
  res.status(201).json({ message: `Sent to ${sent} customers`, sent });
});
module.exports = router;
