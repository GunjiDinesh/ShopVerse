const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const config = require('./config');
const { requireAuth } = require('./middleware/auth');
const { HttpError } = require('./utils/http');

function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.clientUrl.split(','), credentials: false }));
  app.use(express.json({ limit: '100kb' }));
  app.use((req, _res, next) => { req.db = db; next(); });
  const skip = () => config.isTest;
  app.use('/api', rateLimit({ windowMs: 15 * 60e3, max: 600, standardHeaders: true, legacyHeaders: false, skip, message: { error: 'Too many requests, please slow down.' } }));
  const authLimit = rateLimit({ windowMs: 15 * 60e3, max: 30, standardHeaders: true, legacyHeaders: false, skip, message: { error: 'Too many attempts. Try again in 15 minutes.' } });
  app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], authLimit);

  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d' }));

  const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
  const upload = multer({ limits: { fileSize: 2 * 1024 * 1024, files: 1 }, storage: multer.diskStorage({
    destination: config.uploadDir, filename: (_r, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + (EXT[f.mimetype] || '')) }),
    fileFilter: (_r, f, cb) => (EXT[f.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WebP images are allowed'))) });
  const MAGIC = { '.jpg': [0xff, 0xd8, 0xff], '.png': [0x89, 0x50, 0x4e, 0x47], '.webp': [0x52, 0x49, 0x46, 0x46] };
  app.post('/api/uploads', requireAuth, upload.single('image'), (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose an image to upload');
    const head = fs.readFileSync(req.file.path).subarray(0, 4);
    if (!MAGIC[path.extname(req.file.path)].every((b, i) => head[i] === b)) { fs.unlinkSync(req.file.path); throw new HttpError(400, 'File content is not a valid image'); }
    res.status(201).json({ url: '/uploads/' + req.file.filename });
  });

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/products', require('./routes/products'));
  app.use('/api/cart', require('./routes/cart').router);
  app.use('/api/wishlist', require('./routes/wishlist'));
  app.use('/api/orders', require('./routes/orders').router);
  app.use('/api/reviews', require('./routes/reviews').router);
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api', require('./routes/misc'));
  app.get('/api/health', (_q, res) => res.json({ ok: true }));
  app.use('/api', (_q, _r, next) => next(new HttpError(404, 'API endpoint not found')));

  const dist = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_q, res) => res.sendFile(path.join(dist, 'index.html'))); }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 2 MB or smaller' : err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
    if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) return res.status(400).json({ error: 'That change violates a data rule (duplicate or invalid value)' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });
  return app;
}
module.exports = { createApp };
