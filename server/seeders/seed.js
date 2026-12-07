const bcrypt = require('bcryptjs');
const data = require('./data');
const { slugify } = require('../utils/validate');

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TABLES = ['notifications', 'product_views', 'reviews', 'payments', 'order_events', 'order_items', 'orders', 'cart_items', 'wishlist', 'inventory_log', 'addresses', 'products', 'categories', 'coupons', 'banners', 'subscribers', 'users'];
const REVIEWS = [['Great value', 'Exactly as described and arrived quickly. Very happy with the quality.'], ['Good, with small gripes', 'Does the job well. Packaging could be better but the product is solid.'], ['Loved it', 'Better than I expected for the price. Would buy again.'], ['Worth it', 'Solid build and good finish. Using it daily with no issues.'], ['Decent purchase', 'Nice product overall. Delivery was on time.']];

function seed(db, { reset = false } = {}) {
  const r = rng(42);
  db.transaction(() => {
    if (reset) TABLES.forEach((t) => db.prepare(`DELETE FROM ${t}`).run());
    const hash = (p) => bcrypt.hashSync(p, 10);
    const U = db.prepare('INSERT INTO users(name,email,password_hash,role,phone) VALUES(?,?,?,?,?)');
    U.run('Demo Admin', 'admin@demo.com', hash('Admin@123'), 'admin', '9000000001');
    const customers = [['Demo Customer', 'customer@demo.com', 'Customer@123'], ['Ananya Rao', 'ananya@demo.com', 'Customer@123'], ['Rohit Sharma', 'rohit@demo.com', 'Customer@123'],
      ['Priya Nair', 'priya@demo.com', 'Customer@123'], ['Karthik Reddy', 'karthik@demo.com', 'Customer@123']].map(([n, e, p], i) => ({ id: Number(U.run(n, e, hash(p), 'customer', '90000001' + (10 + i)).lastInsertRowid), name: n }));
    const cities = [['Vijayawada', 'Andhra Pradesh', '520010'], ['Hyderabad', 'Telangana', '500081'], ['Bengaluru', 'Karnataka', '560001'], ['Chennai', 'Tamil Nadu', '600001'], ['Mumbai', 'Maharashtra', '400001']];
    const A = db.prepare('INSERT INTO addresses(user_id,full_name,phone,line1,line2,city,state,pincode,is_default) VALUES(?,?,?,?,?,?,?,?,1)');
    const addrOf = {};
    customers.forEach((c, i) => { const [city, state, pin] = cities[i]; const id = A.run(c.id, c.name, '90000001' + (10 + i), `${12 + i}-3-45, Gandhi Nagar`, 'Near City Park', city, state, pin).lastInsertRowid; addrOf[c.id] = { full_name: c.name, phone: '90000001' + (10 + i), line1: `${12 + i}-3-45, Gandhi Nagar`, line2: 'Near City Park', city, state, pincode: pin }; });

    const catId = {};
    for (const [name, icon, desc] of data.categories) catId[name] = Number(db.prepare('INSERT INTO categories(name,slug,icon,description) VALUES(?,?,?,?)').run(name, slugify(name), icon, desc).lastInsertRowid);
    const P = db.prepare(`INSERT INTO products(name,slug,brand,category_id,description,price,discount_percent,stock,images,variants,specs,sold_count,featured,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now',?))`);
    const prodRows = [];
    data.products.forEach(([name, brand, cat, price, disc, stock, desc, variants, specs], i) => {
      const slug = slugify(name);
      const imgs = [0, 1, 2].map((v) => `/api/img/${slug}.svg?t=${encodeURIComponent(name.slice(0, 22))}&v=${v}`);
      const id = Number(P.run(name, slug, brand, catId[cat], desc + ' (Demo product)', price, disc, stock, JSON.stringify(imgs), JSON.stringify(variants), JSON.stringify({ Brand: brand, ...specs }), Math.floor(r() * 300) + 10, i % 5 === 0 ? 1 : 0, `-${(data.products.length - i) * 7} hours`).lastInsertRowid);
      if (stock) db.prepare('INSERT INTO inventory_log(product_id,change,reason) VALUES(?,?,?)').run(id, stock, 'initial_stock');
      prodRows.push({ id, name, price, disc, stock, variants });
    });
    for (const [code, type, value, min, max, exp, lim, active, desc] of data.coupons)
      db.prepare('INSERT INTO coupons(code,type,value,min_purchase,max_discount,expires_at,usage_limit,used_count,is_active,description) VALUES(?,?,?,?,?,?,?,?,?,?)').run(code, type, value, min, max, exp, lim, code === 'USEDUP' ? 1 : 0, active, desc);
    data.banners.forEach(([t, s, cta, link, color], i) => db.prepare('INSERT INTO banners(title,subtitle,cta_text,link,color,position) VALUES(?,?,?,?,?,?)').run(t, s, cta, link, color, i));

    // sample orders (history spread across the last 14 days)
    const flow = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
    const O = db.prepare(`INSERT INTO orders(order_no,user_id,address,subtotal,discount,shipping,tax,total,shipping_method,status,payment_method,payment_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,datetime('now',?),datetime('now',?))`);
    const reviewed = new Set(); let n = 0;
    for (let k = 0; k < 30; k++) {
      const c = customers[k % customers.length]; const items = []; const cnt = 1 + Math.floor(r() * 3);
      for (let j = 0; j < cnt; j++) { const p = prodRows[Math.floor(r() * prodRows.length)]; if (p.stock > 5 && !items.find((x) => x.p.id === p.id)) items.push({ p, qty: 1 + Math.floor(r() * 2) }); }
      if (!items.length) continue;
      const status = k < 18 ? 'Delivered' : k === 18 ? 'Cancelled' : flow[Math.floor(r() * 5)];
      const sub = items.reduce((s, x) => s + Math.round(x.p.price * (100 - x.p.disc) / 100) * x.qty, 0); const ship = sub >= 499 ? 0 : 49;
      const method = ['cod', 'upi', 'card'][k % 3]; const total = sub + ship; const days = `-${Math.floor(r() * 13) + (status === 'Delivered' ? 1 : 0)} days`;
      const pay = status === 'Cancelled' ? 'Cancelled' : status === 'Delivered' || method !== 'cod' ? 'Paid' : 'Pending';
      const oid = Number(O.run(`SV${(1000 + ++n)}SEED`, c.id, JSON.stringify(addrOf[c.id]), sub, 0, ship, Math.round(sub * 18 / 118), total, 'standard', status, method, pay, days, days).lastInsertRowid);
      db.prepare('INSERT INTO payments(order_id,method,amount,status,provider,reference,simulated) VALUES(?,?,?,?,?,?,1)').run(oid, method, total, pay, method === 'cod' ? 'cash-on-delivery' : method === 'upi' ? 'upi-simulator' : 'card-sandbox', 'seed_' + oid);
      const evs = status === 'Cancelled' ? ['Pending', 'Cancelled'] : flow.slice(0, flow.indexOf(status) + 1);
      evs.forEach((s) => db.prepare('INSERT INTO order_events(order_id,status,note) VALUES(?,?,?)').run(oid, s, null));
      for (const { p, qty } of items) {
        db.prepare('INSERT INTO order_items(order_id,product_id,name,image,variant,unit_price,qty) VALUES(?,?,?,?,?,?,?)').run(oid, p.id, p.name, `/api/img/${slugify(p.name)}.svg?t=${encodeURIComponent(p.name.slice(0, 22))}&v=0`, '', Math.round(p.price * (100 - p.disc) / 100), qty);
        if (status === 'Delivered' && r() < 0.85 && !reviewed.has(c.id + ':' + p.id)) {
          reviewed.add(c.id + ':' + p.id); const rv = REVIEWS[Math.floor(r() * REVIEWS.length)]; const rating = r() < 0.55 ? 5 : r() < 0.75 ? 4 : r() < 0.9 ? 3 : 2;
          db.prepare('INSERT INTO reviews(product_id,user_id,order_id,rating,title,body) VALUES(?,?,?,?,?,?)').run(p.id, c.id, oid, rating, rv[0], rv[1]);
        }
      }
    }
    db.prepare(`UPDATE products SET rating=COALESCE((SELECT ROUND(AVG(rating),1) FROM reviews WHERE product_id=products.id AND status='approved'),0),
      rating_count=(SELECT COUNT(*) FROM reviews WHERE product_id=products.id AND status='approved')`).run();
    const demo = customers[0].id; const N = db.prepare('INSERT INTO notifications(user_id,type,title,message,link) VALUES(?,?,?,?,?)');
    N.run(demo, 'promo', 'Festive Mega Sale is live', 'Up to 55% off. Use WELCOME10 for an extra 10% off.', '/products?sort=discount');
    N.run(demo, 'new_product', 'New arrivals in Electronics', 'Check out the latest phones and audio gear.', '/products?category=electronics');
    N.run(demo, 'account', 'Welcome to ShopVerse', 'This is a demo store with sample data.', '/products');
  })();
}
module.exports = { seed };
if (require.main === module) {
  const config = require('../config'); const { openDb } = require('../db');
  const db = openDb(config.dbPath); seed(db, { reset: true });
  console.log('Seeded: 10 categories, ' + db.prepare('SELECT COUNT(*) n FROM products').get().n + ' products, demo users.\nCustomer: customer@demo.com / Customer@123\nAdmin:    admin@demo.com / Admin@123');
}
