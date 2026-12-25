import { Router } from 'express'
import { z } from 'zod'
import { asSystem, query } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import { amount, audit, day, id, like, many, maybe, need, nextNumber, none, one, pageOf, paging, positive, route, text } from './http.ts'
import { round2 } from './money.ts'
import { openSession } from './orders.ts'
import { resource } from './resource.ts'
import { getSettings } from './settings.ts'
import { can } from './staff.ts'
import { moveStock, returnIngredients } from './stock.ts'

export const stockRoutes = Router()
const quantity = positive.max(9999999)

// ---------------------------------------------------------------- ingredients

resource(stockRoutes, 'locations', {
  table: 'storage_locations', read: 'inventory.view', write: 'inventory.manage', orderBy: 'name', remove: 'deactivate',
  fields: z.object({ name: need(60), isActive: z.boolean().default(true) }),
})
export const ITEM_CATEGORIES = ['Vegetables', 'Fruits', 'Dairy', 'Meat', 'Seafood', 'Grains', 'Spices', 'Beverages', 'Packaging', 'Cleaning Supplies', 'Other'] as const
resource(stockRoutes, 'ingredients', {
  table: 'inventory_items', read: 'inventory.view', write: 'inventory.manage', orderBy: 'name', remove: 'deactivate', search: ['name', 'sku', 'category'],
  filters: ['category', 'is_active', 'supplier_id'],
  extra: `(select s.name from coterie.suppliers s where s.id = t.supplier_id) as supplier, (select l.name from coterie.storage_locations l where l.id = t.location_id) as location,
          (select min(b.expiry_date) from coterie.stock_batches b where b.item_id = t.id and b.quantity > 0) as next_expiry, round(t.current_stock * t.unit_cost, 2) as value`,
  fields: z.object({
    name: need(100), sku: need(40), category: z.enum(ITEM_CATEGORIES), description: text(500), unit: z.enum(['g', 'ml', 'piece']), purchaseUnit: need(20),
    unitsPerPurchase: positive, minStock: amount.default(0), maxStock: maybe(amount), reorderLevel: amount.default(0), supplierId: maybe(id), locationId: maybe(id),
    isActive: z.boolean().default(true),
  }),
  before: (values, current) => {
    if (current && current.unit !== values.unit && current.current_stock) throw new UserError('The unit cannot change while there is stock.')
    if (values.maxStock !== null && values.maxStock < values.minStock) throw new UserError('Maximum stock must be above minimum stock.')
  },
})

