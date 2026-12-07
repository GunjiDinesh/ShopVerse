const router = require('express').Router();
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');
const { bad, notFound, esc } = require('../utils/http');
const v = require('../utils/validate');
const { totals } = require('../services/pricing');
const { cartLines } = require('./cart');
const { notify } = require('../services/notify');

// Allowed admin status transitions
const FLOW = { Pending: ['Confirmed', 'Cancelled'], Confirmed: ['Processing', 'Cancelled'], Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery'], 'Out for Delivery': ['Delivered'], Delivered: ['Returned'], Cancelled: [], Returned: [] };
const CUSTOMER_CANCELLABLE = ['Pending', 'Confirmed', 'Processing'];

function restock(db, orderId, reason) {
  for (const i of db.prepare('SELECT product_id, qty FROM order_items WHERE order_id=?').all(orderId)) {
    db.prepare('UPDATE products SET stock=stock+?, sold_count=MAX(0,sold_count-?) WHERE id=?').run(i.qty, i.qty, i.product_id);
    db.prepare('INSERT INTO inventory_log(product_id,change,reason,ref) VALUES(?,?,?,?)').run(i.product_id, i.qty, reason, String(orderId));
  }
}
function setStatus(db, order, status, note) {
  db.transaction(() => {
    let payStatus = order.payment_status;
    if (status === 'Delivered' && order.payment_method === 'cod') payStatus = 'Paid';
    if ((status === 'Cancelled' || status === 'Returned') && payStatus === 'Paid') payStatus = 'Refunded (simulated)';
    if (status === 'Cancelled' && payStatus === 'Pending') payStatus = 'Cancelled';
    if (status === 'Cancelled' || status === 'Returned') restock(db, order.id, status === 'Cancelled' ? 'order_cancelled' : 'order_returned');
    db.prepare("UPDATE orders SET status=?, payment_status=?, updated_at=datetime('now') WHERE id=?").run(status, payStatus, order.id);
    db.prepare("UPDATE payments SET status=? WHERE order_id=?").run(payStatus, order.id);
    db.prepare('INSERT INTO order_events(order_id,status,note) VALUES(?,?,?)').run(order.id, status, note || null);
    const MSG = { Confirmed: 'has been confirmed', Processing: 'is being prepared', Shipped: 'has been shipped', 'Out for Delivery': 'is out for delivery', Delivered: 'has been delivered',
      Cancelled: 'has been cancelled', Returned: 'return has been processed' };
    const type = status === 'Shipped' || status === 'Out for Delivery' ? 'shipping' : status === 'Delivered' ? 'delivery' : 'order';
    notify(db, order.user_id, type, `Order ${order.order_no}: ${status}`, `Your order ${order.order_no} ${MSG[status] || status}.`, `/account/orders/${order.id}`, { email: true });
  })();
}

function detail(db, order) {
  return { ...order, address: JSON.parse(order.address), return_requested: !!order.return_requested,
    items: db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id),
    events: db.prepare('SELECT status,note,created_at FROM order_events WHERE order_id=? ORDER BY id').all(order.id),
    payment: db.prepare('SELECT method,amount,status,provider,reference,simulated,created_at FROM payments WHERE order_id=?').get(order.id),
    canCancel: CUSTOMER_CANCELLABLE.includes(order.status), canReturn: order.status === 'Delivered' && !order.return_requested };
}

router.use(requireAuth);

