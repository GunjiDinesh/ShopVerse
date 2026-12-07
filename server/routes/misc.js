const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { BASE, shapeAll } = require('../services/products');
const { checkCoupon } = require('../services/pricing');
const { notFound } = require('../utils/http');
const v = require('../utils/validate');

router.get('/categories', (req, res) => res.json({ categories: req.db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.is_active=1) product_count FROM categories c ORDER BY c.id`).all() }));

router.get('/home', (req, res) => {
  const q = (order, extra = '') => shapeAll(req.db.prepare(`${BASE} WHERE p.is_active=1 ${extra} ORDER BY ${order} LIMIT 8`).all());
  res.json({
    banners: req.db.prepare('SELECT * FROM banners WHERE is_active=1 ORDER BY position, id').all(),
    trending: q('p.sold_count DESC'), featured: q('p.rating DESC, p.id', 'AND p.featured=1'), bestSellers: q('p.sold_count DESC, p.rating DESC'),
    offers: q('p.discount_percent DESC, p.id', 'AND p.discount_percent>0'), recommended: q('p.rating DESC, p.rating_count DESC'), newArrivals: q('p.created_at DESC, p.id DESC'),
    reviews: req.db.prepare(`SELECT r.rating, r.title, r.body, u.name user_name, p.name product_name, p.slug product_slug FROM reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id
      WHERE r.status='approved' AND r.rating>=4 ORDER BY r.created_at DESC LIMIT 6`).all(),
  });
});
router.get('/coupons/active', (req, res) => res.json({ coupons: req.db.prepare("SELECT code,type,value,min_purchase,max_discount,description,expires_at FROM coupons WHERE is_active=1 AND (expires_at IS NULL OR expires_at>datetime('now')) AND (usage_limit IS NULL OR used_count<usage_limit)").all() }));
router.post('/coupons/validate', requireAuth, (req, res) => {
  const subtotal = v.int(req.body.subtotal, 'Subtotal', { min: 0 });
  const { coupon, discount } = checkCoupon(req.db, req.body.code, subtotal);
  res.json({ code: coupon.code, discount, description: coupon.description });
});
router.post('/subscribe', (req, res) => {
  const e = v.email(req.body.email);
  req.db.prepare('INSERT OR IGNORE INTO subscribers(email) VALUES(?)').run(e);
  res.status(201).json({ message: 'Thanks for subscribing!' });
});
router.get('/notifications', requireAuth, (req, res) => res.json({
  notifications: req.db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100').all(req.user.id),
  unread: req.db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND is_read=0').get(req.user.id).n }));
router.put('/notifications/read-all', requireAuth, (req, res) => { req.db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(req.user.id); res.json({ message: 'All marked as read' }); });
router.put('/notifications/:id/read', requireAuth, (req, res) => {
  if (!req.db.prepare('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?').run(req.params.id, req.user.id).changes) throw notFound('Notification not found');
  res.json({ message: 'Marked as read' });
});
// Generated SVG product art (so demo data never depends on third-party/copyrighted images)
router.get('/img/:seed.svg', (req, res) => {
  const seed = req.params.seed; let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const label = String(req.query.t || seed).replace(/[<>&"']/g, '').slice(0, 24); const view = Number(req.query.v) || 0;
  const h2 = (h + 40 + view * 25) % 360;
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,${88 - view * 3}%)"/><stop offset="1" stop-color="hsl(${h2},65%,76%)"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#g)"/><circle cx="${300 + view * 40 - 40}" cy="270" r="${120 - view * 10}" fill="hsl(${h},55%,45%)" opacity=".85"/><rect x="170" y="${360 + view * 6}" width="260" height="22" rx="11" fill="hsl(${h2},45%,35%)" opacity=".35"/>
<text x="300" y="${290}" font-family="Arial,sans-serif" font-size="64" font-weight="700" fill="#fff" text-anchor="middle">${label.slice(0, 2).toUpperCase()}</text>
<text x="300" y="520" font-family="Arial,sans-serif" font-size="26" fill="hsl(${h},40%,25%)" text-anchor="middle">${label}</text><text x="300" y="560" font-family="Arial,sans-serif" font-size="16" fill="hsl(${h},30%,35%)" text-anchor="middle" opacity=".7">demo image</text></svg>`);
});
module.exports = router;
