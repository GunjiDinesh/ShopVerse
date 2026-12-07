process.env.NODE_ENV = 'test';
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { openDb } = require('../db');
const { createApp } = require('../app');
const { seed } = require('../seeders/seed');

let app, db;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const login = async (email, password) => (await request(app).post('/api/auth/login').send({ email, password })).body.token;
const ADDR = { full_name: 'Test Buyer', phone: '9876543210', line1: '1 Test Street', city: 'Vijayawada', state: 'Andhra Pradesh', pincode: '520001' };

before(() => { db = openDb(':memory:'); seed(db); app = createApp(db); });

describe('security & auth', () => {
  test('rejects invalid login with a generic message', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'customer@demo.com', password: 'wrong' });
    assert.equal(r.status, 401); assert.match(r.body.error, /Invalid email or password/);
  });
  test('passwords are stored hashed', () => {
    const u = db.prepare("SELECT password_hash FROM users WHERE email='customer@demo.com'").get();
    assert.match(u.password_hash, /^\$2[aby]\$/); assert.notEqual(u.password_hash, 'Customer@123');
  });
  test('duplicate registration is rejected (409)', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'CUSTOMER@demo.com', password: 'Passw0rdX' });
    assert.equal(r.status, 409);
  });
  test('weak password and bad email are rejected', async () => {
    assert.equal((await request(app).post('/api/auth/register').send({ name: 'A B', email: 'a@b.co', password: 'weak' })).status, 400);
    assert.equal((await request(app).post('/api/auth/register').send({ name: 'A B', email: 'nope', password: 'Passw0rdX' })).status, 400);
  });
  test('protected routes need a token; admin routes reject customers', async () => {
    assert.equal((await request(app).get('/api/cart')).status, 401);
    assert.equal((await request(app).get('/api/admin/stats')).status, 401);
    const t = await login('customer@demo.com', 'Customer@123');
    assert.equal((await request(app).get('/api/admin/stats').set(auth(t))).status, 403);
    assert.equal((await request(app).post('/api/admin/products').set(auth(t)).send({})).status, 403);
  });
  test('SQL injection in search is harmless', async () => {
    const r = await request(app).get("/api/products").query({ q: "' OR 1=1; DROP TABLE products;--" });
    assert.equal(r.status, 200); assert.equal(r.body.total, 0);
    assert.ok(db.prepare('SELECT COUNT(*) n FROM products').get().n > 50);
  });
  test('malformed JSON and unknown endpoints return clean errors', async () => {
    const r = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    assert.equal(r.status, 400);
    assert.equal((await request(app).get('/api/nope')).status, 404);
  });
  test('password reset flow works and token is single-use', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Reset Me', email: 'reset@test.com', password: 'Oldpass1' });
    const f = await request(app).post('/api/auth/forgot-password').send({ email: 'reset@test.com' });
    const token = f.body.devResetLink.split('/').pop();
    assert.equal((await request(app).post('/api/auth/reset-password').send({ token, password: 'Newpass12' })).status, 200);
    assert.ok(await login('reset@test.com', 'Newpass12'));
    assert.equal((await request(app).post('/api/auth/reset-password').send({ token, password: 'Another123' })).status, 400);
  });
});