router.post('/', (req, res) => {
  const b = req.body;
  const method = String(b.paymentMethod || '');
  if (!['cod', 'upi', 'card'].includes(method)) throw bad('Select a payment method');
  const addr = req.db.prepare('SELECT * FROM addresses WHERE id=? AND user_id=?').get(b.addressId, req.user.id);
  if (!addr) throw bad('Select a valid delivery address');
  let upi = '';
  if (method === 'upi') { upi = String(b.upiId || '').trim(); if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) throw bad('Enter a valid UPI ID (e.g. name@bank)'); }
  const outcome = method === 'card' ? (b.sandboxOutcome === 'fail' ? 'fail' : 'success') : 'success';

  const result = req.db.transaction(() => {
    const lines = cartLines(req.db, req.user.id);
    if (!lines.length) throw bad('Your cart is empty');
    // stock check + decrement inside the transaction (guarded UPDATE prevents overselling)
    for (const l of lines) {
      const r = req.db.prepare('UPDATE products SET stock=stock-?, sold_count=sold_count+? WHERE id=? AND stock>=?').run(l.qty, l.qty, l.product_id, l.qty);
      if (!r.changes) throw bad(`Sorry, "${l.name}" does not have ${l.qty} unit(s) in stock any more`);
      req.db.prepare('INSERT INTO inventory_log(product_id,change,reason,ref) VALUES(?,?,?,?)').run(l.product_id, -l.qty, 'order_placed', req.user.id + ':checkout');
    }
    const t = totals(req.db, lines, { shippingMethod: b.shippingMethod || 'standard', couponCode: b.couponCode || undefined });
    if (t.couponCode) {
      const r = req.db.prepare('UPDATE coupons SET used_count=used_count+1 WHERE code=? AND (usage_limit IS NULL OR used_count<usage_limit)').run(t.couponCode);
      if (!r.changes) throw bad('This coupon has reached its usage limit');
    }
    const orderNo = 'SV' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
    const failed = method === 'card' && outcome === 'fail';
    const payStatus = failed ? 'Failed' : method === 'cod' ? 'Pending' : 'Paid';
    const snapshot = JSON.stringify({ full_name: addr.full_name, phone: addr.phone, line1: addr.line1, line2: addr.line2, city: addr.city, state: addr.state, pincode: addr.pincode });
    const oid = req.db.prepare(`INSERT INTO orders(order_no,user_id,address,subtotal,discount,shipping,tax,total,coupon_code,shipping_method,status,payment_method,payment_status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(orderNo, req.user.id, snapshot, t.subtotal, t.discount, t.shipping, t.tax, t.total, t.couponCode, b.shippingMethod || 'standard',
      failed ? 'Pending' : 'Confirmed', method, payStatus).lastInsertRowid;
    for (const l of lines) req.db.prepare('INSERT INTO order_items(order_id,product_id,name,image,variant,unit_price,qty) VALUES(?,?,?,?,?,?,?)').run(oid, l.product_id, l.name, l.image, l.variant, l.unit_price, l.qty);
    req.db.prepare('INSERT INTO payments(order_id,method,amount,status,provider,reference,simulated) VALUES(?,?,?,?,?,?,1)')
      .run(oid, method, t.total, payStatus, method === 'cod' ? 'cash-on-delivery' : method === 'upi' ? 'upi-simulator' : 'card-sandbox', method === 'upi' ? upi : 'sbx_' + crypto.randomBytes(6).toString('hex'));
    req.db.prepare('INSERT INTO order_events(order_id,status,note) VALUES(?,?,?)').run(oid, 'Pending', 'Order placed');
    if (!failed) req.db.prepare('INSERT INTO order_events(order_id,status,note) VALUES(?,?,?)').run(oid, 'Confirmed', 'Order confirmed');
    req.db.prepare('DELETE FROM cart_items WHERE user_id=?').run(req.user.id);
    notify(req.db, req.user.id, 'order', `Order ${orderNo} placed`, failed ? 'Your sandbox card payment failed. The order is pending payment.' : `Thanks! We received your order of ₹${t.total}.`, `/account/orders/${oid}`, { email: true });
    notify(req.db, req.user.id, 'payment', `Payment ${payStatus.toLowerCase()}`, `Payment for ${orderNo} (${method.toUpperCase()}, simulated): ${payStatus}.`, `/account/orders/${oid}`);
    return { oid, failed };
  })();
  res.status(201).json({ order: detail(req.db, req.db.prepare('SELECT * FROM orders WHERE id=?').get(result.oid)), paymentFailed: result.failed });
});

router.get('/', (req, res) => {
  const rows = req.db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id);
  res.json({ orders: rows.map((o) => ({ ...detail(req.db, o) })) });
});
const own = (req) => { const o = req.db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(req.params.id, req.user.id); if (!o) throw notFound('Order not found'); return o; };
router.get('/:id', (req, res) => res.json({ order: detail(req.db, own(req)) }));
router.post('/:id/cancel', (req, res) => {
  const o = own(req);
  if (!CUSTOMER_CANCELLABLE.includes(o.status)) throw bad(`Orders that are "${o.status}" can no longer be cancelled`);
  setStatus(req.db, o, 'Cancelled', 'Cancelled by customer');
  res.json({ order: detail(req.db, req.db.prepare('SELECT * FROM orders WHERE id=?').get(o.id)) });
});
router.post('/:id/return', (req, res) => {
  const o = own(req);
  if (o.status !== 'Delivered') throw bad('Only delivered orders can be returned');
  if (o.return_requested) throw bad('A return has already been requested');
  const reason = v.str(req.body.reason, 'Reason', { min: 3, max: 300 });
  req.db.prepare("UPDATE orders SET return_requested=1, return_reason=?, updated_at=datetime('now') WHERE id=?").run(reason, o.id);
  req.db.prepare('INSERT INTO order_events(order_id,status,note) VALUES(?,?,?)').run(o.id, 'Delivered', 'Return requested: ' + reason);
  notify(req.db, o.user_id, 'order', `Return requested for ${o.order_no}`, 'We have received your return request.', `/account/orders/${o.id}`);
  res.json({ order: detail(req.db, req.db.prepare('SELECT * FROM orders WHERE id=?').get(o.id)) });
});
router.get('/:id/invoice', (req, res) => {
  const o = detail(req.db, own(req));
  const a = o.address;
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.order_no)}</title>
<style>body{font-family:Arial,sans-serif;max-width:760px;margin:30px auto;color:#222}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}.r{text-align:right}h1{margin:0}.m{color:#666;font-size:13px}</style></head><body>
<h1>ShopVerse</h1><p class="m">Tax invoice (demo project - not a legal invoice)</p><p><b>Invoice for order ${esc(o.order_no)}</b><br>Date: ${esc(o.created_at)}<br>Payment: ${esc(o.payment_method.toUpperCase())} - ${esc(o.payment_status)} (simulated)</p>
<p><b>Ship to:</b><br>${esc(a.full_name)}<br>${esc(a.line1)} ${esc(a.line2)}<br>${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}<br>${esc(a.phone)}</p>
<table><tr><th>Item</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Amount</th></tr>
${o.items.map((i) => `<tr><td>${esc(i.name)} ${esc(i.variant)}</td><td class="r">₹${i.unit_price}</td><td class="r">${i.qty}</td><td class="r">₹${i.unit_price * i.qty}</td></tr>`).join('')}</table>
<p class="r">Subtotal: ₹${o.subtotal}<br>Discount${o.coupon_code ? ' (' + esc(o.coupon_code) + ')' : ''}: -₹${o.discount}<br>Shipping: ₹${o.shipping}<br>GST included (18%): ₹${o.tax}<br><b>Total: ₹${o.total}</b></p>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
});
module.exports = { router, setStatus, detail, FLOW };
