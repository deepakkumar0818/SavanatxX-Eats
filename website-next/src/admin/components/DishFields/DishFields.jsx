import './DishFields.css'
import { useAll, useMe } from '../../erp/ui'

const ALLERGENS = ['Dairy', 'Gluten', 'Eggs', 'Nuts', 'Soy', 'Fish', 'Shellfish', 'Sesame']

export const emptyDetails = { isVeg: '', spice: '', allergens: [], prepMins: 15, stock: '', taxRate: '', stationId: '', branchId: '', options: [] }

/** Fields shown to guests on the QR menu. Used by both the add and the edit forms. */
const DishFields = ({ value, onChange }) => {
  const stations = useAll('/stations').rows.filter((s) => s.isActive)
  const { branches } = useMe()
  const setGroup = (n, change) => onChange({ ...value, options: value.options.map((g, i) => (i === n ? { ...g, ...change } : g)) })
  const setChoice = (n, c, change) => setGroup(n, { choices: value.options[n].choices.map((x, i) => (i === c ? { ...x, ...change } : x)) })
  const set = (field) => (e) => onChange({ ...value, [field]: e.target.value })
  const toggle = (name) =>
    onChange({
      ...value,
      allergens: value.allergens.includes(name)
        ? value.allergens.filter((a) => a !== name)
        : [...value.allergens, name],
    })

  return (
    <div className='dish-fields'>
      <label>Veg or non-veg
        <select value={String(value.isVeg)} required onChange={set('isVeg')}>
          <option value=''>Choose…</option>
          <option value='true'>Veg</option>
          <option value='false'>Non-veg</option>
        </select>
      </label>
      <label>Spice level
        <select value={value.spice} onChange={set('spice')}>
          <option value=''>Not shown</option>
          <option value='none'>Not spicy</option>
          <option value='mild'>Mild</option>
          <option value='medium'>Medium</option>
          <option value='hot'>Hot</option>
        </select>
      </label>
      <label>Ready in (minutes)
        <input type='number' min='1' max='180' required value={value.prepMins} onChange={set('prepMins')} />
      </label>
      <label>Portions in stock
        <input type='number' min='0' step='1' placeholder='Leave empty to not count' value={value.stock} onChange={set('stock')} />
      </label>
      <label>GST %
        <input type='number' min='0' max='100' step='any' placeholder='The usual rate' value={value.taxRate} onChange={set('taxRate')} />
      </label>
      <label>Kitchen station
        <select value={value.stationId} onChange={set('stationId')}>
          <option value=''>By category</option>
          {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {branches.length > 1 && (
        <label>On the menu of
          <select value={value.branchId} onChange={set('branchId')}>
            <option value=''>Every branch</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      )}
      <fieldset className='dish-options'>
        <legend>Sizes and extras</legend>
        {value.options.map((group, n) => (
          <div key={n} className='dish-group'>
            <div>
              <input aria-label='Name of the choice' required maxLength={40} placeholder='Size, extras …' value={group.name} onChange={(e) => setGroup(n, { name: e.target.value })} />
              <label><input type='checkbox' checked={group.required} onChange={(e) => setGroup(n, { required: e.target.checked })} /> Guest must choose</label>
              <label>Up to <input type='number' min='1' max='10' step='1' required aria-label='How many may be chosen' value={group.max} onChange={(e) => setGroup(n, { max: e.target.value })} /></label>
              <button type='button' className='btn btn-secondary' onClick={() => onChange({ ...value, options: value.options.filter((_, i) => i !== n) })}>Remove</button>
            </div>
            {group.choices.map((choice, c) => (
              <div key={c}>
                <input aria-label='Choice' required maxLength={40} placeholder='Half, Full, Extra cheese …' value={choice.name} onChange={(e) => setChoice(n, c, { name: e.target.value })} />
                <label>+ ₹ <input type='number' min='0' step='any' required aria-label={`Extra price of ${choice.name}`} value={choice.price} onChange={(e) => setChoice(n, c, { price: e.target.value })} /></label>
                <button type='button' className='btn btn-secondary' aria-label={`Remove ${choice.name || 'choice'}`} disabled={group.choices.length === 1} onClick={() => setGroup(n, { choices: group.choices.filter((_, i) => i !== c) })}>✕</button>
              </div>
            ))}
            <button type='button' className='btn btn-secondary' onClick={() => setGroup(n, { choices: [...group.choices, { name: '', price: 0 }] })}>Add a choice</button>
          </div>
        ))}
        <button type='button' className='btn btn-secondary' onClick={() => onChange({ ...value, options: [...value.options, { name: '', required: false, max: 1, choices: [{ name: '', price: 0 }] }] })}>Add sizes or extras</button>
        <small>Prices are added to the price of the dish. A dish where the guest must choose can be ordered at the table and by staff, not in the website cart.</small>
      </fieldset>
      <fieldset>
        <legend>Contains (allergens)</legend>
        {[...new Set([...ALLERGENS, ...value.allergens])].map((name) => (
          <label key={name}>
            <input type='checkbox' checked={value.allergens.includes(name)} onChange={() => toggle(name)} /> {name}
          </label>
        ))}
        <small>If nothing is ticked, guests are told to ask your staff.</small>
      </fieldset>
    </div>
  )
}

export default DishFields
