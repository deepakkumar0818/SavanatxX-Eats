import './DishFields.css'

const ALLERGENS = ['Dairy', 'Gluten', 'Eggs', 'Nuts', 'Soy', 'Fish', 'Shellfish', 'Sesame']

export const emptyDetails = { isVeg: '', spice: '', allergens: [], prepMins: 15, stock: '' }

/** Fields shown to guests on the QR menu. Used by both the add and the edit forms. */
const DishFields = ({ value, onChange }) => {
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
