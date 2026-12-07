const { bad, clean } = require('./http');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function str(v, field, { min = 1, max = 200, optional = false } = {}) {
  if (v === undefined || v === null || v === '') { if (optional) return ''; throw bad(`${field} is required`); }
  if (typeof v !== 'string') throw bad(`${field} must be text`);
  const s = clean(v);
  if (s.length < min) throw bad(`${field} must be at least ${min} characters`);
  if (s.length > max) throw bad(`${field} must be at most ${max} characters`);
  return s;
}
function email(v) {
  const s = str(v, 'Email', { max: 120 }).toLowerCase();
  if (!EMAIL.test(s)) throw bad('Enter a valid email address');
  return s;
}
function password(v, field = 'Password') {
  if (typeof v !== 'string' || v.length < 8) throw bad(`${field} must be at least 8 characters`);
  if (v.length > 100) throw bad(`${field} is too long`);
  if (!/[a-z]/.test(v) || !/[A-Z]/.test(v) || !/\d/.test(v)) throw bad(`${field} needs an uppercase letter, a lowercase letter and a number`);
  return v;
}
function int(v, field, { min = 0, max = 1e9, optional = false, def } = {}) {
  if (v === undefined || v === null || v === '') { if (optional) return def; throw bad(`${field} is required`); }
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be a whole number between ${min} and ${max}`);
  return n;
}
const phone = (v) => { const s = str(v, 'Phone', { max: 15 }); if (!/^[+]?\d{10,13}$/.test(s.replace(/[\s-]/g, ''))) throw bad('Enter a valid phone number'); return s; };
const pincode = (v) => { const s = str(v, 'PIN code', { max: 6 }); if (!/^\d{6}$/.test(s)) throw bad('PIN code must be 6 digits'); return s; };
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
module.exports = { str, email, password, int, phone, pincode, slugify };