const IN = ['opening', 'stock_in', 'return'] as const
const OUT = ['stock_out', 'damaged', 'wastage', 'expired'] as const
stockRoutes.post('/stock/move', ...route('inventory.manage', z.object({
  itemId: id, type: z.enum([...IN, ...OUT, 'adjustment']), quantity: z.coerce.number().min(-9999999).max(9999999).refine((n) => n !== 0, 'enter a quantity'),
  reason: need(300), unitCost: maybe(amount), batchId: maybe(id), batchNo: text(60), expiry: maybe(day), locationId: maybe(id),
}), async ({ input, staff }) => {
  if (input.type !== 'adjustment' && input.quantity < 0) throw new UserError('Please enter the quantity without a minus.')
  const sign = (OUT as readonly string[]).includes(input.type) ? -1 : 1
  await moveStock({
    itemId: input.itemId, type: input.type, quantity: sign * input.quantity, reason: input.reason, staffName: staff.name, unitCost: input.unitCost ?? undefined,
    batchId: input.batchId, batchNo: input.batchNo, expiry: input.expiry, locationId: input.locationId,
  })
}))
/** From one storage place to another. The total stays the same, and both sides are in the ledger. */
stockRoutes.post('/stock/transfer', ...route('inventory.manage', z.object({ batchId: id, locationId: id, quantity, reason: need(300) }), async ({ input, staff }) => {
  const found = await one('select item_id from coterie.stock_batches where id = $1', [input.batchId])
  if (!found) throw new UserError('Batch not found')
  await query('select 1 from coterie.inventory_items where id = $1 for update', [found.item_id])
  const batch = await one('select * from coterie.stock_batches where id = $1 for update', [input.batchId])
  if (batch.location_id === input.locationId) throw new UserError('It is already stored there.')
  if (input.quantity > batch.quantity) throw new UserError(`This batch only has ${batch.quantity}.`)
  const { rows: [copy] } = await query(
    `insert into coterie.stock_batches (branch_id, item_id, location_id, batch_no, expiry_date, quantity, unit_cost, received_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [batch.branch_id, batch.item_id, input.locationId, batch.batch_no, batch.expiry_date, input.quantity, batch.unit_cost, batch.received_at])
  await query('update coterie.stock_batches set quantity = quantity - $2 where id = $1', [batch.id, input.quantity])
  const { current_stock: now } = await one('select current_stock from coterie.inventory_items where id = $1', [batch.item_id])
  for (const [qty, batchId, location] of [[-input.quantity, batch.id, batch.location_id], [input.quantity, copy.id, input.locationId]]) {
    await query(`insert into coterie.stock_movements (branch_id, item_id, type, quantity, balance_after, unit_cost, batch_id, location_id, reason, staff_name)
                 values ($1,$2,'transfer',$3,$4,$5,$6,$7,$8,$9)`, [batch.branch_id, batch.item_id, qty, qty < 0 ? now - input.quantity : now, batch.unit_cost, batchId, location, input.reason, staff.name])
  }
}))
/** Counting the shelves: the difference is booked for every item that does not match. */
stockRoutes.post('/stock/count', ...route('inventory.manage', z.object({
  counts: z.array(z.object({ itemId: id, counted: amount })).min(1).max(1000), note: text(200),
}), async ({ input, staff }) => {
  const number = await nextNumber(staff.branchId, 'stock count', 'SC')
  const differences: object[] = []
  for (const { itemId, counted } of [...input.counts].sort((a, b) => a.itemId.localeCompare(b.itemId))) {
    const item = await one('select name, unit, current_stock from coterie.inventory_items where id = $1 for update', [itemId])
    if (!item) throw new UserError('Ingredient not found')
    const difference = Math.round((counted - item.current_stock) * 1000) / 1000
    if (!difference) continue
    await moveStock({ itemId, type: 'count', quantity: difference, reason: `Stock count ${number}${input.note && `: ${input.note}`}`, refType: 'count', refId: number, staffName: staff.name })
    differences.push({ name: item.name, unit: item.unit, before: item.current_stock, counted, difference })
  }
  await audit(staff, 'Counted stock', 'stock', number, { items: input.counts.length, differences: differences.length })
  return { number, differences }
}))
stockRoutes.get('/stock/movements', ...route('inventory.view', paging.extend({ itemId: text(24), type: text(20), from: maybe(day), to: maybe(day) }), ({ input, staff }) => pageOf(
  `select m.*, i.name, i.unit, l.name as location, b.batch_no from coterie.stock_movements m join coterie.inventory_items i on i.id = m.item_id
     left join coterie.storage_locations l on l.id = m.location_id left join coterie.stock_batches b on b.id = m.batch_id
    where m.branch_id = $1 and ($2 = '' or m.item_id = $2) and ($3 = '' or m.type = $3) and ($4 = '%%' or i.name ilike $4 or m.reason ilike $4)
      and ($5::date is null or (m.created_at at time zone 'Asia/Kolkata')::date >= $5) and ($6::date is null or (m.created_at at time zone 'Asia/Kolkata')::date <= $6)`,
  [staff.branchId, input.itemId, input.type, like(input.q), input.from, input.to], input.page, 'id desc')))
stockRoutes.get('/stock/batches', ...route('inventory.view', z.object({ itemId: text(24) }), async ({ input, staff }) => ({
  batches: await many(
    `select b.*, i.name, i.unit, l.name as location, b.expiry_date - (now() at time zone 'Asia/Kolkata')::date as days_left
       from coterie.stock_batches b join coterie.inventory_items i on i.id = b.item_id left join coterie.storage_locations l on l.id = b.location_id
      where b.branch_id = $1 and b.quantity > 0 and ($2 = '' or b.item_id = $2) order by b.expiry_date nulls last, i.name limit 500`, [staff.branchId, input.itemId]),
})))
/** Dishes cancelled after cooking began: the food is lost unless someone says the ingredients can still be used. */
stockRoutes.get('/stock/cancelled', ...route('inventory.view', none, async ({ staff }) => ({
  items: await many(
    `select i.id, i.name, i.quantity, i.cancel_reason, i.cancelled_by, i.created_at, b.order_number from coterie.order_items i join coterie.dine_bills b on b.id = i.bill_id
      where i.branch_id = $1 and i.status = 'Cancelled' and i.stock_used_at is not null and i.created_at > now() - interval '3 days'
        and exists (select 1 from coterie.stock_movements m where m.ref_id = i.id and m.type = 'sale')
        and not exists (select 1 from coterie.stock_movements m where m.ref_id = i.id and m.type = 'sale_reversal') order by i.created_at desc limit 50`, [staff.branchId]),
})))
stockRoutes.post('/stock/return-cancelled', ...route('inventory.manage', z.object({ orderItemId: id }), async ({ input, staff }) => {
  const item = await one(`select * from coterie.order_items where id = $1 and status = 'Cancelled' for update`, [input.orderItemId])
  if (!item || !(await returnIngredients(item, staff.name))) throw new UserError('There is nothing to give back.')
  await audit(staff, 'Returned ingredients', 'order item', item.id, { dish: item.name })
}))

// ---------------------------------------------------------------- recipes and food cost

stockRoutes.get('/recipes', ...route('recipes.view', paging.extend({ missing: text(5) }), ({ input, staff }) => pageOf(
  `select f.id, f.name, f.category, f.price, f.image, r.id as recipe_id, r.version, r.portions, c.cost, case when f.price > 0 then round(c.cost / f.price * 100, 1) end as cost_percent
     from coterie.foods f left join coterie.recipes r on r.food_id = f.id and r.is_active and r.branch_id = $1
     left join lateral (select round(sum(ri.quantity * n.unit_cost) / r.portions, 2) as cost from coterie.recipe_ingredients ri join coterie.inventory_items n on n.id = ri.item_id
                         where ri.recipe_id = r.id) c on true
    where (f.branch_id is null or f.branch_id = $1) and ($2 = '%%' or f.name ilike $2 or f.category ilike $2) and ($3 = '' or r.id is null)`,
  [staff.branchId, like(input.q), input.missing], input.page, 'category, name')))
stockRoutes.get('/recipes/details', ...route('recipes.view', z.object({ foodId: id }), async ({ input, staff }) => {
  const recipe = await one('select * from coterie.recipes where food_id = $1 and branch_id = $2 and is_active', [input.foodId, staff.branchId])
  return {
    dish: await one('select id, name, price, prep_mins from coterie.foods where id = $1', [input.foodId]),
    recipe,
    ingredients: recipe ? await many(
      `select r.item_id, r.quantity, i.name, i.unit, i.unit_cost, round(r.quantity * i.unit_cost, 2) as cost from coterie.recipe_ingredients r
         join coterie.inventory_items i on i.id = r.item_id where r.recipe_id = $1 order by i.name`, [recipe.id]) : [],
    versions: await many(
      `select r.id, r.version, r.portions, r.created_at, r.is_active, e.name as by, (select string_agg(i.name || ' ' || x.quantity::float || ' ' || i.unit, ', ' order by i.name)
          from coterie.recipe_ingredients x join coterie.inventory_items i on i.id = x.item_id where x.recipe_id = r.id) as ingredients
         from coterie.recipes r left join coterie.employees e on e.id = r.created_by where r.food_id = $1 and r.branch_id = $2 order by r.version desc`, [input.foodId, staff.branchId]),
  }
}))
/** Saving always makes a new version, so the cost of dishes sold earlier stays explainable. */
stockRoutes.post('/recipes', ...route('recipes.manage', z.object({
  foodId: id, portions: z.coerce.number().int().min(1).max(1000), instructions: text(5000), prepMins: maybe(z.coerce.number().int().min(1).max(600)),
  ingredients: z.array(z.object({ itemId: id, quantity })).min(1, 'add at least one ingredient').max(100),
}), async ({ input, staff }) => {
  if (new Set(input.ingredients.map((i) => i.itemId)).size !== input.ingredients.length) throw new UserError('An ingredient is listed twice.')
  if (!await one('select 1 as x from coterie.foods where id = $1 for update', [input.foodId])) throw new UserError('Dish not found')
  const { v } = await one('select coalesce(max(version), 0) + 1 as v from coterie.recipes where food_id = $1 and branch_id = $2', [input.foodId, staff.branchId])
  await query('update coterie.recipes set is_active = false where food_id = $1 and branch_id = $2', [input.foodId, staff.branchId])
  const { rows: [recipe] } = await query('insert into coterie.recipes (food_id, version, portions, instructions, prep_mins) values ($1,$2,$3,$4,$5) returning id',
    [input.foodId, v, input.portions, input.instructions, input.prepMins])
  for (const i of input.ingredients) await query('insert into coterie.recipe_ingredients values ($1,$2,$3)', [recipe.id, i.itemId, i.quantity])
  await audit(staff, 'Saved a recipe', 'recipe', recipe.id, { version: v })
  return { version: v }
}))

// ---------------------------------------------------------------- suppliers

resource(stockRoutes, 'suppliers', {
  table: 'suppliers', read: 'purchase.view', write: 'suppliers.manage', orderBy: 'name', remove: 'deactivate', search: ['name', 'company', 'phone', 'gstin', 'category'],
  extra: `t.opening_balance + (select coalesce(sum(i.amount), 0) from coterie.supplier_invoices i where i.supplier_id = t.id)
          - (select coalesce(sum(p.amount), 0) from coterie.supplier_payments p where p.supplier_id = t.id) as outstanding`,
  fields: z.object({
    name: need(100), company: text(150), contactPerson: text(100), phone: text(20), email: text(150), address: text(400),
    gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z0-9]{13}$/, 'must have 15 letters and digits').default(''), category: text(60),
    paymentDays: z.coerce.number().int().min(0).max(365).default(0), openingBalance: z.coerce.number().default(0), isActive: z.boolean().default(true),
  }),
})
stockRoutes.get('/suppliers/details', ...route('purchase.view', z.object({ id }), async ({ input }) => {
  const supplier = await one('select * from coterie.suppliers where id = $1', [input.id])
  if (!supplier) throw new UserError('Supplier not found')
  const invoices = await many(
    `select i.*, o.number as order_number, (select coalesce(sum(amount), 0) from coterie.supplier_payments p where p.invoice_id = i.id) as paid from coterie.supplier_invoices i
       left join coterie.purchase_orders o on o.id = i.order_id where i.supplier_id = $1 order by i.invoice_date desc, i.created_at desc limit 200`, [input.id])
  const { invoiced, paid } = await one(`select (select coalesce(sum(amount), 0) from coterie.supplier_invoices where supplier_id = $1) as invoiced,
      (select coalesce(sum(amount), 0) from coterie.supplier_payments where supplier_id = $1) as paid`, [input.id])
  return {
    supplier: { ...supplier, outstanding: round2(supplier.opening_balance + invoiced - paid) }, invoices,
    payments: await many('select p.*, i.invoice_number from coterie.supplier_payments p left join coterie.supplier_invoices i on i.id = p.invoice_id where p.supplier_id = $1 order by p.paid_on desc, p.created_at desc limit 200', [input.id]),
    performance: await one(
      `select count(distinct o.id) as orders, count(distinct o.id) filter (where g.first <= o.expected_on) as on_time, count(distinct o.id) filter (where g.first is not null and o.expected_on is not null) as judged,
              round(100 * sum(x.rejected + x.damaged) / nullif(sum(x.received), 0), 1) as rejected_percent
         from coterie.purchase_orders o left join lateral (select min((created_at at time zone 'Asia/Kolkata')::date) as first from coterie.goods_receipts r where r.order_id = o.id) g on true
         left join coterie.goods_receipts r on r.order_id = o.id left join coterie.goods_receipt_items x on x.receipt_id = r.id
        where o.supplier_id = $1 and o.status not in ('draft', 'cancelled')`, [input.id]),
  }
}))
/** What each supplier charged for the same ingredient. */
stockRoutes.get('/suppliers/compare', ...route('purchase.view', z.object({ itemId: id }), async ({ input }) => ({
  prices: await many(
    `select s.name as supplier, count(*) as orders, min(x.rate) as lowest, round(avg(x.rate), 2) as average, (array_agg(x.rate order by o.created_at desc))[1] as latest, max(o.created_at) as last_order
       from coterie.purchase_order_items x join coterie.purchase_orders o on o.id = x.order_id and o.status not in ('draft', 'cancelled') join coterie.suppliers s on s.id = o.supplier_id
      where x.item_id = $1 group by s.id order by latest`, [input.itemId]),
})))
stockRoutes.post('/suppliers/invoice', ...route('suppliers.pay', z.object({
  supplierId: id, orderId: maybe(id), invoiceNumber: need(60), invoiceDate: day, dueDate: maybe(day), amount: positive, tax: amount.default(0),
}), async ({ input, staff }) => {
  const s = await one('select payment_days from coterie.suppliers where id = $1', [input.supplierId])
  if (!s) throw new UserError('Supplier not found')
  if (input.tax >= input.amount) throw new UserError('The amount must include the tax.')
  const due = input.dueDate ?? new Date(Date.parse(input.invoiceDate) + s.payment_days * 86400000).toISOString().slice(0, 10)
  const { rows: [row] } = await query('insert into coterie.supplier_invoices (supplier_id, order_id, invoice_number, invoice_date, due_date, amount, tax) values ($1,$2,$3,$4,$5,$6,$7) returning id',
    [input.supplierId, input.orderId, input.invoiceNumber, input.invoiceDate, due, input.amount, input.tax])
  await audit(staff, 'Supplier invoice', 'supplier', input.supplierId, { number: input.invoiceNumber, amount: input.amount })
  return { id: row.id }
}))
stockRoutes.post('/suppliers/pay', ...route('suppliers.pay', z.object({
  supplierId: id, invoiceId: maybe(id), amount: positive, method: z.enum(['cash', 'upi', 'card', 'bank']), reference: text(80), paidOn: day,
}), async ({ input, staff }) => {
  await query('select 1 from coterie.suppliers where id = $1 for update', [input.supplierId])
  if (input.invoiceId) {
    const invoice = await one(`select amount - (select coalesce(sum(amount), 0) from coterie.supplier_payments where invoice_id = i.id) as due from coterie.supplier_invoices i where id = $1 and supplier_id = $2`, [input.invoiceId, input.supplierId])
    if (!invoice) throw new UserError('Invoice not found')
    if (input.amount > round2(invoice.due)) throw new UserError(`Only ₹${round2(invoice.due)} is left on this invoice.`)
  }
  await query('insert into coterie.supplier_payments (supplier_id, invoice_id, amount, method, reference, paid_on) values ($1,$2,$3,$4,$5,$6)',
    [input.supplierId, input.invoiceId, input.amount, input.method, input.reference, input.paidOn])
  if (input.method === 'cash') {
    const session = await openSession(staff.branchId)
    const { name } = await one('select name from coterie.suppliers where id = $1', [input.supplierId])
    if (session) await asSystem(() => query(`insert into coterie.cash_movements (session_id, type, amount, reason) values ($1, 'withdrawal', $2, $3)`, [session, input.amount, `Paid to ${name}`]))
  }
  await audit(staff, 'Paid a supplier', 'supplier', input.supplierId, { amount: input.amount, method: input.method })
}))

// ---------------------------------------------------------------- purchase requests

const requestLines = z.array(z.object({ itemId: id, quantity })).min(1, 'add at least one ingredient').max(100)
const twice = (lines: { itemId: string }[]) => { if (new Set(lines.map((l) => l.itemId)).size !== lines.length) throw new UserError('An ingredient is listed twice.') }
stockRoutes.get('/purchase/requests', ...route('purchase.view', paging.extend({ status: text(20) }), ({ input, staff }) => pageOf(
  `select r.*, d.name as decided_name, (select jsonb_agg(jsonb_build_object('itemId', i.id, 'name', i.name, 'quantity', x.quantity, 'purchaseUnit', i.purchase_unit) order by i.name)
      from coterie.purchase_request_items x join coterie.inventory_items i on i.id = x.item_id where x.request_id = r.id) as items
     from coterie.purchase_requests r left join coterie.employees d on d.id = r.decided_by where r.branch_id = $1 and ($2 = '' or r.status = $2) and ($3 = '%%' or r.number ilike $3 or r.requested_name ilike $3)`,
  [staff.branchId, input.status, like(input.q)], input.page, 'created_at desc')))
stockRoutes.post('/purchase/requests', ...route('purchase.request', z.object({ neededBy: maybe(day), reason: text(300), items: requestLines }), async ({ input, staff }) => {
  twice(input.items)
  const number = await nextNumber(staff.branchId, 'purchase request', 'PR')
  const { rows: [row] } = await query('insert into coterie.purchase_requests (number, needed_by, reason, requested_by, requested_name) values ($1,$2,$3,$4,$5) returning id',
    [number, input.neededBy, input.reason, staff.id || null, staff.name])
  for (const l of input.items) await query('insert into coterie.purchase_request_items values ($1,$2,$3)', [row.id, l.itemId, l.quantity])
  return { id: row.id, number }
}))
stockRoutes.post('/purchase/requests/decide', ...route('purchase.approve', z.object({ id, approve: z.boolean(), note: text(300) }), async ({ input, staff }) => {
  const request = await one('select * from coterie.purchase_requests where id = $1 for update', [input.id])
  if (request?.status !== 'pending') throw new UserError('This request is already decided.')
  if (staff.id && request.requested_by === staff.id) throw new UserError('Someone else has to approve your own request.')
  await query('update coterie.purchase_requests set status = $2, decided_by = $3, decided_at = clock_timestamp(), decision_note = $4 where id = $1',
    [input.id, input.approve ? 'approved' : 'rejected', staff.id || null, input.note])
  await audit(staff, input.approve ? 'Approved a purchase request' : 'Rejected a purchase request', 'purchase request', input.id, { number: request.number })
}))
/** Everything at or below its reorder level, filled up to the maximum. */
stockRoutes.get('/purchase/suggest', ...route('purchase.view', none, async ({ staff }) => ({
  items: await asSystem(() => many(
    `select id as item_id, name, purchase_unit, supplier_id, current_stock, unit, ceil((coalesce(max_stock, reorder_level * 2) - current_stock) / units_per_purchase * 100) / 100 as quantity
       from coterie.inventory_items where branch_id = $1 and is_active and reorder_level > 0 and current_stock <= reorder_level and coalesce(max_stock, reorder_level * 2) > current_stock order by name`, [staff.branchId])),
})))

// ---------------------------------------------------------------- purchase orders

stockRoutes.get('/purchase/orders', ...route('purchase.view', paging.extend({ status: text(20), supplierId: text(24) }), ({ input, staff }) => pageOf(
  `select o.*, s.name as supplier, r.number as request_number, a.name as approved_name from coterie.purchase_orders o join coterie.suppliers s on s.id = o.supplier_id
     left join coterie.purchase_requests r on r.id = o.request_id left join coterie.employees a on a.id = o.approved_by
    where o.branch_id = $1 and ($2 = '' or o.status = $2) and ($3 = '' or o.supplier_id = $3) and ($4 = '%%' or o.number ilike $4 or s.name ilike $4)`,
  [staff.branchId, input.status, input.supplierId, like(input.q)], input.page, 'created_at desc')))
stockRoutes.get('/purchase/orders/details', ...route('purchase.view', z.object({ id }), async ({ input }) => {
  const order = await one('select o.*, s.name as supplier, s.phone as supplier_phone, s.address as supplier_address, s.gstin as supplier_gstin from coterie.purchase_orders o join coterie.suppliers s on s.id = o.supplier_id where o.id = $1', [input.id])
  if (!order) throw new UserError('Purchase order not found')
  return {
    order, items: await many('select x.*, i.name, i.purchase_unit, i.sku from coterie.purchase_order_items x join coterie.inventory_items i on i.id = x.item_id where x.order_id = $1 order by i.name', [input.id]),
    receipts: await many(
      `select r.id, r.number, r.note, r.created_at, e.name as by, jsonb_agg(jsonb_build_object('name', i.name, 'received', x.received, 'accepted', x.accepted, 'rejected', x.rejected, 'damaged', x.damaged,
          'batchNo', x.batch_no, 'expiryDate', x.expiry_date) order by i.name) as items
         from coterie.goods_receipts r join coterie.goods_receipt_items x on x.receipt_id = r.id join coterie.inventory_items i on i.id = x.item_id left join coterie.employees e on e.id = r.created_by
        where r.order_id = $1 group by r.id, e.name order by r.created_at`, [input.id]),
  }
}))
stockRoutes.post('/purchase/orders', ...route('purchase.order', z.object({
  id: id.optional(), supplierId: id, requestId: maybe(id), expectedOn: maybe(day), paymentTerms: text(150), note: text(500), discount: amount.default(0),
  items: z.array(z.object({ itemId: id, quantity, rate: amount, taxRate: z.coerce.number().min(0).max(100).default(0) })).min(1, 'add at least one ingredient').max(100),
}), async ({ input, staff }) => {
  twice(input.items)
  const subtotal = round2(input.items.reduce((s, i) => s + i.quantity * i.rate, 0))
  if (input.discount > subtotal) throw new UserError('The discount is more than the order.')
  const share = subtotal ? (subtotal - input.discount) / subtotal : 0
  const tax = round2(input.items.reduce((s, i) => s + i.quantity * i.rate * share * i.taxRate / 100, 0))
  const total = round2(subtotal - input.discount + tax)
  const values = [input.supplierId, input.expectedOn, input.paymentTerms, input.note, subtotal, input.discount, tax, total]
  let orderId = input.id
  if (orderId) {
    const { rowCount } = await query(`update coterie.purchase_orders set supplier_id=$1, expected_on=$2, payment_terms=$3, note=$4, subtotal=$5, discount=$6, tax=$7, total=$8 where id=$9 and status='draft'`, [...values, orderId])
    if (!rowCount) throw new UserError('Only drafts can be changed.')
    await query('delete from coterie.purchase_order_items where order_id = $1', [orderId])
  } else {
    if (input.requestId) {
      const request = await one('select status from coterie.purchase_requests where id = $1 for update', [input.requestId])
      if (request?.status !== 'approved') throw new UserError('This request is not approved, or already ordered.')
      await query(`update coterie.purchase_requests set status = 'ordered' where id = $1`, [input.requestId])
    }
    const number = await nextNumber(staff.branchId, 'purchase order', 'PO')
    orderId = (await query(`insert into coterie.purchase_orders (supplier_id, expected_on, payment_terms, note, subtotal, discount, tax, total, number, request_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [...values, number, input.requestId])).rows[0].id
  }
  for (const i of input.items) await query('insert into coterie.purchase_order_items (order_id, item_id, quantity, rate, tax_rate) values ($1,$2,$3,$4,$5)', [orderId, i.itemId, i.quantity, i.rate, i.taxRate])
  await audit(staff, 'Saved a purchase order', 'purchase order', orderId!, { total })
  return { id: orderId }
}))
stockRoutes.post('/purchase/orders/decide', ...route('purchase.approve', z.object({ id, action: z.enum(['approve', 'cancel']) }), async ({ input, staff }) => {
  const order = await one('select * from coterie.purchase_orders where id = $1 for update', [input.id])
  if (!order) throw new UserError('Purchase order not found')
  if (input.action === 'approve') {
    if (order.status !== 'draft') throw new UserError('This order is already approved.')
    if (staff.id && order.created_by === staff.id && staff.permissions !== '*') throw new UserError('Someone else has to approve your own order.')
    await asSystem(() => query(`update coterie.purchase_orders set status = 'approved', approved_by = $2, approved_at = clock_timestamp() where id = $1`, [input.id, staff.id || null]))
  } else {
    if (!['draft', 'approved'].includes(order.status)) throw new UserError('Goods of this order already arrived, so it cannot be cancelled.')
    await asSystem(() => query(`update coterie.purchase_orders set status = 'cancelled' where id = $1`, [input.id]))
  }
  await audit(staff, input.action === 'approve' ? 'Approved a purchase order' : 'Cancelled a purchase order', 'purchase order', input.id, { number: order.number })
}))
/** Goods arrive, all at once or in parts. Only what is accepted goes into stock. */
stockRoutes.post('/purchase/receive', ...route('purchase.receive', z.object({
  orderId: id, note: text(300), items: z.array(z.object({
    orderItemId: id, received: amount, rejected: amount.default(0), damaged: amount.default(0), batchNo: text(60), expiryDate: maybe(day),
  })).min(1),
}), async ({ input, staff }) => {
  const order = await one('select * from coterie.purchase_orders where id = $1 for update', [input.orderId])
  if (!order || !['approved', 'partly_received'].includes(order.status)) throw new UserError('Goods can only be received for an approved order.')
  const arrived = input.items.filter((i) => i.received > 0)
  if (!arrived.length) throw new UserError('Please enter what arrived.')
  const number = await nextNumber(staff.branchId, 'goods receipt', 'GRN')
  const { rows: [receipt] } = await query('insert into coterie.goods_receipts (number, order_id, supplier_id, note) values ($1,$2,$3,$4) returning id', [number, order.id, order.supplier_id, input.note])
  await asSystem(async () => {
    const share = order.subtotal ? (order.subtotal - order.discount) / order.subtotal : 1
    for (const line of [...arrived].sort((a, b) => a.orderItemId.localeCompare(b.orderItemId))) {
      const item = await one('select x.*, i.units_per_purchase, i.name from coterie.purchase_order_items x join coterie.inventory_items i on i.id = x.item_id where x.id = $1 and x.order_id = $2 for update of x', [line.orderItemId, order.id])
      if (!item) throw new UserError('Please refresh the purchase order.')
      const accepted = Math.round((line.received - line.rejected - line.damaged) * 1000) / 1000
      if (accepted < 0) throw new UserError(`${item.name}: rejected and damaged are more than what arrived.`)
      if (item.accepted + accepted > item.quantity) throw new UserError(`${item.name}: only ${Math.round((item.quantity - item.accepted) * 1000) / 1000} more was ordered.`)
      await query('insert into coterie.goods_receipt_items (receipt_id, order_item_id, item_id, received, accepted, rejected, damaged, batch_no, expiry_date) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [receipt.id, item.id, item.item_id, line.received, accepted, line.rejected, line.damaged, line.batchNo, line.expiryDate])
      await query('update coterie.purchase_order_items set accepted = accepted + $2 where id = $1', [item.id, accepted])
      if (accepted > 0) {
        await moveStock({ itemId: item.item_id, type: 'purchase', quantity: accepted * item.units_per_purchase, unitCost: item.rate * share / item.units_per_purchase,
          reason: `${number} for ${order.number}`, refType: 'goods_receipt', refId: receipt.id, staffName: staff.name, batchNo: line.batchNo, expiry: line.expiryDate })
      }
    }
    const { open } = await one('select count(*) as open from coterie.purchase_order_items where order_id = $1 and accepted < quantity', [order.id])
    await query('update coterie.purchase_orders set status = $2 where id = $1', [order.id, open ? 'partly_received' : 'received'])
  })
  await audit(staff, 'Received goods', 'purchase order', order.id, { number })
  return { number }
}))
/** Closes an order whose missing goods will not come any more. */
stockRoutes.post('/purchase/orders/close', ...route('purchase.approve', z.object({ id }), async ({ input, staff }) => {
  const { rowCount } = await asSystem(() => query(`update coterie.purchase_orders set status = 'received' where id = $1 and status = 'partly_received'`, [input.id])) as any
  if (!rowCount) throw new UserError('Only partly received orders can be closed.')
  await audit(staff, 'Closed a purchase order', 'purchase order', input.id)
}))

stockRoutes.get('/stock/alerts', ...route('inventory.view', none, async ({ staff }) => {
  const { stock } = await getSettings(staff.branchId)
  return {
    low: await many('select id, name, unit, current_stock, reorder_level from coterie.inventory_items where branch_id = $1 and is_active and reorder_level > 0 and current_stock <= reorder_level order by current_stock / reorder_level limit 100', [staff.branchId]),
    expiring: await many(
      `select b.id, b.item_id, i.name, i.unit, b.quantity, b.batch_no, b.expiry_date, b.expiry_date - (now() at time zone 'Asia/Kolkata')::date as days_left from coterie.stock_batches b join coterie.inventory_items i on i.id = b.item_id
        where b.branch_id = $1 and b.quantity > 0 and b.expiry_date <= (now() at time zone 'Asia/Kolkata')::date + $2::int order by b.expiry_date limit 100`, [staff.branchId, stock.expiryAlertDays]),
    canChange: can(staff, 'inventory.manage'),
  }
}))
