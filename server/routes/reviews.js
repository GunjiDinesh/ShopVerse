const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { bad } = require('../utils/http');
const v = require('../utils/validate');
function recalc(db, pid) {
  const r = db.prepare("SELECT COALESCE(ROUND(AVG(rating),1),0) a, COUNT(*) n FROM reviews WHERE product_id=? AND status='approved'").get(pid);
  db.prepare('UPDATE products SET rating=?, rating_count=? WHERE id=?').run(r.a, r.n, pid);
}
router.post('/', requireAuth, (req, res) => {
  const pid = v.int(req.body.productId, 'Product', { min: 1 });
  const rating = v.int(req.body.rating, 'Rating', { min: 1, max: 5 });
  const body = v.str(req.body.body, 'Review', { min: 5, max: 1000 });
  const title = v.str(req.body.title, 'Title', { optional: true, max: 100 });
  // verified purchase: a delivered order containing the product that has not been reviewed yet
  const o = req.db.prepare(`SELECT o.id FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.user_id=? AND i.product_id=? AND o.status='Delivered'
    AND NOT EXISTS(SELECT 1 FROM reviews r WHERE r.user_id=o.user_id AND r.product_id=i.product_id AND r.order_id=o.id) LIMIT 1`).get(req.user.id, pid);
  if (!o) {
    const dup = req.db.prepare('SELECT 1 FROM reviews WHERE user_id=? AND product_id=?').get(req.user.id, pid);
    throw bad(dup ? 'You have already reviewed this purchase' : 'Only customers with a delivered order for this product can review it');
  }
  req.db.transaction(() => {
    req.db.prepare('INSERT INTO reviews(product_id,user_id,order_id,rating,title,body) VALUES(?,?,?,?,?,?)').run(pid, req.user.id, o.id, rating, title, body);
    recalc(req.db, pid);
  })();
  res.status(201).json({ message: 'Thanks for your review!' });
});
router.get('/mine', requireAuth, (req, res) => res.json({ reviews: req.db.prepare(`SELECT r.*, p.name product_name, p.slug product_slug, p.images product_images FROM reviews r JOIN products p ON p.id=r.product_id
  WHERE r.user_id=? ORDER BY r.id DESC`).all(req.user.id).map((r) => ({ ...r, product_image: JSON.parse(r.product_images)[0], product_images: undefined })) }));
module.exports = { router, recalc };
