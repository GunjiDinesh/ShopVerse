# 🛍️ ShopVerse - Full-Stack E-Commerce Platform (demo)

A complete shopping application: React storefront, Express REST API, SQL database, JWT auth, customer account area and an admin dashboard.
Currency is INR (₹), market is India, language is English.

> **All products, brands, prices, discounts, ratings, reviews and orders are fictional demonstration data.** Brand names are made up.
> **Payments are simulated.** Nothing real is charged and no card numbers are ever collected or stored.

## 1. Features
| Area | What works (all backed by the database) |
|---|---|
| Auth | Register, login, logout, JWT, bcrypt hashing, forgot/reset password, profile, avatar upload, change password, addresses, roles (customer / admin) |
| Storefront | Hero banners (admin-managed), categories, trending, featured, best sellers, offers, recommended, recently added, verified reviews, newsletter |
| Discovery | Live search with suggestions, filters (category, brand, price, rating, discount, availability), 6 sort orders, pagination - all executed in SQL |
| Products | Gallery, variants (size/colour/…), specs, discount pricing, stock, ratings, related products, recently viewed |
| Cart | Add / remove / ± quantity, stock limits, totals with discount, shipping and GST; saved to the account; guest cart is merged at login |
| Wishlist | Add, remove, move to cart, persisted |
| Checkout | Address select/add, shipping (standard/express), coupons, payment (COD, simulated UPI, sandbox card), confirmation |
| Orders | Statuses Pending → Confirmed → Processing → Shipped → Out for Delivery → Delivered (+ Cancelled / Returned) with enforced transitions, tracking timeline, cancel, return request, printable invoice |
| Reviews | Verified-purchase only (delivered order), one review per purchase, average rating recomputed, admin moderation |
| Coupons | Percent / fixed, minimum purchase, max discount, expiry, usage limits |
| Notifications | In-app centre: welcome, order, payment, shipping, delivery, new product, promotions. Optional email via SMTP |
| Admin | Revenue/orders/customers/products stats, 14-day revenue chart, category performance, popular & low-stock products, CRUD for products (with image upload), categories, coupons, banners; inventory adjustments + log; order status updates; customers (activate/deactivate); review moderation; broadcast notifications |

## 2. Technology
- **Frontend:** React 18, React Router 7, Vite 5, Lucide icons, hand-written responsive CSS (no CSS framework), code-splitting for checkout / account / admin.
- **Backend:** Node.js, Express 4, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, `express-rate-limit`, Multer (uploads), Nodemailer.
- **Database:** **SQLite** via `better-sqlite3`.

### Why SQLite instead of MongoDB/PostgreSQL?
Your brief preferred MongoDB (or PostgreSQL if justified). SQLite was chosen because this project is meant to run from VS Code with **zero database setup**, and it still gives real relational integrity: foreign keys, unique constraints, CHECK constraints, indexes and ACID transactions (used for checkout and stock changes). Because all SQL lives in the route files, moving to PostgreSQL is a contained change (swap the driver, adjust `AUTOINCREMENT`/date functions). **I could not test MongoDB or PostgreSQL in the build environment**, so neither is included.

## 3. Requirements
- Node.js **20+** (developed and tested on Node 22) and npm.
- `better-sqlite3` ships prebuilt binaries for common platforms; if none match, npm compiles it (needs Python + a C++ toolchain: Windows "Build Tools", macOS Xcode CLT, Linux `build-essential`).

## 4. Quick start
```bash
cd ecommerce-platform
npm run install:all          # installs root, server and client dependencies
cp .env.example server/.env  # (Windows: copy .env.example server\.env)  - optional in dev
npm run seed                 # (re)creates server/data/shop.db with demo data  (WARNING: wipes that DB)
npm run dev                  # API on :5000 + web app on http://localhost:5173
```
The API also seeds automatically on first start when the database is empty, so `npm run seed` is only needed to **reset** demo data.

## 5. Demo accounts (local development only)
| Role | Email | Password |
|---|---|---|
| Customer | customer@demo.com | Customer@123 |
| Admin | admin@demo.com | Admin@123 |

Other seeded customers: ananya@, rohit@, priya@, karthik@ `demo.com` (same password `Customer@123`).
Passwords are bcrypt-hashed by the same code path as registration. **Reset accounts** with `npm run seed`.
**Change/remove these before putting the app anywhere public.**

Demo coupons: `WELCOME10` (10% up to ₹500, min ₹499), `FLAT200` (₹200 off ₹1,999+), `MEGA20` (20% up to ₹1,500, min ₹2,999). `OLDDEAL` (expired) and `USEDUP` (limit reached) exist to test error handling.

