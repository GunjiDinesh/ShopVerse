# API Reference
Base URL `/api`. JSON in/out. Authenticated routes need `Authorization: Bearer <token>`.
Errors: `{ "error": "message" }` with 400 (validation/business rule), 401 (not logged in), 403 (forbidden), 404, 409 (duplicate), 429 (rate limit), 500.
Money values are whole rupees (integers). `sale_price = round(price × (100 − discount%) / 100)`. Prices include 18% GST.

## Auth `/auth`
| Method & path | Auth | Body → Result |
|---|---|---|
| POST `/register` | - | `{name,email,password}` → `{token,user}` (201); 409 if email exists. Password: 8+ chars, upper+lower+digit |
| POST `/login` | - | `{email,password}` → `{token,user}`; 401 generic message; 403 if deactivated |
| GET `/me` | ✔ | → `{user}` |
| PUT `/profile` | ✔ | `{name,phone?,avatar?}` (avatar must be an `/uploads/…` URL) |
| PUT `/password` | ✔ | `{currentPassword,newPassword}` |
| POST `/forgot-password` | - | `{email}` → generic message (+`devResetLink` when not production) |
| POST `/reset-password` | - | `{token,password}` |
| GET/POST `/addresses`, PUT/DELETE `/addresses/:id` | ✔ | `{full_name,phone,line1,line2?,city,state,pincode(6 digits),is_default?}` |

## Catalogue
| Path | Notes |
|---|---|
| GET `/products` | Query: `q, category(slug), brand(comma list), minPrice, maxPrice, rating, discount, inStock, featured, sort(newest\|price_asc\|price_desc\|popularity\|rating\|discount), page, limit(≤48)` → `{products,page,pages,total}` |
| GET `/products/facets` | brands with counts, price range |
| GET `/products/suggest?q=` | live search suggestions |
| GET `/products/recent` ✔ | recently viewed (current user) |
| GET `/products/:idOrSlug` | `{product, canReview, ratingDistribution}`; records a view if logged in |
| GET `/products/:id/related`, `/products/:id/reviews` | |
| GET `/categories`, `/home`, `/coupons/active` | public |
| GET `/img/:seed.svg` | generated placeholder product image |
| POST `/subscribe` | `{email}` newsletter |

## Cart `/cart` ✔
GET `/?shipping=standard|express&coupon=CODE` → `{items,totals,couponError,count}` · POST `/` `{productId,qty,variant?}` · POST `/merge` `{items:[…]}` (guest→account, returns `skipped`) · PUT `/:itemId` `{qty}` · DELETE `/:itemId` · DELETE `/`.
Stock is enforced on add and update (400 if exceeded / out of stock).

## Wishlist `/wishlist` ✔
GET `/` · POST `/:productId` · DELETE `/:productId`

## Orders `/orders` ✔
- POST `/` `{addressId, shippingMethod, couponCode?, paymentMethod: cod|upi|card, upiId?, sandboxOutcome?: success|fail}` → `{order, paymentFailed}`. Atomic: re-validates stock, decrements it, applies coupon, creates order/items/payment/events, clears cart, notifies.
- GET `/`, GET `/:id`, POST `/:id/cancel` (Pending/Confirmed/Processing; restocks), POST `/:id/return` `{reason}` (Delivered only), GET `/:id/invoice` (HTML).
- Shipping: standard ₹49 (free when payable subtotal ≥ ₹499), express ₹99.
- Status flow: Pending→Confirmed|Cancelled · Confirmed→Processing|Cancelled · Processing→Shipped|Cancelled · Shipped→Out for Delivery · Out for Delivery→Delivered · Delivered→Returned.

## Reviews, notifications, coupons
POST `/reviews` `{productId,rating 1-5,title?,body}` (needs a delivered, not-yet-reviewed order containing the product) · GET `/reviews/mine`
GET `/notifications` · PUT `/notifications/read-all` · PUT `/notifications/:id/read` · POST `/coupons/validate` `{code,subtotal}`
POST `/uploads` (multipart field `image`, JPG/PNG/WebP ≤ 2 MB) → `{url}`

## Admin `/admin` (role = admin, else 403)
GET `/stats` · GET/POST `/products`, PUT/DELETE `/products/:id` (delete deactivates if the product has orders), PUT `/products/:id/stock` `{change,reason}`, GET `/inventory-log` · POST/PUT/DELETE `/categories` · GET `/users`, PUT `/users/:id/active` · GET `/orders?status=`, GET `/orders/:id`, PUT `/orders/:id/status` `{status,note?}` · CRUD `/coupons` · GET `/reviews`, PUT `/reviews/:id/status` `{status: approved|hidden}`, DELETE `/reviews/:id` · CRUD `/banners` · POST `/notifications` `{title,message,link?}` (broadcast to all customers).
