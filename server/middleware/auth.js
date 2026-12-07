const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../utils/http');
const sign = (u) => jwt.sign({ sub: u.id, role: u.role }, config.jwtSecret, { expiresIn: config.jwtExpires });
function load(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret);
    const u = req.db.prepare('SELECT id,name,email,role,phone,avatar,is_active FROM users WHERE id=?').get(p.sub);
    return u && u.is_active ? u : null;
  } catch { return null; }
}
const requireAuth = (req, _res, next) => {
  const u = load(req);
  if (!u) return next(new HttpError(401, 'Please log in to continue'));
  req.user = u; next();
};
const optionalAuth = (req, _res, next) => { req.user = load(req); next(); };
const requireAdmin = (req, res, next) => requireAuth(req, res, (e) => {
  if (e) return next(e);
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Administrator access required'));
  next();
});
module.exports = { sign, requireAuth, optionalAuth, requireAdmin };