## 6. Scripts
| Command | Purpose |
|---|---|
| `npm run install:all` | Install all dependencies |
| `npm run dev` | API (watch mode) + Vite dev server together |
| `npm run build` | Production build of the client → `client/dist` |
| `npm start` | Start the API; if `client/dist` exists it is served too (single-port production mode, http://localhost:5000) |
| `npm run seed` | Reset DB and load demo data |
| `npm test` | 37 backend/integration tests (in-memory DB) |
| `npm run test:e2e` | Browser end-to-end test with Playwright (see §9) |

## 7. Project structure
```
client/            React app (Vite)
  src/components   Layout, ProductCard, AddressForm, ui kit, route guards
  src/context      Auth, Shop (cart + wishlist), Toast
  src/pages        Home, Products, ProductDetail, Cart, Checkout, Auth, account/*, admin/*
server/
  config/ db.js    Environment + SQLite schema
  middleware/      JWT auth, role guards
  routes/          auth, products, cart, wishlist, orders, reviews, misc, admin
  services/        pricing (totals/coupons), notifications/email, product mapper
  seeders/         Demo data + seed script
  tests/           api.test.js
docs/              API_DOCUMENTATION.md, DATABASE_SCHEMA.md
e2e/               Playwright browser test
Dockerfile, docker-compose.yml, .env.example
```

## 8. Environment variables (`server/.env`)
See `.env.example`. Key ones: `JWT_SECRET` (**mandatory in production**, 32+ chars), `CLIENT_URL` (CORS origin), `DB_PATH`, optional `SMTP_*`. Secrets are never committed (`.gitignore` excludes `.env`).

## 9. Testing - what was actually run
- `npm test` → **37 passing** tests covering auth, validation, SQL-injection attempt, search/filter/sort/pagination, cart & stock limits, coupons (valid/invalid/expired/used-up/below minimum), the complete 19-step customer→admin→notification journey, verified reviews, returns, cancellation + stock restore, payment-failure path, rollback when stock changes during checkout, admin CRUD, moderation, uploads, access control.
- `npm run test:e2e` → **19 browser steps passing** in headless Chromium against the production build (home, live search, filters/sort, guest cart → login merge, coupons, UPI validation, checkout, tracking, invoice, wishlist, cancel, admin guards, admin order update, product creation, notifications, 375px mobile no-overflow). Requires `pip install playwright && playwright install chromium`.
- **Not tested:** Docker build/run, Windows/macOS installs, real SMTP delivery, Safari/Firefox/real phones (only Chromium with a mobile viewport), load/performance, third-party penetration testing.

## 10. What needs external services
| Feature | Status |
|---|---|
| Email notifications | Needs SMTP credentials (`SMTP_*`). Without them nothing is emailed; **in-app notifications always work**. Password-reset links are shown on screen in dev mode only (hidden when `NODE_ENV=production`; then email is required). |
| Payments | **All simulated** (COD, UPI-format check, sandbox card with selectable success/fail). No gateway is integrated. To go live, integrate a provider such as Razorpay/Stripe in `server/routes/orders.js` using their official SDK/webhooks and sandbox keys - do not handle raw card data yourself. |
| Image hosting | Uploads are stored on local disk (`server/uploads`, 2 MB, JPG/PNG/WebP, magic-byte checked). Cloudinary/S3 is **not** integrated; use object storage in production (local disks are ephemeral on most hosts). |
| Real product data | Seed data is fictional; replace `server/seeders/data.js` or import from a licensed supplier/API. Product images are generated placeholders served by `/api/img/…` (no third-party or copyrighted images). |
| Invoice | Printable HTML, labelled as a demo (not a legal GST invoice). |

## 11. Security measures implemented
bcrypt password hashing · JWT bearer auth (no cookies, so CSRF does not apply) · role-based authorization on every admin route · server-side validation · parameterised SQL everywhere (no injection; NoSQL-injection is N/A) · Helmet headers · CORS allow-list · rate limiting (global + stricter on auth) · login errors don't reveal whether an email exists · reset tokens are random, hashed at rest, expire in 1h · upload type/size/magic-byte checks · text input stripped of `<>` and React escapes output · invoice HTML escaped · generic 500 errors (no stack traces) · stock decrement is a guarded atomic UPDATE inside a transaction.
**Known limitations / not claimed:** this is not "production-certified". Before real use: set a strong `JWT_SECRET`, serve over HTTPS, put JWT in an httpOnly cookie or add refresh/revocation if you need it, add email verification, account lockout, audit logging, backups, dependency scanning, and commission a security review. Tokens live in `localStorage` (XSS-sensitive).

## 12. Deployment
**Single server:** `npm run install:all && npm run build`, set `NODE_ENV=production`, `JWT_SECRET`, `CLIENT_URL`, `DB_PATH` (on a persistent disk), then `npm start` → everything on port 5000 behind a reverse proxy (Nginx/Caddy) with HTTPS.
**Docker:** `JWT_SECRET=<random> docker compose up --build` (untested here). Data persists in the `shop-data` volume.

## 13. Troubleshooting
| Problem | Fix |
|---|---|
| `better-sqlite3` fails to install | Use Node 20/22 LTS; otherwise install build tools (see §3) and re-run `npm run install:all`. |
| Port in use | Change `PORT` in `server/.env` (and the proxy target in `client/vite.config.js`). |
| Blank page / "Cannot reach the server" | Make sure the API is running (`http://localhost:5000/api/health` → `{"ok":true}`). |
| CORS error | `CLIENT_URL` must equal the browser origin. |
| Want fresh data | `npm run seed`. |
| "Too many attempts" | Auth rate limit (30 / 15 min per IP); wait or restart the server. |
| Session expired | JWT lifetime is `JWT_EXPIRES` (default 7d). |
