require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const path = require('path');
const isTest = process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';
if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set (32+ chars) in production');
}
module.exports = {
  isTest, isProd,
  port: Number(process.env.PORT) || 5000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me-please-0123456789',
  jwtExpires: process.env.JWT_EXPIRES || '7d',
  dbPath: isTest ? ':memory:' : (process.env.DB_PATH || path.join(__dirname, '..', 'data', 'shop.db')),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  uploadDir: path.join(__dirname, '..', 'uploads'),
  smtp: { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, user: process.env.SMTP_USER, pass: process.env.SMTP_PASS, from: process.env.MAIL_FROM || 'ShopVerse <no-reply@shopverse.local>' },
};