describe('catalogue: search, filters, sorting, pagination', () => {
  test('seed has 50+ products and 8+ categories', async () => {
    assert.ok((await request(app).get('/api/products?limit=1')).body.total >= 50);
    assert.ok((await request(app).get('/api/categories')).body.categories.length >= 8);
  });
  test('search by name, brand and category', async () => {
    assert.ok((await request(app).get('/api/products?q=smartphone')).body.total >= 1);
    assert.ok((await request(app).get('/api/products?q=Sportix')).body.products.every((p) => p.brand === 'Sportix'));
    assert.ok((await request(app).get('/api/products?q=footwear')).body.total >= 4);
  });
  test('price range, sorting and pagination are applied in the database', async () => {
    const r = await request(app).get('/api/products?minPrice=500&maxPrice=1500&sort=price_asc&limit=100');
    const prices = r.body.products.map((p) => p.sale_price);
    assert.ok(prices.length > 3); assert.ok(prices.every((p) => p >= 500 && p <= 1500));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    const d = (await request(app).get('/api/products?sort=price_desc&limit=100')).body.products.map((p) => p.sale_price);
    assert.deepEqual(d, [...d].sort((a, b) => b - a));
    const p1 = await request(app).get('/api/products?limit=10&page=1'), p2 = await request(app).get('/api/products?limit=10&page=2');
    assert.equal(p1.body.products.length, 10); assert.notEqual(p1.body.products[0].id, p2.body.products[0].id);
  });
  test('rating, discount, availability and category filters', async () => {
    assert.ok((await request(app).get('/api/products?rating=4&limit=100')).body.products.every((p) => p.rating >= 4));
    assert.ok((await request(app).get('/api/products?discount=50&limit=100')).body.products.every((p) => p.discount_percent >= 50));
    assert.ok((await request(app).get('/api/products?inStock=true&limit=100')).body.products.every((p) => p.stock > 0));
    assert.ok((await request(app).get('/api/products?category=books&limit=100')).body.products.every((p) => p.category_slug === 'books'));
  });
  test('empty results and suggestions', async () => {
    const r = await request(app).get('/api/products?q=zzzzqqqq'); assert.equal(r.body.total, 0); assert.deepEqual(r.body.products, []);
    assert.ok((await request(app).get('/api/products/suggest?q=run')).body.suggestions.length >= 1);
    assert.equal((await request(app).get('/api/products?minPrice=abc')).status, 400);
  });
  test('product detail, related and 404', async () => {
    const d = await request(app).get('/api/products/nova-x5-5g-smartphone-128gb');
    assert.equal(d.status, 200); assert.ok(d.body.product.images.length >= 3);
    assert.ok((await request(app).get(`/api/products/${d.body.product.id}/related`)).body.products.length > 0);
    assert.equal((await request(app).get('/api/products/does-not-exist')).status, 404);
  });
});

