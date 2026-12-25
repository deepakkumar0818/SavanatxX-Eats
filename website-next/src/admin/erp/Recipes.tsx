'use client'

import { useState } from 'react'
import { post, useLoad, type Row } from './api'
import { amountOf, day, money, num } from './format'
import { Dialog, Empty, Fields, List, Loaded, Page, Table, useAct, useAll, useMe, useVersion } from './ui'

function Editor({ dish, recipe, ingredients, onSaved, onClose }: { dish: Row; recipe: Row | null; ingredients: Row[]; onSaved: () => void; onClose: () => void }) {
  const items = useAll('/ingredients').rows.filter((i) => i.isActive)
  const [v, setV] = useState<Row>({ portions: recipe?.portions ?? 1, prepMins: recipe?.prepMins ?? dish.prepMins, instructions: recipe?.instructions ?? '' })
  const [lines, setLines] = useState<Row[]>(ingredients.length ? ingredients.map((i) => ({ itemId: i.itemId, quantity: i.quantity })) : [{ itemId: '', quantity: '' }])
  const [error, setError] = useState('')
  const { busy, act } = useAct()
  const costOf = (l: Row) => (Number(l.quantity) || 0) * (items.find((i) => i.id === l.itemId)?.unitCost ?? 0)
  const cost = lines.reduce((s, l) => s + costOf(l), 0) / (Number(v.portions) || 1)
  const set = (n: number, more: Row) => setLines(lines.map((l, i) => (i === n ? { ...l, ...more } : l)))
  return (
    <form onSubmit={(e) => { e.preventDefault(); setError(''); act(async () => { try { await post('/recipes', { ...v, foodId: dish.id, ingredients: lines.filter((l) => l.itemId) }) } catch (x: any) { setError(x.message); return } onSaved() }) }}>
      <Fields value={v} onChange={setV} fields={[{ name: 'portions', label: 'This makes (portions)', type: 'number', min: 1, step: '1', required: true }, { name: 'prepMins', label: 'Cooking time (minutes)', type: 'number', min: 1, step: '1' }]} />
      <h3>Ingredients for {v.portions || 1} portion{Number(v.portions) === 1 ? '' : 's'}</h3>
      {items.length === 0 && <p>Add ingredients under Stock first.</p>}
      <div className='erp-lines'>
        {lines.map((l, i) => {
          const item = items.find((x) => x.id === l.itemId)
          return (
            <div className='erp-line' key={i}>
              <select aria-label={`Ingredient ${i + 1}`} value={l.itemId} onChange={(e) => set(i, { itemId: e.target.value })}><option value=''>Choose…</option>{items.map((x) => <option key={x.id} value={x.id} disabled={lines.some((o) => o !== l && o.itemId === x.id)}>{x.name}</option>)}</select>
              <input type='number' min='0.001' step='any' aria-label={`Amount ${i + 1}`} required={Boolean(l.itemId)} value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
              <span style={{ minWidth: 120 }}>{item?.unit ?? ''} · {money(Math.round(costOf(l) * 100) / 100)}</span>
              <button type='button' className='btn btn-secondary small' aria-label={`Remove ingredient ${i + 1}`} onClick={() => setLines(lines.filter((_, n) => n !== i))}>✕</button>
            </div>
          )
        })}
      </div>
      <button type='button' className='btn btn-secondary small' style={{ margin: '10px 0' }} onClick={() => setLines([...lines, { itemId: '', quantity: '' }])}>Add ingredient</button>
      <Fields value={v} onChange={setV} fields={[{ name: 'instructions', label: 'How to cook it', type: 'area' }]} />
      <p style={{ marginTop: 12 }}>One portion costs <b>{money(Math.round(cost * 100) / 100)}</b>{dish.price > 0 && <>, {num(Math.round(cost / dish.price * 1000) / 10)}% of the price {money(dish.price)}</>}.</p>
      {error && <p className='erp-problem' role='alert'>{error}</p>}
      <footer><button type='button' className='btn btn-secondary' onClick={onClose}>Cancel</button><button className='btn btn-primary' disabled={busy || !lines.some((l) => l.itemId)}>{recipe ? `Save as version ${recipe.version + 1}` : 'Save recipe'}</button></footer>
    </form>
  )
}

export default function Recipes() {
  const { can } = useMe()
  const [missing, setMissing] = useState(false)
  const [open, setOpen] = useState<Row | null>(null)
  const [editing, setEditing] = useState(false)
  const { version, changed } = useVersion()
  const loaded = useLoad(open ? `/recipes/details?foodId=${open.id}` : '')
  const show = (row: Row) => { setEditing(false); setOpen(row) }
  return (
    <Page title='Recipes and food cost'>
      <List path='/recipes' version={version} params={{ missing: missing ? 'yes' : '' }} search='Dish or category' empty='Every dish has a recipe.' onOpen={show} filters={<label className='erp-field check'><input type='checkbox' checked={missing} onChange={(e) => setMissing(e.target.checked)} />Only dishes without a recipe</label>}
        columns={[{ label: 'Dish', show: (r) => <>{r.name}<small>{r.category}</small></> }, { label: 'Recipe', show: (r) => (r.recipeId ? `Version ${r.version}` : 'Missing') }, { label: 'Price', right: true, show: (r) => money(r.price) }, { label: 'Food cost', right: true, show: (r) => money(r.cost) }, { label: 'Cost %', right: true, show: (r) => (r.costPercent === null ? '–' : `${num(r.costPercent)}%`) }, { label: 'Margin', right: true, show: (r) => (r.cost === null ? '–' : money(Math.round((r.price - r.cost) * 100) / 100)) }]} />
      {open && (
        <Dialog wide title={open.name} onClose={() => setOpen(null)}>
          <Loaded from={loaded}>
            {({ dish, recipe, ingredients, versions }) => (editing ? <Editor dish={dish} recipe={recipe} ingredients={ingredients} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); loaded.refresh(); changed() }} /> : (
              <>
                {recipe ? <><p>For {recipe.portions} portion{recipe.portions === 1 ? '' : 's'}{recipe.prepMins && `, ${recipe.prepMins} minutes`}</p>
                  <Table keyOf={(i) => i.itemId} rows={ingredients} columns={[{ label: 'Ingredient', show: (i) => <b>{i.name}</b> }, { label: 'Amount', right: true, show: (i) => amountOf(i.quantity, i.unit) }, { label: 'Cost', right: true, show: (i) => money(i.cost) }]} />
                  {recipe.instructions && <><h3>How to cook it</h3><p style={{ whiteSpace: 'pre-wrap' }}>{recipe.instructions}</p></>}
                  {versions.length > 1 && <details style={{ marginTop: 14 }}><summary>Earlier versions</summary><Table rows={versions} columns={[{ label: 'Version', show: (x) => <b>{x.version}</b> }, { label: 'Saved', show: (x) => <span>{day(x.createdAt)}<small>{x.by}</small></span> }, { label: 'Ingredients', show: (x) => <span>{x.ingredients} (for {x.portions})</span> }]} /></details>}</>
                  : <Empty>No recipe yet. Without one, stock is not taken out and the food cost is unknown.</Empty>}
                {can('recipes.manage') && <footer><button type='button' className='btn btn-primary' onClick={() => setEditing(true)}>{recipe ? 'Change recipe' : 'Write the recipe'}</button></footer>}
              </>
            ))}
          </Loaded>
        </Dialog>
      )}
    </Page>
  )
}
