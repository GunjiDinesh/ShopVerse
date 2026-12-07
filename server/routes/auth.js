const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const config = require('../config');
const { sign, requireAuth } = require('../middleware/auth');
const { bad, notFound, HttpError } = require('../utils/http');
const v = require('../utils/validate');
const { sendMail, notify } = require('../services/notify');

const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, avatar: u.avatar });

router.post('/register', (req, res) => {
  const name = v.str(req.body.name, 'Name', { min: 2, max: 60 });
  const email = v.email(req.body.email);
  const password = v.password(req.body.password);
  if (req.db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new HttpError(409, 'An account with this email already exists');
  const hash = bcrypt.hashSync(password, 10);
  const id = req.db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name, email, hash).lastInsertRowid;
  notify(req.db, id, 'account', 'Welcome to ShopVerse!', 'Your account is ready. Explore today\'s offers.', '/products');
  const user = req.db.prepare('SELECT * FROM users WHERE id=?').get(id);
  res.status(201).json({ token: sign(user), user: pub(user) });
});

router.post('/login', (req, res) => {
  const email = v.email(req.body.email);
  const u = req.db.prepare('SELECT * FROM users WHERE email=?').get(email);
  // same message for unknown user / wrong password to avoid account enumeration
  if (!u || !bcrypt.compareSync(String(req.body.password || ''), u.password_hash)) throw new HttpError(401, 'Invalid email or password');
  if (!u.is_active) throw new HttpError(403, 'This account has been deactivated');
  res.json({ token: sign(u), user: pub(u) });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: pub(req.user) }));

router.put('/profile', requireAuth, (req, res) => {
  const name = v.str(req.body.name, 'Name', { min: 2, max: 60 });
  const phone = req.body.phone ? v.phone(req.body.phone) : null;
  const avatar = req.body.avatar === undefined ? req.user.avatar : (String(req.body.avatar).startsWith('/uploads/') ? req.body.avatar : null);
  req.db.prepare("UPDATE users SET name=?,phone=?,avatar=?,updated_at=datetime('now') WHERE id=?").run(name, phone, avatar, req.user.id);
  res.json({ user: pub(req.db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) });
});

router.put('/password', requireAuth, (req, res) => {
  const u = req.db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(String(req.body.currentPassword || ''), u.password_hash)) throw bad('Current password is incorrect');
  const np = v.password(req.body.newPassword, 'New password');
  req.db.prepare("UPDATE users SET password_hash=?,updated_at=datetime('now') WHERE id=?").run(bcrypt.hashSync(np, 10), u.id);
  res.json({ message: 'Password updated' });
});

router.post('/forgot-password', (req, res) => {
  const email = v.email(req.body.email);
  const u = req.db.prepare('SELECT * FROM users WHERE email=?').get(email);
  const out = { message: 'If that email is registered, a reset link has been sent.' };
  if (u) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    req.db.prepare('UPDATE users SET reset_token_hash=?, reset_expires=? WHERE id=?').run(hash, new Date(Date.now() + 3600e3).toISOString(), u.id);
    const link = `${config.clientUrl}/reset-password/${token}`;
    sendMail(u.email, 'Reset your ShopVerse password', `Use this link within 1 hour: ${link}`);
    // Local development only: SMTP is usually not configured, so expose the link so the flow is testable.
    if (!config.isProd) { out.devResetLink = link; out.note = 'Development mode: email is not sent unless SMTP is configured, so the link is shown here.'; }
  }
  res.json(out);
});

router.post('/reset-password', (req, res) => {
  const np = v.password(req.body.password, 'New password');
  const hash = crypto.createHash('sha256').update(String(req.body.token || '')).digest('hex');
  const u = req.db.prepare('SELECT * FROM users WHERE reset_token_hash=?').get(hash);
  if (!u || new Date(u.reset_expires) < new Date()) throw bad('This reset link is invalid or has expired');
  req.db.prepare("UPDATE users SET password_hash=?, reset_token_hash=NULL, reset_expires=NULL WHERE id=?").run(bcrypt.hashSync(np, 10), u.id);
  res.json({ message: 'Password reset. You can now log in.' });
});

// ---- addresses ----
function addrBody(b) {
  return { full_name: v.str(b.full_name, 'Full name', { min: 2, max: 80 }), phone: v.phone(b.phone), line1: v.str(b.line1, 'Address line 1', { max: 150 }),
    line2: v.str(b.line2, 'Address line 2', { optional: true, max: 150 }), city: v.str(b.city, 'City', { max: 60 }),
    state: v.str(b.state, 'State', { max: 60 }), pincode: v.pincode(b.pincode), is_default: b.is_default ? 1 : 0 };
}
router.get('/addresses', requireAuth, (req, res) => res.json({ addresses: req.db.prepare('SELECT * FROM addresses WHERE user_id=? ORDER BY is_default DESC, id DESC').all(req.user.id) }));
router.post('/addresses', requireAuth, (req, res) => {
  const a = addrBody(req.body);
  const first = !req.db.prepare('SELECT 1 FROM addresses WHERE user_id=?').get(req.user.id);
  const id = req.db.transaction(() => {
    if (a.is_default || first) req.db.prepare('UPDATE addresses SET is_default=0 WHERE user_id=?').run(req.user.id);
    return req.db.prepare('INSERT INTO addresses(user_id,full_name,phone,line1,line2,city,state,pincode,is_default) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(req.user.id, a.full_name, a.phone, a.line1, a.line2, a.city, a.state, a.pincode, a.is_default || first ? 1 : 0).lastInsertRowid;
  })();
  res.status(201).json({ address: req.db.prepare('SELECT * FROM addresses WHERE id=?').get(id) });
});
router.put('/addresses/:id', requireAuth, (req, res) => {
  const cur = req.db.prepare('SELECT * FROM addresses WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!cur) throw notFound('Address not found');
  const a = addrBody(req.body);
  req.db.transaction(() => {
    if (a.is_default) req.db.prepare('UPDATE addresses SET is_default=0 WHERE user_id=?').run(req.user.id);
    req.db.prepare('UPDATE addresses SET full_name=?,phone=?,line1=?,line2=?,city=?,state=?,pincode=?,is_default=? WHERE id=?')
      .run(a.full_name, a.phone, a.line1, a.line2, a.city, a.state, a.pincode, a.is_default, cur.id);
  })();
  res.json({ address: req.db.prepare('SELECT * FROM addresses WHERE id=?').get(cur.id) });
});
router.delete('/addresses/:id', requireAuth, (req, res) => {
  const r = req.db.prepare('DELETE FROM addresses WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  if (!r.changes) throw notFound('Address not found');
  res.json({ message: 'Address deleted' });
});
module.exports = router;
