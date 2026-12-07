const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { BASE, shapeAll } = require('../services/products');
const { notFound } = require('../utils/http');
router.use(requireAuth);
const list = (db, uid) => shapeAll(db.prepare(`${BASE} JOIN wishlist w ON w.product_id=p.id WHERE w.user_id=? AND p.is_active=1 ORDER BY w.created_at DESC`).all(uid));
router.get('/', (req, res) => res.json({ products: list(req.db, req.user.id) }));
router.post('/:productId', (req, res) => {
  if (!req.db.prepare('SELECT 1 FROM products WHERE id=?').get(req.params.productId)) throw notFound('Product not found');
  req.db.prepare('INSERT OR IGNORE INTO wishlist(user_id,product_id) VALUES(?,?)').run(req.user.id, req.params.productId);
  res.status(201).json({ products: list(req.db, req.user.id) });
});
router.delete('/:productId', (req, res) => {
  req.db.prepare('DELETE FROM wishlist WHERE user_id=? AND product_id=?').run(req.user.id, req.params.productId);
  res.json({ products: list(req.db, req.user.id) });
});
module.exports = router;
