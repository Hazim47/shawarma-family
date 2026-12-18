// Live end-to-end check against a RUNNING API backed by PostgreSQL. No mocks: every step is a real HTTP call.
// Usage (Node 20+):
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/live-check.mjs
// Optional: API_BASE (default http://localhost:4000/api/v1)
// Products must exist (run the seed with SEED_SAMPLE_DATA=true, or add products in the admin first).
import { randomUUID } from 'node:crypto';

const API = process.env.API_BASE ?? 'http://localhost:4000/api/v1';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (the account created by the seed).');
  process.exit(2);
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `  -> ${detail}` : ''}`);
};
const skip = (name, why) => {
  results.push({ name, ok: null, detail: why });
  console.log(`SKIP  ${name}  -> ${why}`);
};

async function call(method, path, { body, token, cartToken } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cartToken) headers['X-Cart-Token'] = cartToken;
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json };
}
const ok2xx = (r) => r.status >= 200 && r.status < 300;
const code = (r) => r.body?.code ?? r.body?.message?.code ?? null;
const rnd = () => randomUUID().slice(0, 8);
const phone = () => `+9627${Math.floor(10000000 + Math.random() * 89999999)}`;

async function register(label) {
  const email = `live-${label}-${rnd()}@example.com`;
  const password = 'LivePassw0rd!' + rnd();
  const reg = await call('POST', '/auth/register', { body: { email, password, fullName: `Live ${label}` } });
  if (!ok2xx(reg)) throw new Error(`register ${label} failed: ${reg.status} ${JSON.stringify(reg.body)}`);
  const login = await call('POST', '/auth/login', { body: { email, password } });
  return { email, token: login.body.accessToken };
}

async function main() {
  // 0. Service is up and the restaurant is open for orders.
  const settings = await call('GET', '/settings');
  check('API reachable and settings readable', ok2xx(settings), `status ${settings.status}`);
  check('restaurant is open (isOpen=true)', settings.body?.isOpen === true, 'set isOpen in admin settings');
  const minimum = Number(settings.body?.minimumOrder ?? '0');

  // 1. Real products from the database.
  const list = await call('GET', '/products?pageSize=50');
  const items = list.body?.items ?? [];
  const product = items.find((p) => p.isAvailable && !p.customizationGroups?.some((g) => g.isRequired));
  if (!product) throw new Error('No available product without required options. Add a product in the admin, then rerun.');
  const sizeId = product.sizes?.find((s) => s.isAvailable)?.id;
  check('storefront products come from the database', items.length > 0, 'no products returned');

  // 2. Admin login and role boundary.
  const adminLogin = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const admin = adminLogin.body?.accessToken;
  check('admin login returns an access token', ok2xx(adminLogin) && !!admin, `status ${adminLogin.status}`);
  if (!admin) throw new Error('Admin login failed; remaining checks need an admin token.');
  const wrongPw = await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: 'definitely-wrong-password' } });
  check('wrong password is rejected with 401', wrongPw.status === 401, `status ${wrongPw.status}`);

  const adminNoToken = await call('GET', '/admin/orders');
  check('admin route without token -> 401', adminNoToken.status === 401, `status ${adminNoToken.status}`);

  const A = await register('a');
  const B = await register('b');
  const aAsAdmin = await call('GET', '/admin/orders', { token: A.token });
  check('customer token on admin route -> 403', aAsAdmin.status === 403, `status ${aAsAdmin.status}`);

  // 3. Prices: the browser cannot set them.
  const c0 = await call('POST', '/cart');
  const cartToken = c0.body?.token;
  check('cart created', !!cartToken, `status ${c0.status}`);
  const tamper = await call('POST', '/cart/items', { cartToken, body: { productId: product.id, quantity: 1, unitPrice: '0.001' } });
  check('client-supplied unitPrice is rejected (400)', tamper.status === 400, `status ${tamper.status}`);

  // 4. Cart: add, change quantity, remove.
  const add = await call('POST', '/cart/items', { cartToken, body: { productId: product.id, sizeId, optionIds: [], quantity: 2 } });
  check('add product to cart', ok2xx(add), `status ${add.status} ${JSON.stringify(add.body)}`);
  const itemId = add.body?.items?.[0]?.id;
  const upd = await call('PATCH', `/cart/items/${itemId}`, { cartToken, body: { quantity: 3 } });
  check('change quantity in cart (2 -> 3)', upd.body?.items?.[0]?.quantity === 3, `status ${upd.status}`);
  const extra = await call('POST', '/cart/items', { cartToken, body: { productId: product.id, optionIds: [], quantity: 1 } });
  const extraId = extra.body?.items?.at(-1)?.id;
  const del = await call('DELETE', `/cart/items/${extraId}`, { cartToken });
  check('remove a line from cart', ok2xx(del) && del.body?.items?.length === 1, `status ${del.status}`);

  // 5. Quote is computed on the server; the order must match it.
  const quote = await call('POST', '/orders/quote', { body: { cartToken, orderType: 'PICKUP' } });
  const quotedTotal = quote.body?.totals?.total;
  check('quote returns server totals', ok2xx(quote) && typeof quotedTotal === 'string', `status ${quote.status}`);

  // 6. Create a real order.
  const idem = `live-${randomUUID()}`;
  const orderBody = { cartToken, idempotencyKey: idem, customer: { fullName: 'Live Tester', phone: phone() }, orderType: 'PICKUP', paymentMethod: 'CASH_ON_PICKUP' };
  const created = await call('POST', '/orders', { body: orderBody });
  check('create order (cash on pickup) -> 201', created.status === 201, `status ${created.status} ${JSON.stringify(created.body)}`);
  const order = created.body;
  check('order total equals server quote', order?.totals?.total === quotedTotal, `order ${order?.totals?.total} vs quote ${quotedTotal}`);
  check('order saved with PENDING status', order?.status === 'PENDING', `status ${order?.status}`);

  // 7. Idempotency: the same key returns the same order, not a second one.
  const again = await call('POST', '/orders', { body: orderBody });
  check('same idempotency key returns the same order', again.body?.orderNumber === order?.orderNumber, `got ${again.body?.orderNumber}`);

  // 8. Tracking: correct phone sees it, wrong phone does not.
  const track = await call('GET', `/orders/track?orderNumber=${order.orderNumber}&phone=${encodeURIComponent(orderBody.customer.phone)}`);
  check('tracking with correct number and phone works', track.status === 200 && track.body?.status === 'PENDING', `status ${track.status}`);
  const trackBad = await call('GET', `/orders/track?orderNumber=${order.orderNumber}&phone=+962700000000`);
  check('tracking with wrong phone is 404', trackBad.status === 404, `status ${trackBad.status}`);

  // 9. Ownership: an authenticated customer's order is visible only to that customer.
  const cart2 = (await call('POST', '/cart')).body?.token;
  await call('POST', '/cart/items', { cartToken: cart2, body: { productId: product.id, sizeId, optionIds: [], quantity: 5 } });
  const ownedQuote = await call('POST', '/orders/quote', { body: { cartToken: cart2, orderType: 'PICKUP' } });
  const owned = await call('POST', '/orders', { token: A.token, body: { ...orderBody, cartToken: cart2, idempotencyKey: `live-${randomUUID()}` } });
  check('customer A places an order while logged in', owned.status === 201, `status ${owned.status} ${JSON.stringify(owned.body)}`);
  const ownedId = owned.body?.id;
  const aSees = await call('GET', `/orders/me/${ownedId}`, { token: A.token });
  check('customer A can open own order', aSees.status === 200, `status ${aSees.status}`);
  const bSees = await call('GET', `/orders/me/${ownedId}`, { token: B.token });
  check("customer B cannot open customer A's order (404)", bSees.status === 404, `status ${bSees.status}`);
  const bList = await call('GET', '/orders/me', { token: B.token });
  check("customer B's order list does not contain A's order", !(bList.body?.items ?? bList.body ?? []).some((o) => o.id === ownedId), 'leak');

  // 10. Admin sees the order and changes its status.
  const adminList = await call('GET', `/admin/orders?search=${order.orderNumber}`, { token: admin });
  check('admin sees the new order in the list', (adminList.body?.items ?? []).some((o) => o.orderNumber === order.orderNumber), `status ${adminList.status}`);
  const change = await call('PATCH', `/admin/orders/${order.id}/status`, { token: admin, body: { status: 'CONFIRMED' } });
  check('admin confirms the order (PENDING -> CONFIRMED)', ok2xx(change) && change.body?.status === 'CONFIRMED', `status ${change.status} ${JSON.stringify(change.body)}`);
  const trackAfter = await call('GET', `/orders/track?orderNumber=${order.orderNumber}&phone=${encodeURIComponent(orderBody.customer.phone)}`);
  check('customer tracking shows the new status', trackAfter.body?.status === 'CONFIRMED', `got ${trackAfter.body?.status}`);
  const illegal = await call('PATCH', `/admin/orders/${order.id}/status`, { token: admin, body: { status: 'DELIVERED' } });
  check('illegal transition CONFIRMED -> DELIVERED is refused (400)', illegal.status === 400, `status ${illegal.status}`);
  const customerChange = await call('PATCH', `/admin/orders/${order.id}/status`, { token: A.token, body: { status: 'READY' } });
  check('customer cannot change order status (403)', customerChange.status === 403, `status ${customerChange.status}`);

  // 11. Minimum order.
  const cheap = items.find((p) => Number(p.discountPrice ?? p.basePrice) < minimum && p.isAvailable && !p.sizes?.length && !p.customizationGroups?.some((g) => g.isRequired));
  if (!cheap) {
    skip('minimum order rejects a small cart', 'no available product priced below the minimum order');
  } else {
    const cm = (await call('POST', '/cart')).body?.token;
    await call('POST', '/cart/items', { cartToken: cm, body: { productId: cheap.id, optionIds: [], quantity: 1 } });
    const q = await call('POST', '/orders/quote', { body: { cartToken: cm, orderType: 'PICKUP' } });
    check('cart below minimum is rejected with MIN_ORDER', q.status === 400 && code(q) === 'MIN_ORDER', `status ${q.status} code ${code(q)}`);
  }

  // 12. Coupons: expired and exhausted. Quantity 5 keeps the cart above the minimum.
  const exp = await call('POST', '/admin/coupons', { token: admin, body: { code: `LIVEEXP${rnd()}`.toUpperCase(), discountType: 'FIXED', value: '0.100', endsAt: '2020-01-01T00:00:00.000Z' } });
  const once = await call('POST', '/admin/coupons', { token: admin, body: { code: `LIVEONCE${rnd()}`.toUpperCase(), discountType: 'FIXED', value: '0.100', usageLimit: '1' } });
  const cc = (await call('POST', '/cart')).body?.token;
  await call('POST', '/cart/items', { cartToken: cc, body: { productId: product.id, sizeId, optionIds: [], quantity: 5 } });
  const expQuote = await call('POST', '/orders/quote', { body: { cartToken: cc, orderType: 'PICKUP', couponCode: exp.body?.code } });
  check('expired coupon is rejected (COUPON_EXPIRED)', expQuote.status === 400 && code(expQuote) === 'COUPON_EXPIRED', `status ${expQuote.status} code ${code(expQuote)}`);
  const first = await call('POST', '/orders', { body: { cartToken: cc, idempotencyKey: `live-${randomUUID()}`, customer: { fullName: 'Coupon One', phone: phone() }, orderType: 'PICKUP', paymentMethod: 'CASH_ON_PICKUP', couponCode: once.body?.code } });
  check('single-use coupon accepted the first time', first.status === 201, `status ${first.status} ${JSON.stringify(first.body)}`);
  const cc2 = (await call('POST', '/cart')).body?.token;
  await call('POST', '/cart/items', { cartToken: cc2, body: { productId: product.id, sizeId, optionIds: [], quantity: 5 } });
  const second = await call('POST', '/orders', { body: { cartToken: cc2, idempotencyKey: `live-${randomUUID()}`, customer: { fullName: 'Coupon Two', phone: phone() }, orderType: 'PICKUP', paymentMethod: 'CASH_ON_PICKUP', couponCode: once.body?.code } });
  check('single-use coupon refused the second time (COUPON_EXHAUSTED)', second.status === 400 && code(second) === 'COUPON_EXHAUSTED', `status ${second.status} code ${code(second)}`);
  await call('DELETE', `/admin/coupons/${exp.body?.id}`, { token: admin });
  await call('DELETE', `/admin/coupons/${once.body?.id}`, { token: admin });

  // 13. Unavailable product in a cart is refused at checkout.
  const cu = (await call('POST', '/cart')).body?.token;
  await call('POST', '/cart/items', { cartToken: cu, body: { productId: product.id, sizeId, optionIds: [], quantity: 5 } });
  await call('PUT', `/admin/products/${product.id}/availability`, { token: admin, body: { isAvailable: false } });
  const unavail = await call('POST', '/orders/quote', { body: { cartToken: cu, orderType: 'PICKUP' } });
  check('unavailable product blocks checkout (409 CART_ITEM_UNAVAILABLE)', unavail.status === 409 && code(unavail) === 'CART_ITEM_UNAVAILABLE', `status ${unavail.status} code ${code(unavail)}`);
  await call('PUT', `/admin/products/${product.id}/availability`, { token: admin, body: { isAvailable: true } });

  // Summary
  const failed = results.filter((r) => r.ok === false);
  const passed = results.filter((r) => r.ok === true).length;
  console.log(`\n${passed} passed, ${failed.length} failed, ${results.filter((r) => r.ok === null).length} skipped`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error('ABORTED:', e.message);
  process.exit(1);
});
