// The important flows, against a real but private Postgres. Run it with: npm run test:flows (see docs/DEPLOYMENT.md).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '')) {
  console.log('Skipped: these tests write a lot of data, so they only run on a database on this computer.');
  process.exit(0);
}
process.env.ADMIN_PASSWORD ||= 'shared-password-1';
process.env.JWT_SECRET ||= crypto.randomBytes(24).toString('hex');
process.env.RAZORPAY_WEBHOOK_SECRET ||= 'test-hook';

const { default: app } = await import('../src/server/app.js');
const { query, closeDB } = await import('../src/server/config/db.js');
const { forgetStaff } = await import('../src/server/erp/staff.ts');
const { repeatExpenses } = await import('../src/server/erp/jobs.ts');
const { localDateKey } = await import('../src/server/utils/time.js');

let server, base;
const today = localDateKey();
const later = (days) => new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10);
const as = {}; // tokens
const call = async (path, { body, who = 'admin', branch, key, raw } = {}) => {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { 'content-type': 'application/json', token: as[who] ?? '', ...(branch && { branch }), ...(key && { 'idempotency-key': key }) },
  });
  if (raw) return res;
  return { http: res.status, ...(await res.json().catch(() => ({}))) };
};
const erp = async (path, options) => {
  const answer = await call(`/api/erp${path}`, options);
  assert.ok(answer.success, `${path}: ${answer.message}`);
  return answer;
};
const refused = async (path, options, pattern = /./) => {
  const answer = await call(`/api/erp${path}`, options);
  assert.ok(!answer.success, `${path} should be refused`);
  assert.match(answer.message, pattern);
  return answer;
};
const sql = async (text, params) => (await query(text, params)).rows;
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.011, `${a} is not ${b}`);
const id = {};
const order = (body, who = 'admin') => erp('/orders/create', { who, body: { orderType: 'takeaway', requestId: crypto.randomUUID(), ...body } });
const details = (billId, who) => erp(`/orders/details?billId=${billId}`, { who });
const dish = async (name, price, more = {}) => (await sql(
  'insert into coterie.foods (name, description, price, image, category, stock, options) values ($1, $1, $2, $3, $4, $5, $6) returning id',
  [name, price, '/logo.png', more.category ?? 'Pizza', more.stock ?? null, JSON.stringify(more.options ?? [])]))[0].id;
const setting = (key, value) => erp('/settings', { body: { key, value } });

