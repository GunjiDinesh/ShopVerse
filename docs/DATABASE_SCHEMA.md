# Database schema (SQLite) - source of truth: `server/db.js`
Foreign keys are ON. Timestamps are UTC text. Money is integer rupees.

| Table | Purpose / key columns |
|---|---|
| users | id, name, email (unique, case-insens.), password_hash (bcrypt), role (customer\|admin), phone, avatar, is_active, reset_token_hash, reset_expires |
| addresses | user_id → users (cascade), full_name, phone, line1/2, city, state, pincode, is_default |
| categories | name (unique), slug (unique), icon, description |
| products | name, slug (unique), brand, category_id → categories, price, discount_percent (0-90), stock (≥0 CHECK), images/variants/specs (JSON text), rating, rating_count, sold_count, featured, is_active. Indexes: category, brand, price, created_at |
| cart_items | user_id, product_id, variant, qty>0; UNIQUE(user, product, variant) |
| wishlist | PK(user_id, product_id) |
| coupons | code (unique), type (percent\|fixed), value, min_purchase, max_discount, expires_at, usage_limit, used_count, is_active |
| orders | order_no (unique), user_id, address (JSON snapshot), subtotal, discount, shipping, tax, total, coupon_code, shipping_method, status, payment_method, payment_status, return_requested/reason. Indexes: user, status |
| order_items | order_id (cascade), product_id, name/image/unit_price snapshot, variant, qty |
| order_events | order_id, status, note, created_at - the tracking timeline |
| payments | order_id, method, amount, status, provider, reference, `simulated` (always 1 in this project) |
| reviews | product_id, user_id, order_id (verified purchase), rating 1-5, title, body, status (approved\|hidden); UNIQUE(user, product, order) |
| notifications | user_id, type, title, message, link, is_read |
| product_views | PK(user_id, product_id), viewed_at - recently viewed |
| inventory_log | product_id, change (±), reason, ref - audit trail of every stock change |
| banners | title, subtitle, cta_text, link, color, position, is_active |
| subscribers | email (unique) |

Design notes: order lines and addresses are **snapshots** so history survives product/address edits; products with orders are deactivated rather than deleted; checkout runs in one transaction with a guarded `UPDATE … WHERE stock >= qty` to prevent overselling.
