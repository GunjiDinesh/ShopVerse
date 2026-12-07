"""Browser end-to-end test (Playwright). Run: python3 e2e/e2e.py  (needs `pip install playwright` + `playwright install chromium`).
Starts the server on :5055 against a throwaway DB, drives the real UI, and prints PASS/FAIL per step."""
import subprocess, os, time, sys, urllib.request, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(tempfile.mkdtemp(), 'e2e.db')
env = dict(os.environ, PORT='5055', DB_PATH=DB, CLIENT_URL='http://localhost:5055', NODE_ENV='development')
srv = subprocess.Popen(['node', 'server.js'], cwd=os.path.join(ROOT, 'server'), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
for _ in range(50):
    try: urllib.request.urlopen('http://localhost:5055/api/health'); break
    except Exception: time.sleep(0.2)
BASE = 'http://localhost:5055'
results, errors = [], []
def step(name, fn):
    try: fn(); results.append((name, True, '')); print('PASS', name)
    except Exception as e: results.append((name, False, str(e)[:200])); print('FAIL', name, '->', str(e)[:200].replace('\n', ' '))

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
        pg.on('dialog', lambda d: d.accept())

        def home():
            pg.goto(BASE); pg.wait_for_selector('.hero'); assert pg.locator('.pcard').count() >= 8
            assert pg.locator('.cat').count() >= 8; assert 'Trending' in pg.content() and 'Best sellers' in pg.content()
        step('home page renders hero, categories, product rows', home)

        def search():
            pg.fill('input[aria-label=Search]', 'yoga'); pg.wait_for_selector('.suggest a'); assert 'Yoga' in pg.inner_text('.suggest')
            pg.press('input[aria-label=Search]', 'Enter'); pg.wait_for_selector('.pcard'); assert 'yoga' in pg.url
        step('live search suggestions + results', search)

        def filters():
            pg.goto(BASE + '/products'); pg.wait_for_selector('.pcard')
            pg.click('text=Footwear >> nth=1') if False else pg.locator('.filters label.chk', has_text='Footwear').click()
            pg.wait_for_function("location.search.includes('category=footwear')"); pg.wait_for_selector('.pcard')
            names = pg.locator('.pcard .name').all_inner_texts(); assert len(names) >= 4
            pg.select_option('select[aria-label="Sort by"]', 'price_asc'); pg.wait_for_function("location.search.includes('price_asc')"); pg.wait_for_timeout(400)
            prices = [int(x.replace('₹', '').replace(',', '')) for x in pg.locator('.pcard .price b').all_inner_texts()]
            assert prices == sorted(prices), prices
            pg.fill('input[aria-label="Maximum price"]', '2000'); pg.click('.filters form .btn'); pg.wait_for_function("location.search.includes('maxPrice=2000')"); pg.wait_for_timeout(400)
            assert all(int(x.replace('₹', '').replace(',', '')) <= 2000 for x in pg.locator('.pcard .price b').all_inner_texts())
        step('category filter + sort + price filter', filters)

        def empty():
            pg.goto(BASE + '/products?q=zzzqqq'); pg.wait_for_selector('.empty'); assert 'No products found' in pg.inner_text('.empty')
        step('empty search state', empty)

        def guest_cart():
            pg.goto(BASE + '/products/breeze-20000mah-power-bank'); pg.wait_for_selector('h1'); assert 'Power Bank' in pg.inner_text('h1')
            pg.locator('.detail').get_by_role('button', name='Add to cart').click(); pg.wait_for_selector('.toast'); assert pg.locator('.dot').first.inner_text() == '1'
        step('guest adds product to cart (variant-free)', guest_cart)

        def variant_required():
            pg.goto(BASE + '/products/classic-crew-neck-t-shirt-pack-of-3'); pg.wait_for_selector('h1')
            pg.locator('.detail').get_by_role('button', name='Add to cart').click(); pg.wait_for_selector('.toast.error'); assert 'select' in pg.inner_text('.toasts').lower()
        step('variant selection enforced', variant_required)

        def login_merge():
            pg.goto(BASE + '/cart'); pg.get_by_role('button', name='Log in to checkout').click(); pg.wait_for_url('**/login')
            pg.get_by_role('button', name='Fill customer').click(); pg.get_by_role('button', name='Log in', exact=True).click()
            pg.wait_for_url('**/checkout'); pg.wait_for_selector('text=Order summary'); assert 'Power Bank' in pg.inner_text('body')
        step('login redirects to checkout; guest cart merged into account', login_merge)

        def bad_login():
            ctx2 = b.new_context(); p2 = ctx2.new_page(); p2.goto(BASE + '/login'); p2.fill('input[type=email]', 'customer@demo.com'); p2.fill('input[type=password]', 'nope'); p2.get_by_role('button', name='Log in', exact=True).click()
            p2.wait_for_selector('.alert.error'); assert 'Invalid email or password' in p2.inner_text('.alert.error'); ctx2.close()
        step('invalid login shows error', bad_login)

        def checkout():
            pg.wait_for_selector('.choice'); pg.fill('input[placeholder="Enter coupon code"]', 'BADCODE'); pg.get_by_role('button', name='Apply').click(); pg.wait_for_selector('.err'); assert 'Invalid coupon' in pg.inner_text('.err')
            pg.fill('input[placeholder="Enter coupon code"]', 'WELCOME10'); pg.get_by_role('button', name='Apply').click(); pg.wait_for_selector('text=You saved')
            pg.locator('label.choice', has_text='UPI').click(); pg.fill('input[aria-label="UPI ID"]', 'bad'); pg.get_by_role('button', name='Place order').click()
            pg.wait_for_selector('.alert.error'); assert 'UPI' in pg.inner_text('.alert.error')
            pg.fill('input[aria-label="UPI ID"]', 'demo@okbank'); pg.get_by_role('button', name='Place order').click()
            pg.wait_for_selector('text=Order placed!'); assert 'simulated' in pg.inner_text('.card').lower()
        step('checkout: invalid coupon, UPI validation, coupon applied, order placed', checkout)

        def track():
            pg.get_by_role('link', name='Track order').click(); pg.wait_for_selector('.progress'); assert 'Confirmed' in pg.inner_text('body') and 'WELCOME10' in pg.inner_text('body')
            with ctx.expect_page() as pp: pg.get_by_role('button', name='Invoice').click()
            inv = pp.value; inv.wait_for_load_state(); assert 'Invoice for order' in inv.content(); inv.close()
        step('order tracking page + invoice opens', track)

        def wishlist():
            pg.goto(BASE + '/products/turbo-750w-mixer-grinder'); pg.wait_for_selector('h1'); pg.locator('.detail').get_by_role('button', name='Wishlist').click(); pg.wait_for_selector('text=Wishlisted')
            pg.goto(BASE + '/account/wishlist'); pg.wait_for_selector('.card'); assert 'Mixer' in pg.inner_text('body')
            pg.get_by_role('button', name='Move to cart').click(); pg.wait_for_selector('text=Your wishlist is empty')
        step('wishlist add -> move to cart', wishlist)

        def notifs():
            pg.goto(BASE + '/account/notifications'); pg.wait_for_selector('.card'); assert 'placed' in pg.inner_text('body').lower()
        step('in-app notification for order exists', notifs)

        def cancel():
            pg.goto(BASE + '/account/orders'); pg.wait_for_selector('.card'); pg.get_by_role('link', name='View / track').first.click(); pg.wait_for_selector('.progress')
            pg.get_by_role('button', name='Cancel order').click(); pg.wait_for_selector('text=Cancelled'); assert pg.get_by_role('button', name='Cancel order').count() == 0
        step('customer cancels order', cancel)

        def guard():
            ctx3 = b.new_context(); p3 = ctx3.new_page(); p3.goto(BASE + '/admin'); p3.wait_for_url('**/login'); ctx3.close()
            pg.goto(BASE + '/admin'); pg.wait_for_url(BASE + '/'); assert 'Dashboard' not in pg.inner_text('body')
        step('admin route blocked for guests and customers', guard)

        # fresh order for admin flow (API-side) then admin UI
        def admin_flow():
            pg.goto(BASE + '/products/breeze-20000mah-power-bank'); pg.locator('.detail').get_by_role('button', name='Add to cart').click(); pg.wait_for_selector('.toast')
            pg.goto(BASE + '/checkout'); pg.wait_for_selector('.choice'); pg.get_by_role('button', name='Place order').click(); pg.wait_for_selector('text=Order placed!')
            order_no = pg.locator('b').first.inner_text() if False else pg.inner_text('.card p b')
            pg.evaluate("localStorage.clear()")
            pg.goto(BASE + '/login'); pg.get_by_role('button', name='Fill admin').click(); pg.get_by_role('button', name='Log in', exact=True).click(); pg.wait_for_url('**/admin')
            pg.wait_for_selector('text=Revenue (paid orders)'); assert pg.locator('svg.chart rect').count() >= 1
            pg.goto(BASE + '/admin/orders'); pg.wait_for_selector('table.t'); pg.locator('tr', has_text=order_no).get_by_role('button', name='Manage').click()
            pg.get_by_role('button', name='Processing').click(); pg.wait_for_selector('.toast:has-text("Processing")')
            assert pg.locator('.modal button', has_text='Delivered').count() == 0  # illegal jump not offered
        step('admin dashboard + order status update (valid transitions only)', admin_flow)

        def admin_product():
            pg.goto(BASE + '/admin/products'); pg.wait_for_selector('table.t'); pg.get_by_role('button', name='+ Add product').click()
            pg.fill('.modal input >> nth=0', 'E2E Test Gadget'); pg.fill('.modal input >> nth=1', 'Testco'); pg.fill('.modal input[type=number] >> nth=0', '1500'); pg.fill('.modal input[type=number] >> nth=2', '12')
            pg.get_by_role('button', name='Save product').click(); pg.wait_for_selector('.toast:has-text("created")')
            pg.fill('input[aria-label="Search products"]', 'E2E Test'); pg.wait_for_selector('tr:has-text("E2E Test Gadget")')
        step('admin creates product', admin_product)

        def customer_sees_new():
            pg.evaluate("localStorage.clear()"); pg.goto(BASE + '/login'); pg.get_by_role('button', name='Fill customer').click(); pg.get_by_role('button', name='Log in', exact=True).click(); pg.wait_for_url(BASE + '/')
            pg.goto(BASE + '/account/notifications'); pg.wait_for_selector('.card'); body = pg.inner_text('body'); assert 'New arrival: E2E Test Gadget' in body and 'Processing' in body
        step('customer receives new-product + order-status notifications', customer_sees_new)

        def mobile():
            m = b.new_context(viewport={'width': 375, 'height': 800}, is_mobile=True, has_touch=True); mp = m.new_page()
            for path in ['/login', '/cart', '/products', '/products/nova-x5-5g-smartphone-128gb', '/']:
                mp.goto(BASE + path); mp.wait_for_load_state('networkidle')
                w = mp.evaluate('document.documentElement.scrollWidth'); assert w <= 376, f'{path} overflows: {w}px'
            mp.screenshot(path=os.path.join(ROOT, 'e2e', 'mobile-home.png')); m.close()
        step('mobile 375px: no horizontal overflow on key pages', mobile)

        def shots():
            pg.set_viewport_size({'width': 1280, 'height': 900}); pg.goto(BASE); pg.wait_for_selector('.hero'); pg.screenshot(path=os.path.join(ROOT, 'e2e', 'desktop-home.png'))
        step('desktop screenshot', shots)
        b.close()
finally:
    srv.terminate()
bad = [e for e in errors if 'favicon' not in e.lower() and 'status of 4' not in e and 'Failed to load resource' not in e]
print('\nConsole/page errors (excluding expected 4xx API responses):', bad or 'none')
print(f'\n{sum(1 for r in results if r[1])}/{len(results)} UI steps passed')
sys.exit(0 if all(r[1] for r in results) and not bad else 1)