before(async () => {
  await new Promise((done) => { server = app.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}`;
  as.admin = (await call('/api/admin/login', { body: { password: process.env.ADMIN_PASSWORD } })).token;
  assert.ok(as.admin);
  id.pizza = await dish('Margherita', 200);
  id.tea = await dish('Masala Tea', 50, { category: 'Beverages', stock: 5 });
  id.pasta = await dish('Pasta', 300, { category: 'Pasta', options: [{ name: 'Size', required: true, max: 1, choices: [{ name: 'Half', price: 0 }, { name: 'Full', price: 120 }] }] });
  for (const n of ['1', '2', '3', '4']) {
    id[`t${n}`] = (await sql('insert into coterie.dining_tables (table_number, table_name, capacity, qr_token) values ($1, $2, 4, $3) returning id', [n, `Table ${n}`, `qr-token-of-table-${n}`]))[0].id;
  }
});
after(async () => { server?.close(); server?.closeAllConnections(); await closeDB(); });

test('each role gets its own login and only its own rights', async () => {
  for (const [name, department, roleId] of [['asha', 'Service', 'waiter'], ['bina', 'Cashier', 'cashier'], ['chef', 'Kitchen', 'head_chef'], ['dev', 'Management', 'manager'],
    ['stock', 'Kitchen', 'inventory_manager'], ['money', 'Administration', 'accountant'], ['rider', 'Delivery', 'delivery']]) {
    id[name] = (await erp('/employees', { body: { name, department, salary: 15000 } })).id;
    await erp('/employees/login', { body: { id: id[name], username: name, password: 'long-password', roleId } });
    as[name] = (await call('/api/admin/login', { body: { username: name, password: 'long-password' } })).token;
    assert.ok(as[name], name);
  }
  assert.ok(!(await call('/api/admin/login', { body: { username: 'asha', password: 'wrong' } })).success);
  assert.equal((await refused('/dashboard?from=2026-01-01&to=2026-01-02', { who: 'asha' })).http, 403);
  assert.equal((await refused('/ingredients', { who: 'asha' })).http, 403);
  assert.equal((await refused('/settings', { who: 'dev' })).http, 403);
  assert.equal((await refused('/expenses', { who: 'chef' })).http, 403);
  assert.equal((await refused('/orders', { who: 'nobody' })).http, 401);
  // A manager cannot make somebody an owner, and salaries are not shown to those who may not change them
  await refused('/employees/login', { who: 'dev', body: { id: id.asha, username: 'asha', roleId: 'owner' } }, /owner/i);
  const people = (await erp('/employees', { who: 'dev' })).rows;
  assert.ok(people.length >= 7 && people.every((p) => !('password' in p)));
});

test('the database itself refuses what a role may not do', async () => {
  const { withTransaction, staffContext } = await import('../src/server/config/db.js');
  const asWaiter = (text) => staffContext.run({ branch: 'main', staff: id.asha, perms: ',orders.view,orders.create,' }, () => withTransaction(() => query(text)));
  assert.equal((await asWaiter('select * from coterie.expenses')).rowCount, 0);
  assert.equal((await asWaiter(`update coterie.settings set value = '{}'`)).rowCount, 0);
  await assert.rejects(asWaiter(`insert into coterie.expenses (category, spent_on, amount, method) values ('Rent', now(), 5, 'cash')`));
  await assert.rejects(query(`update coterie.audit_logs set action = 'x'`));
  await assert.rejects(query('delete from coterie.stock_movements'));
});

test('stock: opening, batches, transfer, count, never below zero', async () => {
  const add = async (name, unit, more) => (await erp('/ingredients', { who: 'stock', body: { name, sku: name, category: 'Dairy', unit, purchaseUnit: 'kg', unitsPerPurchase: 1000, reorderLevel: 500, ...more } })).row.id;
  id.cheese = await add('Cheese', 'g', { maxStock: 5000 });
  id.dough = await add('Dough', 'g', {});
  const move = (body) => ({ who: 'stock', body: { reason: 'test', ...body } });
  await erp('/stock/move', move({ itemId: id.cheese, type: 'opening', quantity: 1000, unitCost: 0.4, expiry: later(30), batchNo: 'LATE' }));
  await erp('/stock/move', move({ itemId: id.cheese, type: 'stock_in', quantity: 1000, unitCost: 0.6, expiry: later(3), batchNo: 'SOON' }));
  await erp('/stock/move', move({ itemId: id.dough, type: 'opening', quantity: 3000, unitCost: 0.1 }));
  let [cheese] = await sql('select * from coterie.inventory_items where id = $1', [id.cheese]);
  assert.equal(cheese.current_stock, 2000);
  near(cheese.unit_cost, 0.5);
  await erp('/stock/move', move({ itemId: id.cheese, type: 'wastage', quantity: 100 }));
  const { batches } = await erp(`/stock/batches?itemId=${id.cheese}`, { who: 'stock' });
  assert.equal(batches.find((b) => b.batchNo === 'SOON').quantity, 900, 'the batch that expires first goes first');
  await refused('/stock/move', move({ itemId: id.cheese, type: 'stock_out', quantity: 5000 }), /Not enough/);
  await refused('/stock/move', { who: 'chef', body: { itemId: id.cheese, type: 'stock_out', quantity: 1, reason: 'x' } });
  const place = (await erp('/locations', { who: 'stock', body: { name: 'Freezer' } })).row.id;
  await erp('/stock/transfer', move({ batchId: batches[0].id, locationId: place, quantity: 200 }));
  [cheese] = await sql('select * from coterie.inventory_items where id = $1', [id.cheese]);
  assert.equal(cheese.current_stock, 1900);
  const count = await erp('/stock/count', { who: 'stock', body: { counts: [{ itemId: id.cheese, counted: 1890 }, { itemId: id.dough, counted: 3000 }] } });
  assert.deepEqual(count.differences.map((d) => d.difference), [-10]);
  const [sum] = await sql('select (select sum(quantity) from coterie.stock_movements where item_id = $1) as ledger, (select sum(quantity) from coterie.stock_batches where item_id = $1) as batches', [id.cheese]);
  assert.equal(sum.ledger, 1890);
  assert.equal(sum.batches, 1890);
  assert.ok((await erp('/stock/alerts', { who: 'stock' })).expiring.length);
});

test('recipes give the food cost, and saving makes a new version', async () => {
  const save = (cheese) => erp('/recipes', { who: 'chef', body: { foodId: id.pizza, portions: 2, ingredients: [{ itemId: id.cheese, quantity: cheese }, { itemId: id.dough, quantity: 400 }] } });
  assert.equal((await save(100)).version, 1);
  assert.equal((await save(200)).version, 2);
  const row = (await erp('/recipes?q=Margherita', { who: 'chef' })).rows[0];
  near(row.cost, 70); // half of 200 g at 0.5 and 400 g at 0.1
  near(row.costPercent, 35);
  assert.equal((await erp(`/recipes/details?foodId=${id.pizza}`, { who: 'chef' })).versions.length, 2);
});

test('QR order, kitchen, stock, bill, payments, receipt, rating', async () => {
  const token = 'qr-token-of-table-1';
  const guestOrder = { token, requestId: crypto.randomUUID(), phone: '9000000001', items: [{ id: id.pizza, quantity: 2, price: 1 }, { id: id.tea, quantity: 1 }] };
  const [first, second] = await Promise.all([1, 2].map(() => call('/api/dine/order', { who: 'none', body: guestOrder })));
  assert.ok(first.success && second.success, first.message);
  assert.equal(first.order._id, second.order._id, 'sending twice makes one order');
  const [bill] = await sql('select * from coterie.dine_bills where table_id = $1', [id.t1]);
  id.bill1 = bill.id;
  assert.equal(bill.total, 450, 'prices come from the menu');
  assert.equal(bill.channel, 'qr');
  // The waiter adds to the same bill
  await order({ orderType: 'dine_in', channel: 'waiter', tableId: id.t1, items: [{ id: id.pasta, quantity: 1, options: [{ group: 'Size', choice: 'Full' }], note: 'no garlic' }] }, 'asha');
  await refused('/orders/create', { body: { orderType: 'dine_in', tableId: id.t1, requestId: crypto.randomUUID(), items: [{ id: id.pasta, quantity: 1 }] } }, /Size/);
  let d = await details(bill.id);
  assert.equal(d.bill.total, 870);
  assert.equal(d.tickets.length, 2);

  const { tickets } = await erp('/kitchen', { who: 'chef' });
  const pizza = tickets.flatMap((t) => t.items).find((i) => i.name === 'Margherita');
  const status = (itemIds, value, who = 'chef') => ({ who, body: { itemIds, status: value } });
  await refused('/orders/items/status', status([pizza.id], 'Cooking', 'asha'), /kitchen/);
  await Promise.all([1, 2, 3].map(() => call('/api/erp/orders/items/status', status([pizza.id], 'Cooking'))));
  const stock = async () => (await sql('select current_stock from coterie.inventory_items where id = $1', [id.cheese]))[0].current_stock;
  assert.equal(await stock(), 1690, 'three taps use the ingredients once');
  assert.equal((await details(bill.id)).bill.stage, 'Preparing');
  await erp('/orders/items/status', status([pizza.id], 'Ready'));
  assert.equal((await details(bill.id)).bill.stage, 'Partially Ready');
  await erp('/orders/items/status', status(d.items.map((i) => i.id), 'Served', 'admin'));
  assert.equal(await stock(), 1690);
  assert.equal((await details(bill.id)).bill.stage, 'Served');

  await erp('/register/open', { who: 'bina', body: { registerId: (await erp('/register', { who: 'bina' })).free[0].id, openingCash: 1000 } });
  await refused('/orders/pay', { who: 'asha', body: { billId: bill.id, payments: [{ method: 'cash', amount: 870 }] } });
  await refused('/orders/pay', { who: 'bina', body: { billId: bill.id, payments: [{ method: 'cash', amount: 871 }] } }, /Only/);
  await erp('/orders/pay', { who: 'bina', body: { billId: bill.id, payments: [{ method: 'cash', amount: 400, tip: 20 }, { method: 'upi', amount: 270 }] } });
  assert.equal((await details(bill.id)).bill.due, 200);
  const pay = { who: 'bina', key: 'pay-once-1', body: { billId: bill.id, payments: [{ method: 'card', amount: 200 }] } };
  const twice = await Promise.all([erp('/orders/pay', pay), erp('/orders/pay', pay)]);
  assert.deepEqual(twice.map((t) => t.stage), ['Completed', 'Completed']);
  d = await details(bill.id);
  assert.equal(d.payments.length, 3);
  assert.equal(d.bill.status, 'paid');
  const [table] = await sql('select status from coterie.dining_tables where id = $1', [id.t1]);
  assert.equal(table.status, 'cleaning');
  await erp('/floor/status', { who: 'asha', body: { tableId: id.t1, status: 'available' } });

  await erp('/orders/invoice', { who: 'bina', body: { billId: bill.id } });
  const pdf = await call(`/api/erp/orders/invoice.pdf?billId=${bill.id}`, { raw: true });
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  const { receipt } = await call(`/api/dine/receipt/${bill.receipt_token}`, { who: 'none' });
  assert.equal(receipt.total, 870);
  assert.ok(receipt.invoiceNumber);
  assert.ok(!('phone' in receipt));
  assert.ok((await call('/api/dine/rate', { who: 'none', body: { receiptToken: bill.receipt_token, rating: 2, foodRating: 2, serviceRating: 4, comment: 'cold' } })).success);
  const complaint = (await erp('/feedback?status=new', { who: 'dev' })).rows[0];
  assert.equal(complaint.rating, 2);
  await refused('/feedback/handle', { who: 'dev', body: { id: complaint.id, status: 'resolved' } }, /solved/);
  await erp('/feedback/handle', { who: 'dev', body: { id: complaint.id, status: 'resolved', resolution: 'Called the guest' } });
  const [guest] = await sql(`select c.id, sum(l.points) as points from coterie.customers c join coterie.loyalty_transactions l on l.customer_id = c.id where c.phone like '%9000000001' group by c.id`);
  assert.equal(guest.points, 87);
  id.guest = guest.id;
});

test('cancelling: stock comes back before cooking, not after; paid bills need a refund', async () => {
  const { bill } = await order({ items: [{ id: id.pizza, quantity: 1 }, { id: id.tea, quantity: 2 }] });
  const { items } = await details(bill.id);
  const cheese = async () => (await sql('select current_stock from coterie.inventory_items where id = $1', [id.cheese]))[0].current_stock;
  const tea = async () => (await sql('select stock from coterie.foods where id = $1', [id.tea]))[0].stock;
  const start = await cheese();
  assert.equal(await tea(), 2);
  const [pizza, drink] = ['Margherita', 'Masala Tea'].map((n) => items.find((i) => i.name === n));
  await refused('/orders/items/cancel', { who: 'asha', body: { billId: bill.id, itemIds: [drink.id], reason: 'x' } });
  await erp('/orders/items/cancel', { who: 'dev', body: { billId: bill.id, itemIds: [drink.id], reason: 'guest changed mind' } });
  assert.equal(await tea(), 4);
  await erp('/orders/items/status', { who: 'chef', body: { itemIds: [pizza.id], status: 'Cooking' } });
  await erp('/orders/cancel', { who: 'dev', body: { billId: bill.id, reason: 'guest left' } });
  assert.equal(await cheese(), start - 100, 'cooked food is lost');
  assert.equal((await details(bill.id)).bill.stage, 'Cancelled');
  await erp('/stock/return-cancelled', { who: 'stock', body: { orderItemId: pizza.id } });
  await refused('/stock/return-cancelled', { who: 'stock', body: { orderItemId: pizza.id } });
  assert.equal(await cheese(), start);
  await refused('/orders/cancel', { who: 'dev', body: { billId: id.bill1, reason: 'x' } }, /refund/i);
});

test('GST only with a GSTIN; discounts, rounding and approval', async () => {
  assert.equal((await details(id.bill1)).bill.tax, 0);
  await refused('/settings', { body: { key: 'tax', value: { gstin: '123', defaultRate: 5 } } }, /GSTIN/i);
  await setting('tax', { legalName: 'Test Foods', gstin: '09ABCDE1234F1Z5', fssai: '', defaultRate: 5, pricesIncludeTax: false });
  const { bill } = await order({ phone: '9000000002', customerName: 'Tara', items: [{ id: id.pizza, quantity: 5 }] });
  near(bill.total, 1050);
  await erp('/orders/discount', { who: 'bina', body: { billId: bill.id, percent: 10, reason: 'regular' } });
  near((await details(bill.id)).bill.total, 945);
  await refused('/orders/discount', { who: 'bina', body: { billId: bill.id, percent: 30, reason: 'friend' } }, /manager/);
  await refused('/orders/discount', { who: 'bina', body: { billId: bill.id, percent: 30, reason: 'friend', approver: { username: 'asha', password: 'long-password' } } }, /not right/);
  await erp('/orders/discount', { who: 'bina', body: { billId: bill.id, percent: 30, reason: 'friend', approver: { username: 'dev', password: 'long-password' } } });
  const d = await details(bill.id);
  near(d.bill.total, 735);
  near(d.bill.tax, 35);
  assert.equal(d.bill.discountBy, 'dev');
  await erp('/orders/invoice', { who: 'bina', body: { billId: bill.id } });
  await refused('/orders/discount', { who: 'dev', body: { billId: bill.id, percent: 0 } }, /printed/);
  const numbers = (await sql('select invoice_number from coterie.dine_bills where invoice_number is not null')).map((r) => r.invoice_number);
  assert.equal(new Set(numbers).size, numbers.length);
  await erp('/orders/pay', { who: 'bina', body: { billId: bill.id, payments: [{ method: 'cash', amount: 735 }] } });
  id.taxBill = bill.id;
});

test('refunds never exceed the payment, even when asked twice at once', async () => {
  const cash = (await details(id.taxBill)).payments[0];
  const refund = (amount) => ({ who: 'dev', body: { paymentId: cash.id, amount, reason: 'cold food' } });
  await refused('/orders/refund', { ...refund(10), who: 'bina' });
  await refused('/orders/refund', refund(736));
  const both = await Promise.all([1, 2].map(() => call('/api/erp/orders/refund', refund(500))));
  assert.equal(both.filter((r) => r.success).length, 1);
  await erp('/orders/refund', refund(235));
  const d = await details(id.taxBill);
  assert.equal(d.bill.stage, 'Refunded');
  assert.equal(d.bill.refunded, 735);
});

test('online payments count only after the signed webhook', async () => {
  const { bill } = await order({ items: [{ id: id.pizza, quantity: 1 }] });
  const [p] = await sql(`insert into coterie.dine_payments (branch_id, bill_id, amount, method, status, razorpay_order_id) values ('main', $1, $2, 'online', 'pending', 'order_test_1') returning id`, [bill.id, bill.total]);
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_test_1', order_id: 'order_test_1' } } } });
  const hook = (secret) => fetch(`${base}/api/dine/webhook/razorpay`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(body).digest('hex') } });
  assert.equal((await hook('wrong')).status, 401);
  assert.equal((await details(bill.id)).bill.status, 'open');
  assert.equal((await hook(process.env.RAZORPAY_WEBHOOK_SECRET)).status, 200);
  assert.equal((await hook(process.env.RAZORPAY_WEBHOOK_SECRET)).status, 200);
  const d = await details(bill.id);
  assert.equal(d.bill.status, 'paid');
  assert.equal(d.payments.length, 1);
  assert.equal(d.payments[0].id, p.id);
});

test('split, move, join and merge keep every dish and rupee', async () => {
  const { bill } = await order({ orderType: 'dine_in', tableId: id.t2, items: [{ id: id.pizza, quantity: 3 }, { id: id.pasta, quantity: 1, options: [{ group: 'Size', choice: 'Half' }] }] });
  const d = await details(bill.id);
  const pizza = d.items.find((i) => i.name === 'Margherita');
  const split = await erp('/orders/split', { who: 'bina', body: { billId: bill.id, items: [{ id: pizza.id, quantity: 1 }] } });
  const [a, b] = [await details(bill.id), await details(split.billId)];
  near(a.bill.total + b.bill.total, d.bill.total);
  await refused('/orders/split', { who: 'bina', body: { billId: split.billId, items: [{ id: b.items[0].id, quantity: 1 }] } }, /at least one/);
  await erp('/orders/transfer', { who: 'bina', body: { billId: bill.id, tableId: id.t3 } });
  const tables = Object.fromEntries((await sql('select table_number, status from coterie.dining_tables')).map((t) => [t.table_number, t.status]));
  assert.equal(tables[2], 'cleaning');
  assert.equal(tables[3], 'occupied');
  const other = (await order({ orderType: 'dine_in', tableId: id.t4, items: [{ id: id.pizza, quantity: 1 }] })).bill;
  await refused('/orders/transfer', { who: 'bina', body: { billId: other.id, tableId: id.t3 } }, /open bill/);
  await erp('/floor/join', { who: 'bina', body: { tableId: id.t4, intoId: id.t3 } });
  near((await details(bill.id)).bill.total, a.bill.total + other.total);
  // The QR of a joined table orders on the shared bill
  assert.ok((await call('/api/dine/order', { who: 'none', body: { token: 'qr-token-of-table-4', requestId: crypto.randomUUID(), items: [{ id: id.pizza, quantity: 1 }] } })).success);
  await erp('/orders/merge', { who: 'bina', body: { billId: split.billId, intoId: bill.id } });
  const all = await details(bill.id);
  assert.equal(all.items.reduce((n, i) => n + i.quantity, 0), 6);
  await erp('/orders/pay', { who: 'bina', body: { billId: bill.id, payments: [{ method: 'upi', amount: all.bill.total }] } });
  assert.equal((await sql('select 1 from coterie.dining_tables where merged_into is not null')).length, 0);
});

test('points and coupons pay a part, once', async () => {
  const { bill } = await order({ phone: '9000000001', items: [{ id: id.pizza, quantity: 5 }] });
  await refused('/orders/points', { who: 'bina', body: { billId: bill.id, points: 5000 } }, /87 points/);
  await erp('/orders/points', { who: 'bina', body: { billId: bill.id, points: 80 } });
  await refused('/orders/points', { who: 'bina', body: { billId: bill.id, points: 1 } }, /already/);
  assert.equal((await erp(`/customers/details?id=${id.guest}`, { who: 'dev' })).loyalty.points, 7);
  await refused('/coupons', { who: 'dev', body: { code: 'BOTH', title: 'x', percent: 5, amount: 5 } }, /either/);
  await erp('/coupons', { who: 'dev', body: { code: 'ONCE50', title: 'Fifty off', amount: 50, usageLimit: 1 } });
  await erp('/orders/coupon', { who: 'asha', body: { billId: bill.id, code: 'once50' } });
  const next = (await order({ phone: '9000000003', items: [{ id: id.pizza, quantity: 1 }] })).bill;
  await refused('/orders/coupon', { body: { billId: next.id, code: 'ONCE50' } });
});

test('purchase: request, approval, order, partial receipt, invoice, payment', async () => {
  const supplier = (await erp('/suppliers', { who: 'stock', body: { name: 'Dairy Co', paymentDays: 15 } })).row.id;
  const line = { itemId: id.cheese, quantity: 10 };
  const request = await erp('/purchase/requests', { who: 'chef', body: { items: [line], reason: 'low' } });
  await refused('/purchase/orders', { who: 'stock', body: { supplierId: supplier, requestId: request.id, items: [{ ...line, rate: 500 }] } }, /not approved/);
  await refused('/purchase/requests/decide', { who: 'chef', body: { id: request.id, approve: true } });
  await erp('/purchase/requests/decide', { who: 'dev', body: { id: request.id, approve: true } });
  const po = (await erp('/purchase/orders', { who: 'stock', body: { supplierId: supplier, requestId: request.id, discount: 500, items: [{ ...line, rate: 500, taxRate: 5 }] } })).id;
  const { items: [item], order: saved } = await erp(`/purchase/orders/details?id=${po}`, { who: 'stock' });
  near(saved.total, 4725);
  const receive = (received, more = {}) => ({ who: 'stock', body: { orderId: po, items: [{ orderItemId: item.id, received, ...more }] } });
  await refused('/purchase/receive', receive(1), /approved/);
  await refused('/purchase/orders/decide', { who: 'stock', body: { id: po, action: 'approve' } });
  await erp('/purchase/orders/decide', { who: 'dev', body: { id: po, action: 'approve' } });
  const [before] = await sql('select * from coterie.inventory_items where id = $1', [id.cheese]);
  await erp('/purchase/receive', receive(5, { rejected: 1, batchNo: 'B1', expiryDate: later(20) }));
  const [now] = await sql('select * from coterie.inventory_items where id = $1', [id.cheese]);
  assert.equal(now.current_stock - before.current_stock, 4000);
  near(now.unit_cost, (before.current_stock * before.unit_cost + 4000 * 0.45) / now.current_stock);
  await refused('/purchase/receive', receive(7), /only 6/);
  await erp('/purchase/receive', receive(6));
  assert.equal((await erp(`/purchase/orders/details?id=${po}`, { who: 'stock' })).order.status, 'received');
  const invoice = (await erp('/suppliers/invoice', { who: 'money', body: { supplierId: supplier, orderId: po, invoiceNumber: 'D-1', invoiceDate: today, amount: 4725, tax: 225 } })).id;
  await refused('/suppliers/pay', { who: 'money', body: { supplierId: supplier, invoiceId: invoice, amount: 5000, method: 'bank', paidOn: today } }, /Only/);
  await erp('/suppliers/pay', { who: 'money', body: { supplierId: supplier, invoiceId: invoice, amount: 4000, method: 'bank', paidOn: today } });
  const s = await erp(`/suppliers/details?id=${supplier}`, { who: 'money' });
  near(s.supplier.outstanding, 725);
  assert.equal(s.invoices[0].dueDate, later(15));
});

test('reservations never overlap; seating brings the advance to the bill', async () => {
  await sql(`update coterie.dining_tables set status = 'available'`);
  const book = (time, more = {}) => ({ who: 'bina', body: { name: 'Ravi', phone: '9000000009', date: later(2), time, guests: 2, tableId: id.t1, ...more } });
  const race = await Promise.all([1, 2, 3].map(() => call('/api/erp/reservations', book('7:00 PM'))));
  assert.equal(race.filter((r) => r.success).length, 1);
  await refused('/reservations', book('8:00 PM'));
  await erp('/reservations', book('9:00 PM'));
  const { tables } = await erp(`/reservations/tables?date=${later(2)}&time=7:00 PM&guests=2`, { who: 'bina' });
  assert.ok(!tables.some((t) => t.id === id.t1));
  const early = (await erp('/reservations', book('8:00 PM', { date: later(3), advancePaid: 100, advanceMethod: 'upi' }))).id;
  const { billId } = await erp('/reservations/seat', { who: 'bina', body: { id: early } });
  assert.equal((await details(billId)).bill.paid, 100);
  await refused('/reservations/seat', { who: 'bina', body: { id: early } });
  assert.ok((await erp(`/reservations/month?month=${later(2).slice(0, 7)}`, { who: 'bina' })).days.length);
});

test('expenses are approved by someone allowed to, and repeat by themselves', async () => {
  const rent = (await erp('/expenses', { who: 'money', body: { category: 'Rent', spentOn: today, amount: 5000, method: 'bank', repeats: 'monthly' } })).id;
  const milk = (await erp('/expenses', { who: 'money', body: { category: 'Other', spentOn: today, amount: 60, method: 'cash', vendor: 'Milk' } })).id;
  await refused('/expenses/decide', { who: 'money', body: { id: rent, approve: true } });
  for (const x of [rent, milk]) await erp('/expenses/decide', { who: 'dev', body: { id: x, approve: true } });
  await refused('/expenses', { who: 'money', body: { id: rent, category: 'Rent', spentOn: today, amount: 1, method: 'bank' } }, /decided/);
  await repeatExpenses(later(70));
  await repeatExpenses(later(70));
  assert.equal((await sql(`select 1 from coterie.expenses where category = 'Rent'`)).length, 3);
});

test('the register closes with what should be in it', async () => {
  const [session] = (await erp('/register', { who: 'bina' })).sessions;
  await erp('/register/move', { who: 'bina', body: { sessionId: session.id, type: 'withdrawal', amount: 100, reason: 'bank' } });
  await refused('/register/move', { who: 'bina', body: { sessionId: session.id, type: 'withdrawal', amount: 99999, reason: 'bank' } });
  // 1000 opening + 420 with tip + 735 sale - 735 refund - 60 milk - 100 to the bank
  const expected = 1000 + 420 + 735 - 735 - 60 - 100;
  await refused('/register/close', { who: 'bina', body: { sessionId: session.id, countedCash: expected - 10 } }, /differs/);
  const closed = await erp('/register/close', { who: 'bina', body: { sessionId: session.id, countedCash: expected - 10, note: 'coin lost' } });
  near(closed.expected, expected);
  near(closed.difference, -10);
  await refused('/register/close', { who: 'bina', body: { sessionId: session.id, countedCash: 1 } });
});

test('delivery: a rider sees and moves only their own orders', async () => {
  const input = { orderType: 'delivery', channel: 'phone', phone: '9000000005', customerName: 'Uma', address: '12 Park Road', deliveryCharge: 40, items: [{ id: id.pizza, quantity: 1 }] };
  const { bill } = await order(input);
  const other = (await order(input)).bill;
  await erp('/orders/rider', { who: 'dev', body: { billId: bill.id, employeeId: id.rider } });
  assert.deepEqual((await erp('/deliveries', { who: 'rider' })).orders.map((o) => o.id), [bill.id]);
  await refused('/orders/delivery', { who: 'rider', body: { billId: other.id, step: 'Delivered' } }, /not assigned/);
  await erp('/orders/delivery', { who: 'rider', body: { billId: bill.id, step: 'Out for delivery' } });
  await erp('/orders/delivery', { who: 'rider', body: { billId: bill.id, step: 'Delivered' } });
  const d = await details(bill.id);
  assert.equal(d.bill.stage, 'Completed');
  assert.equal(d.bill.paid, d.bill.total);
});

test('events: quotation, payments, invoice', async () => {
  const party = (await erp('/parties', { who: 'dev', body: { customerName: 'Sen', phone: '9000000006', eventType: 'Birthday', eventDate: later(20), guests: 50, perPerson: 400, decoration: 5000, discount: 1000, taxRate: 5 } })).id;
  assert.ok((await call(`/api/erp/parties/document.pdf?id=${party}`, { who: 'dev', raw: true })).headers.get('content-type').includes('pdf'));
  await refused('/parties/status', { who: 'dev', body: { id: party, status: 'Completed' } });
  await erp('/parties/status', { who: 'dev', body: { id: party, status: 'Confirmed' } });
  await refused('/parties/pay', { who: 'dev', body: { id: party, amount: 25201, method: 'upi' } }, /25200/);
  await erp('/parties/pay', { who: 'dev', body: { id: party, amount: 10000, method: 'upi' } });
  await erp('/parties/invoice', { who: 'dev', body: { id: party } });
  assert.ok((await erp(`/parties/details?id=${party}`, { who: 'dev' })).party.invoiceNumber);
});

test('staff: roster, attendance, leave', async () => {
  const shift = (await erp('/shifts', { who: 'dev', body: { name: 'Evening', startTime: '16:00', endTime: '00:30' } })).row.id;
  await erp('/roster', { who: 'dev', body: { employeeId: id.asha, day: today, shiftId: shift } });
  await erp('/me/clock', { who: 'asha', body: { action: 'in' } });
  await refused('/me/clock', { who: 'asha', body: { action: 'in' } });
  await erp('/me/clock', { who: 'asha', body: { action: 'out' } });
  await erp('/leave', { who: 'asha', body: { fromDay: later(5), toDay: later(6), kind: 'casual' } });
  await refused('/leave', { who: 'asha', body: { employeeId: id.bina, fromDay: later(5), toDay: later(6), kind: 'casual' } });
  const [leave] = (await erp('/leave?status=pending', { who: 'dev' })).rows;
  await erp('/leave/decide', { who: 'dev', body: { id: leave.id, approve: true } });
  const week = await erp(`/roster?from=${today}`, { who: 'dev' });
  assert.equal(week.leave.length, 1);
  assert.equal(week.roster.length, 1);
});

test('reports and dashboard agree with the bills', async () => {
  const range = `from=${today}&to=${today}`;
  const [real] = await sql(`select count(*) as n, sum(total) as total from coterie.dine_bills where status = 'paid'`);
  const board = await erp(`/dashboard?${range}`, { who: 'dev' });
  assert.equal(board.totals.orders, real.n);
  near(board.totals.total, real.total);
  near(board.types.reduce((s, r) => s + r.total, 0), real.total);
  assert.equal(board.totals.expenses, 5060);
  near(board.totals.netProfit, board.totals.net - board.totals.cogs - board.totals.wastage - 5060);
  for (const { key } of (await erp('/reports', { who: 'money' })).reports) {
    const answer = await erp(`/reports/run?name=${key}&${range}`, { who: 'money' });
    for (const row of answer.report.rows) for (const c of answer.report.columns) assert.ok(c.key in row, `${key} has ${c.key}`);
    for (const format of ['xlsx', 'pdf']) {
      const file = Buffer.from(await (await call(`/api/erp/reports/run?name=${key}&${range}&format=${format}`, { who: 'money', raw: true })).arrayBuffer());
      assert.equal(file.subarray(0, 2).toString(), format === 'pdf' ? '%P' : 'PK', `${key}.${format}`);
    }
  }
  await refused(`/reports/run?name=daily&${range}`, { who: 'bina' });
});

test('branches do not see each other', async () => {
  const second = (await erp('/branches', { body: { name: 'Second', code: 'TWO' } })).row.id;
  const mine = (await erp('/employees', { branch: second, body: { name: 'Zoya', department: 'Management' } })).id;
  await erp('/employees/login', { branch: second, body: { id: mine, username: 'zoya', password: 'long-password', roleId: 'branch_manager' } });
  as.zoya = (await call('/api/admin/login', { body: { username: 'zoya', password: 'long-password' } })).token;
  for (const path of ['/orders', '/ingredients', '/expenses', '/employees', '/reservations', '/parties', '/suppliers', '/feedback', '/stock/movements']) {
    const { rows } = await erp(path, { who: 'zoya' });
    assert.equal(rows.length, path === '/employees' ? 1 : 0, path);
    // Asking for the other branch by name does not help
    assert.equal((await erp(path, { who: 'zoya', branch: 'main' })).rows.length, rows.length, path);
  }
  await refused(`/orders/details?billId=${id.bill1}`, { who: 'zoya' }, /not found/i);
  await refused('/orders/cancel', { who: 'zoya', body: { billId: id.bill1, reason: 'x' } }, /not found/i);
  const own = await order({ items: [{ id: id.pizza, quantity: 1 }] }, 'zoya');
  assert.ok(own.bill.orderNumber.startsWith('TWO'));
  assert.equal((await erp('/orders', { who: 'zoya' })).rows.length, 1);
  const { rows } = await erp(`/reports/branches?from=${today}&to=${today}`);
  assert.equal(rows.length, 2);
  await refused(`/reports/branches?from=${today}&to=${today}`, { who: 'zoya' });
});

test('every change is on record, and the shared password ends with the first owner login', async () => {
  const { rows } = await erp('/audit?q=Refund');
  assert.ok(rows.length >= 2 && rows.every((r) => r.staffName));
  await erp('/alerts', { who: 'dev' });
  const boss = (await erp('/employees', { body: { name: 'Boss', department: 'Management' } })).id;
  await erp('/employees/login', { body: { id: boss, username: 'boss', password: 'long-password', roleId: 'owner', allBranches: true } });
  forgetStaff();
  assert.equal((await call('/api/erp/me')).http, 401);
  assert.ok(!(await call('/api/admin/login', { body: { password: process.env.ADMIN_PASSWORD } })).success);
  as.admin = (await call('/api/admin/login', { body: { username: 'boss', password: 'long-password' } })).token;
  assert.equal((await erp('/me')).me.permissions, '*');
  await refused('/employees/login', { body: { id: boss, username: '' } }, /last owner/);
  await erp('/me/password', { who: 'asha', body: { current: 'long-password', next: 'another-password' } });
  assert.equal((await call('/api/erp/me', { who: 'asha' })).http, 401, 'a new password signs out everywhere');
  await erp('/employees', { body: { id: id.bina, name: 'bina', department: 'Cashier', status: 'left' } });
  assert.equal((await call('/api/erp/me', { who: 'bina' })).http, 401);
});

test('an invited guest earns the reward once, and few points cannot be used', async () => {
  const { settings } = await erp('/settings');
  await setting('loyalty', { ...settings.loyalty, referralPoints: 100, minPoints: 1000 });
  const host = (await erp('/customers', { body: { name: 'Host', phone: '9700000001' } })).id;
  const { code } = await erp('/customers/referral', { body: { id: host } });
  await erp('/customers', { body: { name: 'Friend', phone: '9700000002', referredByCode: code } });
  for (let n = 0; n < 2; n++) {
    const { bill } = await order({ phone: '9700000002', items: [{ id: id.pizza, quantity: 1 }] });
    await erp('/orders/pay', { body: { billId: bill.id, payments: [{ method: 'upi', amount: (await details(bill.id)).bill.total }] } });
  }
  const { loyalty } = await erp(`/customers/details?id=${host}`);
  assert.equal(loyalty.points, 100);
  const { bill } = await order({ phone: '9700000001', items: [{ id: id.pizza, quantity: 1 }] });
  await refused('/orders/points', { body: { billId: bill.id, points: 50 } }, /from 1000/);
  await setting('loyalty', settings.loyalty);
});

test('a dish of another branch is not on the website', async () => {
  const branch = (await erp('/branches', { body: { name: 'Away', code: 'AWY' } })).row.id;
  const away = await dish('Away Special', 90);
  await sql('update coterie.foods set branch_id = $2 where id = $1', [away, branch]);
  assert.ok(!(await call('/api/food/list')).data.some((d) => d._id === away));
  assert.ok((await call('/api/food/list?all=1')).data.some((d) => d._id === away));
});
