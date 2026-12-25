import { query, withTransaction } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import { many } from './http.ts'
import { closeIfSettled, event, lockBill, moneyOf, refreshBill, setItemStatus, takePayments } from './orders.ts'
import { round2 } from './money.ts'

type Step = 'Food Processing' | 'Out for delivery' | 'Delivered'

/** Moves a delivery on: with the rider, then handed over. Cash that is still due is taken at the door. */
export const moveDelivery = (billId: string, step: Step, who: { id: string; name: string } | null, cashMethod: 'cash' | 'upi' = 'cash') =>
  withTransaction(async () => {
    let bill = await lockBill(billId)
    if (bill.order_type !== 'delivery') throw new UserError('This is not a delivery order.')
    if (['Cancelled', 'Refunded'].includes(bill.stage)) throw new UserError('This order was cancelled')
    if (step === 'Food Processing') {
      if (bill.delivered_at) throw new UserError('This order is already delivered.')
      await query('update coterie.dine_bills set picked_up_at = null where id = $1', [billId])
      return refreshBill(billId)
    }
    const items = await many(`select * from coterie.order_items where bill_id = $1 and status not in ('Served', 'Cancelled')`, [billId])
    if (items.length) bill = await setItemStatus(bill, items, 'Served', who)
    await query(
      `update coterie.dine_bills set picked_up_at = coalesce(picked_up_at, clock_timestamp()),
          delivered_at = case when $2 then coalesce(delivered_at, clock_timestamp()) end where id = $1`, [billId, step === 'Delivered'])
    await event(bill, step, '', who)
    bill = await refreshBill(billId)
    if (step === 'Delivered' && bill.status === 'open') {
      const { paid, refunded } = await moneyOf(billId)
      const due = round2(bill.total - paid + refunded)
      bill = due > 0 ? await takePayments(billId, [{ method: cashMethod, amount: due }], who) : await closeIfSettled(bill)
    }
    if (bill.web_order_id) {
      await query('update coterie.orders set status = $2, payment = payment or $3 where id = $1', [bill.web_order_id, step, bill.status === 'paid'])
    }
    return bill
  })
