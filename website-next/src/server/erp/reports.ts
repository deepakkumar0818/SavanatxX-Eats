import { many, one } from './http.ts'
import { round2 } from './money.ts'

/*
 * Every report reads the same records: sales are paid bills by the day they were paid, money is payments minus refunds.
 * $1 = branch, $2 and $3 = first and last day (India time).
 */
const paidDay = `(b.paid_at at time zone 'Asia/Kolkata')::date between $2 and $3`
const SOLD = `coterie.dine_bills b where b.branch_id = $1 and b.status = 'paid' and ${paidDay}`
const ITEMS = `coterie.order_items i join coterie.dine_bills b on b.id = i.bill_id where b.branch_id = $1 and b.status = 'paid' and i.status <> 'Cancelled' and ${paidDay}`
/** A dish's part of what the guest really paid, without tax. */
const NET = `i.quantity * i.unit_price * case when b.subtotal > 0 then (b.subtotal - b.discount) / b.subtotal else 0 end
  / case when b.prices_include_tax then 1 + i.tax_rate / 100 else 1 end`
const inDays = (column: string) => `(${column} at time zone 'Asia/Kolkata')::date between $2 and $3`

export type Report = { title: string; columns: { key: string; label: string; money?: boolean }[]; rows: any[]; note?: string }
type Args = [branch: string, from: string, to: string]
const c = (key: string, label: string, money = false) => ({ key, label, ...(money && { money }) })
const simple = (title: string, columns: Report['columns'], sql: string, note?: string) => async (...args: Args): Promise<Report> => ({ title, columns, rows: await many(sql, args), note })

const salesColumns = [c('orders', 'Orders'), c('gross', 'Gross', true), c('discount', 'Discount', true), c('tax', 'Tax', true), c('total', 'Total', true)]
const salesSums = `count(*) as orders, sum(b.subtotal + b.service_charge + b.delivery_charge) as gross, sum(b.discount) as discount, sum(b.tax) as tax, sum(b.total) as total`
const salesBy = (title: string, label: string, expr: string) => simple(title, [c('label', label), ...salesColumns], `select ${expr} as label, ${salesSums} from ${SOLD} group by 1 order by 1`)

export async function totals(branch: string, from: string, to: string) {
  const args = [branch, from, to]
  const sales = await one(
    `select count(*) as orders, coalesce(sum(b.subtotal + b.service_charge + b.delivery_charge), 0) as gross, coalesce(sum(b.discount), 0) as discount, coalesce(sum(b.tax), 0) as tax,
            coalesce(sum(b.taxable), 0) as taxable, coalesce(sum(b.round_off), 0) as round_off, coalesce(sum(b.total), 0) as total from ${SOLD}`, args)
  const { refunds, refund_tax: refundTax } = await one(
    `select coalesce(sum(r.amount), 0) as refunds, coalesce(sum(r.amount * case when b.total > 0 then b.tax / b.total else 0 end), 0) as refund_tax
       from coterie.refunds r join coterie.dine_bills b on b.id = r.bill_id where r.branch_id = $1 and r.status <> 'failed' and ${inDays('r.created_at')}`, args)
  const { cogs, costed, sold } = await one(
    `select coalesce(sum(i.quantity * i.unit_cost), 0) as cogs, count(i.unit_cost) as costed, count(*) as sold from ${ITEMS}`, args)
  const { wastage } = await one(`select coalesce(-sum(quantity * unit_cost), 0) as wastage from coterie.stock_movements where branch_id = $1 and type in ('damaged', 'wastage', 'expired') and ${inDays('created_at')}`, args)
  const { expenses } = await one(`select coalesce(sum(amount), 0) as expenses from coterie.expenses where branch_id = $1 and status = 'approved' and spent_on between $2 and $3`, args)
  const { parties } = await one(`select coalesce(sum(amount), 0) as parties from coterie.party_payments where branch_id = $1 and ${inDays('created_at')}`, args)
  // Tax belongs to the government, so it is not revenue
  const net = round2(sales.taxable + sales.round_off - (refunds - refundTax))
  const grossProfit = round2(net - cogs - wastage)
  return {
    ...sales, refunds: round2(refunds), net, cogs: round2(cogs), wastage: round2(wastage), grossProfit, expenses: round2(expenses), netProfit: round2(grossProfit - expenses),
    average: sales.orders ? round2(sales.total / sales.orders) : 0, parties: round2(parties),
    costKnown: sold ? Math.round(costed / sold * 100) : 100,
  }
}