describe('critical user journey: register -> shop -> checkout -> admin fulfils -> customer notified', () => {
  const S = {};
  test('1-2 register and log in', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Journey User', email: 'journey@test.com', password: 'Journey@123' });
    assert.equal(r.status, 201); assert.ok(r.body.token);
    S.token = await login('journey@test.com', 'Journey@123'); assert.ok(S.token);
    assert.equal((await request(app).get('/api/auth/me').set(auth(S.token))).body.user.email, 'journey@test.com');
  });
  test('3-6 browse, search, filter, open product', async () => {
    const r = await request(app).get('/api/products?q=yoga&maxPrice=2000');
    assert.ok(r.body.total >= 1); S.product = r.body.products[0];
    assert.equal((await request(app).get(`/api/products/${S.product.slug}`).set(auth(S.token))).status, 200);
    assert.equal((await request(app).get('/api/products/recent').set(auth(S.token))).body.products[0].id, S.product.id);
  });
  test('7 wishlist add / list / remove', async () => {
    assert.equal((await request(app).post(`/api/wishlist/${S.product.id}`).set(auth(S.token))).status, 201);
    assert.equal((await request(app).get('/api/wishlist').set(auth(S.token))).body.products.length, 1);
    assert.equal((await request(app).delete(`/api/wishlist/${S.product.id}`).set(auth(S.token))).body.products.length, 0);
  });
  test('8-9 add to cart, change quantity, stock limit enforced', async () => {
    db.prepare('UPDATE products SET stock=5 WHERE id=?').run(S.product.id);
    const add = await request(app).post('/api/cart').set(auth(S.token)).send({ productId: S.product.id, qty: 1 });
    assert.equal(add.status, 201); S.line = add.body.items[0];
    const up = await request(app).put(`/api/cart/${S.line.id}`).set(auth(S.token)).send({ qty: 3 });
    assert.equal(up.body.items[0].qty, 3); assert.equal(up.body.totals.subtotal, S.product.sale_price * 3);
    assert.equal((await request(app).put(`/api/cart/${S.line.id}`).set(auth(S.token)).send({ qty: 6 })).status, 400);
    assert.equal((await request(app).post('/api/cart').set(auth(S.token)).send({ productId: S.product.id, qty: 3 })).status, 400); // 3 + 3 > 5
    assert.equal((await request(app).put(`/api/cart/${S.line.id}`).set(auth(S.token)).send({ qty: 0 })).status, 400);
  });
  test('10 coupons: valid, invalid, expired, used-up, below minimum', async () => {
    const c = (code) => request(app).get('/api/cart').query({ coupon: code }).set(auth(S.token));
    const ok = await c('WELCOME10');
    assert.equal(ok.body.totals.discount, Math.min(500, Math.round(ok.body.totals.subtotal * 0.1))); assert.equal(ok.body.couponError, null);
    assert.match((await c('NOPE')).body.couponError, /Invalid/);
    assert.match((await c('OLDDEAL')).body.couponError, /expired/);
    assert.match((await c('USEDUP')).body.couponError, /usage limit/);
    assert.match((await c('MEGA20')).body.couponError, /minimum/);
  });
  test('11-13 address, checkout validation, place order (UPI sandbox)', async () => {
    assert.equal((await request(app).post('/api/orders').set(auth(S.token)).send({ paymentMethod: 'cod' })).status, 400); // no address
    assert.equal((await request(app).post('/api/auth/addresses').set(auth(S.token)).send({ ...ADDR, pincode: '12' })).status, 400);
    const a = await request(app).post('/api/auth/addresses').set(auth(S.token)).send(ADDR);
    assert.equal(a.status, 201); S.addr = a.body.address.id;
    assert.equal((await request(app).post('/api/orders').set(auth(S.token)).send({ addressId: S.addr, paymentMethod: 'upi', upiId: 'bad' })).status, 400);
    const before = db.prepare('SELECT stock FROM products WHERE id=?').get(S.product.id).stock;
    const o = await request(app).post('/api/orders').set(auth(S.token)).send({ addressId: S.addr, paymentMethod: 'upi', upiId: 'journey@okbank', couponCode: 'WELCOME10', shippingMethod: 'standard' });
    assert.equal(o.status, 201, JSON.stringify(o.body)); S.order = o.body.order;
    assert.equal(S.order.status, 'Confirmed'); assert.equal(S.order.payment_status, 'Paid'); assert.equal(S.order.payment.simulated, 1);
    assert.equal(S.order.total, S.order.subtotal - S.order.discount + S.order.shipping); assert.equal(S.order.coupon_code, 'WELCOME10');
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get(S.product.id).stock, before - 3);
    assert.equal((await request(app).get('/api/cart').set(auth(S.token))).body.items.length, 0);
    assert.equal(db.prepare("SELECT used_count FROM coupons WHERE code='WELCOME10'").get().used_count, 1);
  });
  test('14-15 order appears in history, detail and invoice; other users cannot see it', async () => {
    assert.equal((await request(app).get('/api/orders').set(auth(S.token))).body.orders[0].id, S.order.id);
    const d = await request(app).get(`/api/orders/${S.order.id}`).set(auth(S.token));
    assert.ok(d.body.order.events.length >= 2); assert.equal(d.body.order.items[0].qty, 3);
    const inv = await request(app).get(`/api/orders/${S.order.id}/invoice`).set(auth(S.token));
    assert.match(inv.text, new RegExp(S.order.order_no));
    const other = await login('ananya@demo.com', 'Customer@123');
    assert.equal((await request(app).get(`/api/orders/${S.order.id}`).set(auth(other))).status, 404);
  });
  test('16-19 admin sees order, enforces valid transitions, customer is notified', async () => {
    const adm = await login('admin@demo.com', 'Admin@123');
    const list = await request(app).get('/api/admin/orders').set(auth(adm));
    assert.ok(list.body.orders.find((o) => o.id === S.order.id));
    const bad = await request(app).put(`/api/admin/orders/${S.order.id}/status`).set(auth(adm)).send({ status: 'Delivered' });
    assert.equal(bad.status, 400);
    for (const s of ['Processing', 'Shipped', 'Out for Delivery', 'Delivered']) {
      const r = await request(app).put(`/api/admin/orders/${S.order.id}/status`).set(auth(adm)).send({ status: s }); assert.equal(r.status, 200, JSON.stringify(r.body));
    }
    const n = await request(app).get('/api/notifications').set(auth(S.token));
    assert.ok(n.body.notifications.some((x) => /Delivered/.test(x.title))); assert.ok(n.body.unread >= 4);
    assert.equal((await request(app).put('/api/notifications/read-all').set(auth(S.token))).status, 200);
    assert.equal((await request(app).get('/api/notifications').set(auth(S.token))).body.unread, 0);
  });
  test('verified-purchase review: allowed once after delivery, updates average, no duplicates', async () => {
    const buyer = await request(app).get(`/api/products/${S.product.id}`).set(auth(S.token));
    assert.equal(buyer.body.canReview, true);
    const nobody = await login('priya@demo.com', 'Customer@123');
    assert.equal((await request(app).post('/api/reviews').set(auth(nobody)).send({ productId: S.product.id, rating: 5, body: 'never bought this' })).status, 400);
    assert.equal((await request(app).post('/api/reviews').set(auth(S.token)).send({ productId: S.product.id, rating: 9, body: 'too high rating' })).status, 400);
    assert.equal((await request(app).post('/api/reviews').set(auth(S.token)).send({ productId: S.product.id, rating: 5, title: 'Great', body: 'Really good mat' })).status, 201);
    assert.equal((await request(app).post('/api/reviews').set(auth(S.token)).send({ productId: S.product.id, rating: 4, body: 'second try' })).status, 400);
    const p = db.prepare('SELECT rating, rating_count FROM products WHERE id=?').get(S.product.id); assert.ok(p.rating_count >= 1 && p.rating > 0);
  });
  test('return request on delivered order, admin processes return and stock is restored', async () => {
    const before = db.prepare('SELECT stock FROM products WHERE id=?').get(S.product.id).stock;
    assert.equal((await request(app).post(`/api/orders/${S.order.id}/return`).set(auth(S.token)).send({ reason: 'x' })).status, 400);
    assert.equal((await request(app).post(`/api/orders/${S.order.id}/return`).set(auth(S.token)).send({ reason: 'Not as expected' })).status, 200);
    const adm = await login('admin@demo.com', 'Admin@123');
    assert.equal((await request(app).put(`/api/admin/orders/${S.order.id}/status`).set(auth(adm)).send({ status: 'Returned' })).status, 200);
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get(S.product.id).stock, before + 3);
    assert.match((await request(app).get(`/api/orders/${S.order.id}`).set(auth(S.token))).body.order.payment_status, /Refunded/);
  });
});

