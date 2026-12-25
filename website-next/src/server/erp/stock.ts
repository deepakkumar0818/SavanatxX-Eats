import { query } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import { many, one } from './http.ts'
import { getSettings } from './settings.ts'

export type MoveType = 'opening' | 'purchase' | 'stock_in' | 'stock_out' | 'adjustment' | 'transfer' | 'return' | 'damaged' | 'wastage'
  | 'expired' | 'count' | 'sale' | 'sale_reversal'
const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000

/**
 * The only way stock ever changes: the balance, the batches and the ledger together.
 * Taking away uses the batch that expires first. Returns the cost of what moved.
 */
export async function moveStock(move: {
  itemId: string; type: MoveType; quantity: number; reason: string; refType?: string; refId?: string; staffName?: string
  unitCost?: number; batchNo?: string; expiry?: string | null; locationId?: string | null; batchId?: string | null
}): Promise<number> {
  const quantity = round3(move.quantity)
  if (!quantity) return 0
  const item = await one('select * from coterie.inventory_items where id = $1 for update', [move.itemId])
  if (!item) throw new UserError('Ingredient not found')
  const balance = round3(item.current_stock + quantity)
  if (quantity < 0 && balance < 0 && !(await getSettings(item.branch_id)).stock.allowNegative) {
    throw new UserError(`Not enough ${item.name}: ${item.current_stock} ${item.unit} in stock, ${-quantity} ${item.unit} needed.`)
  }

  const log = (qty: number, after: number, cost: number, batch: string | null, location: string | null) => query(
    `insert into coterie.stock_movements (branch_id, item_id, type, quantity, balance_after, unit_cost, batch_id, location_id, reason, ref_type, ref_id, staff_name)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [item.branch_id, item.id, move.type, qty, after, cost, batch, location, move.reason, move.refType ?? '', move.refId ?? '', move.staffName ?? ''])

  let cost = move.unitCost ?? item.unit_cost
  if (quantity > 0) {
    const location = move.locationId || item.location_id
    const { rows: [batch] } = await query(
      `insert into coterie.stock_batches (branch_id, item_id, location_id, batch_no, expiry_date, quantity, unit_cost) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [item.branch_id, item.id, location, move.batchNo ?? '', move.expiry || null, quantity, cost])
    await log(quantity, balance, cost, batch.id, location)
    // Average cost of everything in stock
    const before = Math.max(item.current_stock, 0)
    const average = before + quantity > 0 ? (before * item.unit_cost + quantity * cost) / (before + quantity) : cost
    await query('update coterie.inventory_items set current_stock = $2, unit_cost = $3 where id = $1', [item.id, balance, average])
    return quantity * cost
  }

  const batches = await many(
    `select * from coterie.stock_batches where item_id = $1 and quantity > 0 and ($2::text is null or id = $2)
      order by expiry_date nulls last, received_at for update`, [item.id, move.batchId ?? null])
  let left = -quantity
  if (move.batchId && left > round3(batches.reduce((s, b) => s + b.quantity, 0))) throw new UserError(`This batch of ${item.name} has less than that.`)
  const taken: { id: string | null; location: string | null; qty: number }[] = []
  for (const batch of batches) {
    if (left <= 0) break
    const qty = Math.min(left, batch.quantity)
    await query('update coterie.stock_batches set quantity = quantity - $2 where id = $1', [batch.id, qty])
    taken.push({ id: batch.id, location: batch.location_id, qty })
    left = round3(left - qty)
  }
  if (left > 0) taken.push({ id: null, location: null, qty: left })
  cost = item.unit_cost
  if (move.type === 'sale' || move.type === 'sale_reversal' || taken.length === 1) {
    await log(quantity, balance, cost, taken.length === 1 ? taken[0].id : null, taken[0].location)
  } else {
    let after = item.current_stock
    for (const t of taken) { after = round3(after - t.qty); await log(-t.qty, after, cost, t.id, t.location) }
  }
  await query('update coterie.inventory_items set current_stock = $2 where id = $1', [item.id, balance])
  return -quantity * cost
}

/** The recipe in use for a dish, with what one portion needs. */
export const recipeOf = (foodId: string, branchId: string) => many(
  `select i.item_id, i.quantity / r.portions as quantity, n.name, n.unit, n.unit_cost
     from coterie.recipes r join coterie.recipe_ingredients i on i.recipe_id = r.id join coterie.inventory_items n on n.id = i.item_id
    where r.food_id = $1 and r.branch_id = $2 and r.is_active order by i.item_id`, [foodId, branchId])

/** Takes the ingredients of one ordered dish out of stock. A second call for the same dish does nothing. */
export async function useIngredients(item: any) {
  const { rowCount } = await query('update coterie.order_items set stock_used_at = clock_timestamp() where id = $1 and stock_used_at is null', [item.id])
  if (!rowCount || !item.food_id) return
  const recipe = await recipeOf(item.food_id, item.branch_id)
  let cost = 0
  for (const part of recipe) {
    cost += await moveStock({
      itemId: part.item_id, type: 'sale', quantity: -part.quantity * item.quantity, reason: `${item.quantity} × ${item.name}`,
      refType: 'order_item', refId: item.id,
    })
  }
  if (recipe.length) await query('update coterie.order_items set unit_cost = $2 where id = $1', [item.id, cost / item.quantity])
}

/** Puts back exactly what this dish took, at most once. */
export async function returnIngredients(item: any, staffName = '') {
  const used = await many(`select item_id, -quantity as quantity, unit_cost from coterie.stock_movements m where ref_id = $1 and type = 'sale'
      and not exists (select 1 from coterie.stock_movements r where r.ref_id = $1 and r.item_id = m.item_id and r.type = 'sale_reversal')
      order by item_id`, [item.id])
  for (const u of used) {
    await moveStock({ itemId: u.item_id, type: 'sale_reversal', quantity: u.quantity, unitCost: u.unit_cost, reason: `Cancelled: ${item.name}`,
      refType: 'order_item', refId: item.id, staffName })
  }
  if (used.length) await query('update coterie.order_items set unit_cost = 0 where id = $1', [item.id])
  return used.length
}
