const { sale } = require('./pricing');
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const BASE = `SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id`;
function shape(p) {
  if (!p) return p;
  return { ...p, images: parse(p.images, []), variants: parse(p.variants, {}), specs: parse(p.specs, {}),
    featured: !!p.featured, is_active: !!p.is_active, sale_price: sale(p), in_stock: p.stock > 0 };
}
const shapeAll = (rows) => rows.map(shape);
module.exports = { BASE, shape, shapeAll, parse };
