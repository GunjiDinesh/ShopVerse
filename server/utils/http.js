class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
const bad = (m, d) => new HttpError(400, m, d);
const notFound = (m = 'Not found') => new HttpError(404, m);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Strip angle brackets from free text to reduce stored-XSS risk (React also escapes on output)
const clean = (s) => String(s ?? '').replace(/[<>]/g, '').trim();
module.exports = { HttpError, bad, notFound, esc, clean };