describe('orders: COD, failure paths, cancellation, stock', () => {
  let t, addr;
  before(async () => { t = await login('customer@demo.com', 'Customer@123'); addr = (await request(app).get('/api/auth/addresses').set(auth(t))).body.addresses[0].id; });
  test('empty cart cannot check out', async () => {
    await request(app).delete('/api/cart').set(auth(t));
    assert.equal((await request(app).post('/api/orders').set(auth(t)).send({ addressId: addr, paymentMethod: 'cod' })).status, 400);
  });
  test('out-of-stock product cannot be added', async () => {
    const oos = db.prepare('SELECT id FROM products WHERE stock=0 LIMIT 1').get();
    const r = await request(app).post('/api/cart').set(auth(t)).send({ productId: oos.id, qty: 1 });
    assert.equal(r.status, 400); assert.match(r.body.error, /out of stock/);
    assert.equal((await request(app).get(`/api/products?inStock=true&q=ceramic`)).body.total, 0);
  });
  test('stock changing between cart and checkout blocks the order and rolls back', async () => {
    const p = db.prepare('SELECT id FROM products WHERE stock>=5 AND price<1000 LIMIT 1').get();
    await request(app).post('/api/cart').set(auth(t)).send({ productId: p.id, qty: 4 });
    db.prepare('UPDATE products SET stock=2 WHERE id=?').run(p.id);
    const r = await request(app).post('/api/orders').set(auth(t)).send({ addressId: addr, paymentMethod: 'cod' });
    assert.equal(r.status, 400); assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get(p.id).stock, 2);
    assert.equal((await request(app).get('/api/cart').set(auth(t))).body.items.length, 1); // cart untouched
    await request(app).delete('/api/cart').set(auth(t));
  });
  test('COD order, then customer cancels: stock restored, status rules enforced', async () => {
    const p = db.prepare('SELECT id, stock FROM products WHERE stock>=5 LIMIT 1').get();
    await request(app).post('/api/cart').set(auth(t)).send({ productId: p.id, qty: 2 });
    const o = await request(app).post('/api/orders').set(auth(t)).send({ addressId: addr, paymentMethod: 'cod', shippingMethod: 'express' });
    assert.equal(o.status, 201); assert.equal(o.body.order.payment_status, 'Pending'); assert.equal(o.body.order.shipping, 99);
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get(p.id).stock, p.stock - 2);
    const c = await request(app).post(`/api/orders/${o.body.order.id}/cancel`).set(auth(t));
    assert.equal(c.status, 200); assert.equal(c.body.order.status, 'Cancelled');
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=?').get(p.id).stock, p.stock);
    assert.equal((await request(app).post(`/api/orders/${o.body.order.id}/cancel`).set(auth(t))).status, 400);
  });
  test('failed sandbox card payment leaves order Pending / Failed and cannot be confirmed', async () => {
    const p = db.prepare('SELECT id FROM products WHERE stock>=5 LIMIT 1').get();
    await request(app).post('/api/cart').set(auth(t)).send({ productId: p.id, qty: 1 });
    const o = await request(app).post('/api/orders').set(auth(t)).send({ addressId: addr, paymentMethod: 'card', sandboxOutcome: 'fail' });
    assert.equal(o.body.paymentFailed, true); assert.equal(o.body.order.payment_status, 'Failed'); assert.equal(o.body.order.status, 'Pending');
    const adm = await login('admin@demo.com', 'Admin@123');
    assert.equal((await request(app).put(`/api/admin/orders/${o.body.order.id}/status`).set(auth(adm)).send({ status: 'Confirmed' })).status, 400);
    assert.equal(JSON.stringify(o.body).match(/\d{13,19}/g), null); // no card-number-like data stored/returned
  });
  test('cart merge (guest -> account) reports skipped items', async () => {
    await request(app).delete('/api/cart').set(auth(t));
    const p = db.prepare('SELECT id FROM products WHERE stock>=5 LIMIT 1').get(); const oos = db.prepare('SELECT id FROM products WHERE stock=0 LIMIT 1').get();
    const r = await request(app).post('/api/cart/merge').set(auth(t)).send({ items: [{ productId: p.id, qty: 2 }, { productId: oos.id, qty: 1 }] });
    assert.equal(r.body.items.length, 1); assert.equal(r.body.skipped.length, 1);
  });
});

