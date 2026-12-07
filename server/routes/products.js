const router = require('express').Router();
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { BASE, shape, shapeAll } = require('../services/products');
const { notFound, bad } = require('../utils/http');

const SORTS = { newest: 'p.created_at DESC, p.id DESC', price_asc: 'p.price*(100-p.discount_percent) ASC', price_desc: 'p.price*(100-p.discount_percent) DESC',
  popularity: 'p.sold_count DESC, p.rating_count DESC', rating: 'p.rating DESC, p.rating_count DESC', discount: 'p.discount_percent DESC' };
const SALE = '(p.price*(100-p.discount_percent)/100.0)';

router.get('/', (req, res) => {
  const q = req.query; const where = ['p.is_active=1']; const args = [];
  if (q.q) { const t = `%${String(q.q).trim().replace(/[%_]/g, '')}%`; where.push('(p.name LIKE ? OR p.brand LIKE ? OR c.name LIKE ? OR p.description LIKE ?)'); args.push(t, t, t, t); }
  if (q.category) { where.push('c.slug=?'); args.push(String(q.category)); }
  if (q.brand) { const b = String(q.brand).split(',').filter(Boolean); if (b.length) { where.push(`p.brand IN (${b.map(() => '?').join(',')})`); args.push(...b); } }
  if (q.minPrice !== undefined && q.minPrice !== '') { const n = Number(q.minPrice); if (!Number.isFinite(n)) throw bad('minPrice must be a number'); where.push(`${SALE} >= ?`); args.push(n); }
  if (q.maxPrice !== undefined && q.maxPrice !== '') { const n = Number(q.maxPrice); if (!Number.isFinite(n)) throw bad('maxPrice must be a number'); where.push(`${SALE} <= ?`); args.push(n); }
  if (q.rating) { where.push('p.rating >= ?'); args.push(Number(q.rating) || 0); }
  if (q.discount) { where.push('p.discount_percent >= ?'); args.push(Number(q.discount) || 0); }
  if (q.inStock === 'true' || q.inStock === '1') where.push('p.stock > 0');
  if (q.featured === 'true') where.push('p.featured=1');
  const order = SORTS[q.sort] || (q.q ? SORTS.popularity : SORTS.newest);
  const page = Math.max(1, parseInt(q.page) || 1); const limit = Math.min(48, Math.max(1, parseInt(q.limit) || 12));
  const W = where.join(' AND ');
  const total = req.db.prepare(`SELECT COUNT(*) n FROM products p JOIN categories c ON c.id=p.category_id WHERE ${W}`).get(...args).n;
  const rows = req.db.prepare(`${BASE} WHERE ${W} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
  res.json({ products: shapeAll(rows), page, pages: Math.max(1, Math.ceil(total / limit)), total });
});

router.get('/facets', (req, res) => res.json({
  brands: req.db.prepare('SELECT brand, COUNT(*) n FROM products WHERE is_active=1 GROUP BY brand ORDER BY n DESC, brand').all(),
  priceRange: req.db.prepare('SELECT MIN(price*(100-discount_percent)/100) min, MAX(price*(100-discount_percent)/100) max FROM products WHERE is_active=1').get(),
}));

router.get('/suggest', (req, res) => {
  const t = String(req.query.q || '').trim().replace(/[%_]/g, '');
  if (t.length < 2) return res.json({ suggestions: [] });
  const like = `%${t}%`;
  const prods = req.db.prepare('SELECT id,name,slug,brand,images,price,discount_percent FROM products WHERE is_active=1 AND (name LIKE ? OR brand LIKE ?) ORDER BY sold_count DESC LIMIT 6').all(like, like)
    .map((p) => ({ ...shape(p), images: undefined, image: shape(p).images[0] }));
  const cats = req.db.prepare('SELECT name,slug FROM categories WHERE name LIKE ? LIMIT 3').all(like);
  res.json({ suggestions: prods, categories: cats });
});

router.get('/recent', requireAuth, (req, res) => {
  const rows = req.db.prepare(`${BASE} JOIN product_views v ON v.product_id=p.id WHERE v.user_id=? AND p.is_active=1 ORDER BY v.viewed_at DESC LIMIT 12`).all(req.user.id);
  res.json({ products: shapeAll(rows) });
});

router.get('/:id', optionalAuth, (req, res) => {
  const key = req.params.id;
  const row = req.db.prepare(`${BASE} WHERE p.is_active=1 AND ${/^\d+$/.test(key) ? 'p.id' : 'p.slug'}=?`).get(key);
  if (!row) throw notFound('Product not found');
  if (req.user) req.db.prepare("INSERT INTO product_views(user_id,product_id,viewed_at) VALUES(?,?,datetime('now')) ON CONFLICT(user_id,product_id) DO UPDATE SET viewed_at=datetime('now')").run(req.user.id, row.id);
  let canReview = false;
  if (req.user) canReview = !!req.db.prepare(`SELECT 1 FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.user_id=? AND i.product_id=? AND o.status='Delivered'
     AND NOT EXISTS(SELECT 1 FROM reviews r WHERE r.user_id=o.user_id AND r.product_id=i.product_id AND r.order_id=o.id) LIMIT 1`).get(req.user.id, row.id);
  const dist = req.db.prepare("SELECT rating, COUNT(*) n FROM reviews WHERE product_id=? AND status='approved' GROUP BY rating").all(row.id);
  res.json({ product: shape(row), canReview, ratingDistribution: dist });
});

router.get('/:id/related', (req, res) => {
  const p = req.db.prepare('SELECT id, category_id, brand FROM products WHERE id=?').get(req.params.id);
  if (!p) throw notFound('Product not found');
  const rows = req.db.prepare(`${BASE} WHERE p.is_active=1 AND p.id<>? AND (p.category_id=? OR p.brand=?) ORDER BY (p.category_id=?) DESC, p.rating DESC LIMIT 8`).all(p.id, p.category_id, p.brand, p.category_id);
  res.json({ products: shapeAll(rows) });
});

router.get('/:id/reviews', (req, res) => {
  const rows = req.db.prepare(`SELECT r.id,r.rating,r.title,r.body,r.created_at,u.name user_name, (r.order_id IS NOT NULL) verified FROM reviews r JOIN users u ON u.id=r.user_id
    WHERE r.product_id=? AND r.status='approved' ORDER BY r.created_at DESC LIMIT 50`).all(req.params.id);
  res.json({ reviews: rows });
});
module.exports = router;