const METHOD = `case p.method when 'cash' then 'Cash' when 'upi' then 'UPI' when 'card' then 'Card' when 'online' then 'Online (Razorpay)' else 'Swiggy / Zomato' end`

export const REPORTS: Record<string, { group: string; run: (...args: Args) => Promise<Report> }> = {
  daily: { group: 'Sales', run: salesBy('Sales by day', 'Day', `(b.paid_at at time zone 'Asia/Kolkata')::date::text`) },
  weekly: { group: 'Sales', run: salesBy('Sales by week', 'Week from', `date_trunc('week', b.paid_at at time zone 'Asia/Kolkata')::date::text`) },
  monthly: { group: 'Sales', run: salesBy('Sales by month', 'Month', `to_char(b.paid_at at time zone 'Asia/Kolkata', 'YYYY-MM')`) },
  yearly: { group: 'Sales', run: salesBy('Sales by year', 'Year', `to_char(b.paid_at at time zone 'Asia/Kolkata', 'YYYY')`) },
  hourly: { group: 'Sales', run: salesBy('Sales by hour', 'Hour', `to_char(b.paid_at at time zone 'Asia/Kolkata', 'HH24:00')`) },
  type: { group: 'Sales', run: salesBy('Sales by order type', 'Type', `initcap(replace(b.order_type, '_', ' '))`) },
  channel: { group: 'Sales', run: salesBy('Sales by channel', 'Channel', `case b.channel when 'qr' then 'QR' when 'pos' then 'POS' else initcap(b.channel) end`) },
  category: { group: 'Sales', run: simple('Sales by category', [c('label', 'Category'), c('quantity', 'Sold'), c('net', 'Net sales', true)],
    `select coalesce(nullif(i.category, ''), 'Other') as label, sum(i.quantity) as quantity, round(sum(${NET}), 2) as net from ${ITEMS} group by 1 order by net desc`) },
  items: { group: 'Dishes', run: simple('Dishes: sales and margin',
    [c('label', 'Dish'), c('category', 'Category'), c('quantity', 'Sold'), c('net', 'Net sales', true), c('cost', 'Food cost', true), c('margin', 'Margin', true), c('percent', 'Margin %')],
    `select i.name as label, max(i.category) as category, sum(i.quantity) as quantity, round(sum(${NET}), 2) as net, round(sum(i.quantity * i.unit_cost), 2) as cost,
            case when count(*) = count(i.unit_cost) then round(sum(${NET}) - sum(i.quantity * i.unit_cost), 2) end as margin,
            case when count(*) = count(i.unit_cost) and sum(${NET}) > 0 then round((1 - sum(i.quantity * i.unit_cost) / sum(${NET})) * 100, 1) end as percent
       from ${ITEMS} group by i.name order by quantity desc, net desc`, 'Food cost and margin are empty for dishes that were sold without a recipe.') },
  leastSelling: { group: 'Dishes', run: simple('Least selling dishes', [c('label', 'Dish'), c('category', 'Category'), c('quantity', 'Sold'), c('price', 'Price', true)],
    `select f.name as label, f.category, coalesce(s.sold, 0) as quantity, f.price from coterie.foods f left join (select i.food_id, sum(i.quantity) as sold from ${ITEMS} group by 1) s on s.food_id = f.id
      where (f.branch_id is null or f.branch_id = $1) order by quantity, f.name limit 50`) },
  categoryProfit: { group: 'Dishes', run: simple('Profit by category', [c('label', 'Category'), c('net', 'Net sales', true), c('cost', 'Food cost', true), c('profit', 'Profit', true)],
    `select coalesce(nullif(i.category, ''), 'Other') as label, round(sum(${NET}), 2) as net, round(coalesce(sum(i.quantity * i.unit_cost), 0), 2) as cost, round(sum(${NET}) - coalesce(sum(i.quantity * i.unit_cost), 0), 2) as profit
       from ${ITEMS} group by 1 order by profit desc`, 'Dishes without a recipe count with a food cost of zero.') },
  profit: { group: 'Money', run: async (...args) => {
    const t = await totals(...args)
    const rows = [['Gross sales', t.gross], ['Discounts', -t.discount], ['Refunds', -t.refunds], ['Tax collected', t.tax], ['Net revenue (without tax)', t.net], ['Cost of goods sold', -t.cogs],
      ['Wastage', -t.wastage], ['Gross profit', t.grossProfit], ['Operating expenses', -t.expenses], ['Net profit', t.netProfit], ['Party bookings received (not included above)', t.parties]]
    return { title: 'Profit and loss', columns: [c('label', ''), c('amount', 'Amount', true)], rows: rows.map(([label, amount]) => ({ label, amount })),
      note: t.costKnown < 100 ? `Only ${t.costKnown}% of the sold dishes had a recipe, so the real food cost is higher.` : undefined }
  } },
  gst: { group: 'Money', run: simple('GST summary', [c('label', 'Rate %'), c('taxable', 'Taxable', true), c('cgst', 'CGST', true), c('sgst', 'SGST', true), c('tax', 'Total GST', true)],
    `select (t ->> 'rate')::numeric as label, sum((t ->> 'taxable')::numeric) as taxable, round(sum((t ->> 'tax')::numeric) / 2, 2) as cgst, round(sum((t ->> 'tax')::numeric) / 2, 2) as sgst, sum((t ->> 'tax')::numeric) as tax
       from (select b.tax_lines from ${SOLD}) x cross join lateral jsonb_array_elements(x.tax_lines) t group by 1 order by 1`, 'Refunds are not taken off here. Show this report to your accountant before filing.') },
  payments: { group: 'Money', run: simple('Payments by method', [c('label', 'Method'), c('count', 'Payments'), c('received', 'Received', true), c('tips', 'Tips', true), c('refunds', 'Refunds', true), c('net', 'Net', true)],
    `select label, sum(n) as count, sum(got) as received, sum(tips) as tips, sum(back) as refunds, sum(got + tips - back) as net from (
        select ${METHOD} as label, count(*) as n, sum(p.amount) as got, sum(p.tip) as tips, 0 as back from coterie.dine_payments p where p.branch_id = $1 and p.status = 'paid' and ${inDays('p.paid_at')} group by 1
        union all select ${METHOD}, 0, 0, 0, sum(p.amount) from coterie.refunds p where p.branch_id = $1 and p.status <> 'failed' and ${inDays('p.created_at')} group by 1) x group by label order by received desc`) },
  reconciliation: { group: 'Money', run: simple('Bills that do not match their payments', [c('label', 'Order'), c('day', 'Paid on'), c('total', 'Bill', true), c('paid', 'Paid', true), c('refunded', 'Refunded', true), c('difference', 'Difference', true)],
    `select b.order_number as label, (b.paid_at at time zone 'Asia/Kolkata')::date::text as day, b.total, x.paid, x.refunded, x.paid - x.refunded - b.total as difference from coterie.dine_bills b
       cross join lateral (select coalesce((select sum(amount) from coterie.dine_payments where bill_id = b.id and status = 'paid'), 0) as paid,
                                  coalesce((select sum(amount) from coterie.refunds where bill_id = b.id and status <> 'failed'), 0) as refunded) x
      where b.branch_id = $1 and b.status = 'paid' and ${paidDay} and x.paid - x.refunded <> b.total order by b.paid_at`, 'An empty list means every bill matches. Refunded bills appear here with what was given back.') },
  invoices: { group: 'Money', run: simple('Invoices (for Tally)',
    [c('invoice', 'Invoice'), c('day', 'Date'), c('customer', 'Customer'), c('taxable', 'Taxable', true), c('cgst', 'CGST', true), c('sgst', 'SGST', true), c('roundOff', 'Round off', true), c('total', 'Total', true), c('methods', 'Paid by')],
    `select b.invoice_number as invoice, (b.invoiced_at at time zone 'Asia/Kolkata')::date::text as day, coalesce(nullif(b.customer_name, ''), 'Cash sale') as customer, b.taxable, round(b.tax / 2, 2) as cgst, b.tax - round(b.tax / 2, 2) as sgst,
            b.round_off as "roundOff", b.total, (select string_agg(distinct p.method, ', ') from coterie.dine_payments p where p.bill_id = b.id and p.status = 'paid') as methods
       from coterie.dine_bills b where b.branch_id = $1 and b.invoice_number is not null and ${inDays('b.invoiced_at')} order by b.invoiced_at`) },
  expenses: { group: 'Money', run: simple('Expenses by category', [c('label', 'Category'), c('count', 'Entries'), c('amount', 'Amount', true)],
    `select category as label, count(*), sum(amount) as amount from coterie.expenses where branch_id = $1 and status = 'approved' and spent_on between $2 and $3 group by 1 order by amount desc`) },
  stock: { group: 'Stock', run: async (branch) => ({ title: 'Stock and its value today', columns: [c('label', 'Ingredient'), c('category', 'Category'), c('stock', 'In stock'), c('unit', 'Unit'), c('cost', 'Cost per unit'), c('value', 'Value', true)],
    rows: await many(`select name as label, category, current_stock as stock, unit, round(unit_cost, 4) as cost, round(current_stock * unit_cost, 2) as value from coterie.inventory_items where branch_id = $1 and is_active order by value desc`, [branch]) }) },
  consumption: { group: 'Stock', run: simple('Ingredients used', [c('label', 'Ingredient'), c('used', 'Used by dishes'), c('lost', 'Wasted'), c('unit', 'Unit'), c('cost', 'Cost', true)],
    `select i.name as label, -sum(m.quantity) filter (where m.type in ('sale', 'sale_reversal')) as used, -sum(m.quantity) filter (where m.type in ('damaged', 'wastage', 'expired')) as lost, i.unit, round(-sum(m.quantity * m.unit_cost), 2) as cost
       from coterie.stock_movements m join coterie.inventory_items i on i.id = m.item_id where m.branch_id = $1 and m.type in ('sale', 'sale_reversal', 'damaged', 'wastage', 'expired') and ${inDays('m.created_at')} group by i.id order by cost desc`) },
  wastage: { group: 'Stock', run: simple('Wastage, damaged and expired', [c('day', 'Day'), c('label', 'Ingredient'), c('type', 'Kind'), c('quantity', 'Quantity'), c('unit', 'Unit'), c('reason', 'Reason'), c('cost', 'Cost', true)],
    `select (m.created_at at time zone 'Asia/Kolkata')::date::text as day, i.name as label, m.type, -m.quantity as quantity, i.unit, m.reason, round(-m.quantity * m.unit_cost, 2) as cost from coterie.stock_movements m join coterie.inventory_items i on i.id = m.item_id
      where m.branch_id = $1 and m.type in ('damaged', 'wastage', 'expired') and ${inDays('m.created_at')} order by m.id`) },
  purchases: { group: 'Stock', run: simple('Purchases by supplier', [c('label', 'Supplier'), c('orders', 'Orders'), c('total', 'Total', true)],
    `select s.name as label, count(*) as orders, sum(o.total) as total from coterie.purchase_orders o join coterie.suppliers s on s.id = o.supplier_id where o.branch_id = $1 and o.status not in ('draft', 'cancelled') and ${inDays('o.created_at')} group by s.id order by total desc`) },
  kitchen: { group: 'Operations', run: simple('Kitchen speed by station', [c('label', 'Station'), c('dishes', 'Dishes'), c('minutes', 'Average minutes'), c('late', 'Late'), c('latePercent', 'Late %')],
    `select coalesce(s.name, 'No station') as label, count(*) as dishes, round(avg(extract(epoch from i.ready_at - i.created_at) / 60), 1) as minutes, count(*) filter (where i.ready_at > i.created_at + make_interval(mins => i.prep_mins)) as late,
            round(100.0 * count(*) filter (where i.ready_at > i.created_at + make_interval(mins => i.prep_mins)) / count(*), 1) as "latePercent"
       from coterie.order_items i left join coterie.kitchen_stations s on s.id = i.station_id where i.branch_id = $1 and i.ready_at is not null and i.status <> 'Cancelled' and ${inDays('i.created_at')} group by 1 order by dishes desc`) },
  tables: { group: 'Operations', run: simple('Tables: turnover and stay', [c('label', 'Table'), c('visits', 'Visits'), c('perDay', 'Visits per day'), c('minutes', 'Average stay (min)'), c('sales', 'Sales', true)],
    `select b.table_number as label, count(*) as visits, round(count(*)::numeric / ($3::date - $2::date + 1), 1) as "perDay", round(avg(extract(epoch from b.paid_at - b.created_at) / 60)) as minutes, sum(b.total) as sales
       from ${SOLD} and b.order_type = 'dine_in' group by 1 order by sales desc`) },
  reservations: { group: 'Operations', run: simple('Reservations', [c('label', 'Status'), c('count', 'Bookings'), c('percent', 'Part %')],
    `select status as label, count(*), round(100.0 * count(*) / sum(count(*)) over (), 1) as percent from coterie.bookings where branch_id = $1 and ${inDays('starts_at')} group by 1 order by count desc`) },
  delivery: { group: 'Operations', run: simple('Deliveries by rider', [c('label', 'Rider'), c('orders', 'Delivered'), c('minutes', 'Average minutes on the way'), c('total', 'Order value', true)],
    `select coalesce(e.name, 'Not assigned') as label, count(*) as orders, round(avg(extract(epoch from b.delivered_at - b.picked_up_at) / 60), 1) as minutes, sum(b.total) as total from coterie.dine_bills b left join coterie.employees e on e.id = b.delivery_staff_id
      where b.branch_id = $1 and b.delivered_at is not null and ${inDays('b.delivered_at')} group by 1 order by orders desc`) },
  staff: { group: 'Operations', run: simple('Sales by waiter', [c('label', 'Name'), c('orders', 'Orders'), c('total', 'Sales', true)],
    `select coalesce(e.name, 'No waiter') as label, count(*) as orders, sum(b.total) as total from coterie.dine_bills b left join coterie.employees e on e.id = b.waiter_id where b.branch_id = $1 and b.status = 'paid' and ${paidDay} group by 1 order by total desc`) },
  cancellations: { group: 'Operations', run: simple('Cancelled dishes', [c('day', 'Day'), c('order', 'Order'), c('label', 'Dish'), c('quantity', 'Quantity'), c('value', 'Value', true), c('reason', 'Reason'), c('by', 'By')],
    `select (i.created_at at time zone 'Asia/Kolkata')::date::text as day, b.order_number as "order", i.name as label, i.quantity, i.quantity * i.unit_price as value, i.cancel_reason as reason, i.cancelled_by as by from coterie.order_items i
       join coterie.dine_bills b on b.id = i.bill_id where i.branch_id = $1 and i.status = 'Cancelled' and ${inDays('i.created_at')} order by i.created_at`) },
  satisfaction: { group: 'Operations', run: simple('Customer ratings', [c('label', 'Stars'), c('count', 'Ratings'), c('food', 'Food (average)'), c('service', 'Service (average)')],
    `select rating as label, count(*), round(avg(food_rating), 1) as food, round(avg(service_rating), 1) as service from coterie.feedback where branch_id = $1 and ${inDays('created_at')} group by 1 order by 1 desc`) },
}