describe('admin management', () => {
  let adm;
  before(async () => { adm = await login('admin@demo.com', 'Admin@123'); });
  test('dashboard stats', async () => {
    const r = await request(app).get('/api/admin/stats').set(auth(adm));
    assert.equal(r.status, 200); assert.ok(r.body.revenue > 0); assert.ok(r.body.products >= 50); assert.ok(r.body.categoryPerformance.length > 0);
  });
  test('create category + product (notifies customers), edit, adjust stock, delete', async () => {
    const cat = await request(app).post('/api/admin/categories').set(auth(adm)).send({ name: 'Toys & Games', icon: '🧸' });
    assert.equal(cat.status, 201);
    assert.equal((await request(app).post('/api/admin/categories').set(auth(adm)).send({ name: 'Toys & Games' })).status, 409);
    const body = { name: 'Test Building Blocks', brand: 'Brickly', categoryId: cat.body.category.id, description: 'Fun blocks', price: 999, discountPercent: 20, stock: 15 };
    const bad = await request(app).post('/api/admin/products').set(auth(adm)).send({ ...body, price: -5 }); assert.equal(bad.status, 400);
    const before = db.prepare("SELECT COUNT(*) n FROM notifications WHERE type='new_product'").get().n;
    const p = await request(app).post('/api/admin/products').set(auth(adm)).send(body);
    assert.equal(p.status, 201); assert.equal(p.body.product.sale_price, 799);
    assert.ok(db.prepare("SELECT COUNT(*) n FROM notifications WHERE type='new_product'").get().n > before);
    assert.equal((await request(app).put(`/api/admin/products/${p.body.product.id}`).set(auth(adm)).send({ ...body, price: 1200 })).body.product.price, 1200);
    assert.equal((await request(app).put(`/api/admin/products/${p.body.product.id}/stock`).set(auth(adm)).send({ change: -100 })).status, 400);
    assert.equal((await request(app).put(`/api/admin/products/${p.body.product.id}/stock`).set(auth(adm)).send({ change: 5, reason: 'restock' })).body.product.stock, 20);
    assert.equal((await request(app).delete(`/api/admin/categories/${cat.body.category.id}`).set(auth(adm))).status, 400);
    assert.equal((await request(app).delete(`/api/admin/products/${p.body.product.id}`).set(auth(adm))).status, 200);
    assert.equal((await request(app).delete(`/api/admin/categories/${cat.body.category.id}`).set(auth(adm))).status, 200);
  });
  test('product with order history is deactivated, not deleted', async () => {
    const id = db.prepare('SELECT product_id id FROM order_items LIMIT 1').get().id;
    assert.equal((await request(app).delete(`/api/admin/products/${id}`).set(auth(adm))).body.deactivated, true);
    assert.equal((await request(app).get(`/api/products/${id}`)).status, 404);
  });
  test('coupon CRUD and use at checkout', async () => {
    const c = await request(app).post('/api/admin/coupons').set(auth(adm)).send({ code: 'test50', type: 'fixed', value: 50, minPurchase: 100 });
    assert.equal(c.status, 201); assert.equal(c.body.coupon.code, 'TEST50');
    assert.equal((await request(app).post('/api/admin/coupons').set(auth(adm)).send({ code: 'TEST50', type: 'fixed', value: 50 })).status, 409);
    assert.equal((await request(app).put(`/api/admin/coupons/${c.body.coupon.id}`).set(auth(adm)).send({ code: 'TEST50', type: 'percent', value: 15, isActive: false })).status, 200);
    const t = await login('customer@demo.com', 'Customer@123');
    assert.match((await request(app).post('/api/coupons/validate').set(auth(t)).send({ code: 'TEST50', subtotal: 1000 })).body.error, /Invalid/);
  });
  test('review moderation hides a review and recalculates the rating', async () => {
    const r = db.prepare("SELECT id, product_id FROM reviews LIMIT 1").get();
    const before = db.prepare('SELECT rating_count n FROM products WHERE id=?').get(r.product_id).n;
    await request(app).put(`/api/admin/reviews/${r.id}/status`).set(auth(adm)).send({ status: 'hidden' });
    assert.equal(db.prepare('SELECT rating_count n FROM products WHERE id=?').get(r.product_id).n, before - 1);
  });
  test('banners, broadcast notifications, customers list and deactivation', async () => {
    assert.equal((await request(app).post('/api/admin/banners').set(auth(adm)).send({ title: 'Test banner', link: '/products' })).status, 201);
    assert.ok((await request(app).get('/api/home')).body.banners.some((b) => b.title === 'Test banner'));
    const n = await request(app).post('/api/admin/notifications').set(auth(adm)).send({ title: 'Flash sale', message: 'Starts now' }); assert.ok(n.body.sent >= 5);
    const users = (await request(app).get('/api/admin/users').set(auth(adm))).body.users;
    const u = users.find((x) => x.email === 'karthik@demo.com');
    await request(app).put(`/api/admin/users/${u.id}/active`).set(auth(adm)).send({ active: false });
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'karthik@demo.com', password: 'Customer@123' })).status, 403);
    const self = users.find((x) => x.email === 'admin@demo.com');
    assert.equal((await request(app).put(`/api/admin/users/${self.id}/active`).set(auth(adm)).send({ active: false })).status, 400);
  });
  test('upload rejects non-images and accepts a real PNG', async () => {
    const bad = await request(app).post('/api/uploads').set(auth(adm)).attach('image', Buffer.from('not an image'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(bad.status, 400);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const ok = await request(app).post('/api/uploads').set(auth(adm)).attach('image', png, { filename: 'a.png', contentType: 'image/png' });
    assert.equal(ok.status, 201); assert.match(ok.body.url, /^\/uploads\/.+\.png$/);
    require('fs').unlinkSync(require('path').join(__dirname, '..', ok.body.url));
    assert.equal((await request(app).post('/api/uploads').set(auth(adm)).attach('image', Buffer.from('x'), { filename: 'x.txt', contentType: 'text/plain' })).status, 400);
  });
});
