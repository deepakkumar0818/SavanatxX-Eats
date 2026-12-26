'use client';

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import './List.css'
import { toast } from "react-toastify";
import axios from 'axios'
import DishFields, { emptyDetails } from '../../components/DishFields/DishFields'
import { photoProblem, smallPhoto } from '../../photo'
import { ask, Counters, Empty, Problem, Skeleton, Tabs } from '../../erp/ui'
import { DISH_CATEGORIES, categoryLabel, cleanCategory, isSameCategory, uniqueCategories } from '../../../utils/category'

const STATUSES = [['available', 'Available'], ['unavailable', 'Unavailable'], ['out_of_stock', 'Out of stock']]

const List = ({ url, search = '' }) => {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [searchTerm, setSearchTerm] = useState(search)
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedStatus, setSelectedStatus] = useState('All')

  // The dishes stay on screen while they are read again, so nobody loses their place
  const fetchList = async () => {
    setFailed(false)
    try {
      const response = await axios.get(`${url}/api/food/list?all=1`)
      if(response.data.success){
        setList(response.data.data)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      setFailed(true)
      toast.error("Failed to fetch items")
    }
    setLoading(false)
  }

  const [editing, setEditing] = useState(null)
  const [editError, setEditError] = useState('')
  const [saving, setSaving] = useState(false)
  const editDialog = useRef(null)

  const openEdit = (item) => {
    setEditError('')
    setEditing({
      ...emptyDetails,
      id: item._id,
      name: item.name,
      description: item.description,
      category: cleanCategory(item.category),
      image: item.image,
      photo: null,
      price: item.price,
      isVeg: item.isVeg,
      spice: item.spice || '',
      allergens: item.allergens || [],
      prepMins: item.prepMins ?? 15,
      stock: item.stock ?? '',
      savedStock: item.stock ?? '',
      taxRate: item.taxRate ?? '',
      stationId: item.stationId ?? '',
      branchId: item.branchId ?? '',
      options: item.options || [],
    })
    editDialog.current.showModal()
  }

  const saveEdit = async (e) => {
    e.preventDefault()
    // Stock may have changed through orders while this form was open, so only send it if edited
    const { savedStock, stock, image, photo, options, ...dish } = editing
    const body = new FormData()
    for (const [field, value] of Object.entries(dish)) body.append(field, value)
    body.append('options', JSON.stringify(options))
    if (String(stock) !== String(savedStock)) body.append('stock', stock)
    if (photo) body.append('image', photo)
    setSaving(true)
    try {
      const response = await axios.post(`${url}/api/food/update`, body)
      if (!response.data.success) return setEditError(response.data.message)
      toast.success(response.data.message)
      editDialog.current.close()
      fetchList()
    } catch (error) {
      setEditError('Not saved. Check the connection.')
    } finally {
      setSaving(false)
    }
  }

  const choosePhoto = (e) => {
    const photo = e.target.files[0]
    if (!photo) return
    const problem = photoProblem(photo)
    setEditError(problem)
    if (problem) e.target.value = ''
    else setEditing({ ...editing, photo, image: URL.createObjectURL(photo) })
  }

  const deleteFood = async (id, name) => {
    if (!(await ask({ title: `Delete ${name}?`, text: 'To hide it for a while, choose Unavailable instead.', yes: 'Delete', danger: true }))) return;

    try {
      const response = await axios.post(`${url}/api/food/remove`, { id });
      if (response.data.success) {
        toast.success(response.data.message);
        fetchList();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error("Failed to delete food item.");
    }
  };

  const updateStatus = async (id, status) => {
    try {
      const response = await axios.post(`${url}/api/food/status`, { id, status });
      if (response.data.success) {
        toast.success(`Item marked as ${status.replace('_', ' ')}`);
        fetchList();
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error("Failed to update status");
    }
  };

  useEffect(() => {
    fetchList()
  }, [])

  // Get unique categories
  const categories = ['All', ...uniqueCategories(list)]

  // Get status counts
  const statusCounts = {
    available: list.filter(item => item.status === 'available' || !item.status).length,
    unavailable: list.filter(item => item.status === 'unavailable').length,
    out_of_stock: list.filter(item => item.status === 'out_of_stock').length
  }

  // Filter items
  const filteredList = list.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = selectedCategory === 'All' || isSameCategory(item.category, selectedCategory)
    const itemStatus = item.status || 'available'
    const matchesStatus = selectedStatus === 'All' || itemStatus === selectedStatus
    return matchesSearch && matchesCategory && matchesStatus
  })

  return (
    <div className="list-page">
      <div className="page-header">
        <div className="header-left">
          <h1>Menu Items</h1>
          <p>Manage your restaurant menu</p>
        </div>
        <div className="erp-actions">
          <button type="button" className="btn btn-secondary" onClick={fetchList}>Refresh</button>
          <Link className="btn btn-primary" href="/admin/add">Add a dish</Link>
        </div>
      </div>

      <Counters value={selectedStatus} onChange={setSelectedStatus} items={[
        ['All', 'All dishes', list.length], ['available', 'Available', statusCounts.available, 'good'],
        ['unavailable', 'Unavailable', statusCounts.unavailable, 'warn'], ['out_of_stock', 'Out of stock', statusCounts.out_of_stock, 'bad'],
      ]} />

      <div className="list-filters">
        <input type="search" aria-label="Search dishes" placeholder="Search dishes" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        <Tabs tabs={categories.map((name) => [name, categoryLabel(name)])} value={selectedCategory} onChange={setSelectedCategory} />
      </div>

      {loading ? <Skeleton /> : failed && list.length === 0 ? <Problem text="The dishes could not be loaded. Check the connection." retry={fetchList} />
        : filteredList.length === 0 ? <Empty>{list.length ? 'No dish fits this search or filter.' : 'No dishes yet. Add your first one.'}</Empty> : (
        <div className="items-grid">
          {filteredList.map((item) => {
            const status = item.status || 'available'
            return (
              <article key={item._id} className={`item-card ${status}`}>
                <div className="item-image">
                  <img src={smallPhoto(item.image)} alt="" loading="lazy" decoding="async" />
                  <span className="item-category">{categoryLabel(item.category)}</span>
                </div>
                <div className="item-details">
                  <h3>{typeof item.isVeg === 'boolean' && <i className={item.isVeg ? 'veg' : 'nonveg'} role="img" aria-label={item.isVeg ? 'Veg' : 'Non-veg'} />}{item.name}</h3>
                  <p className="item-description">{item.description}</p>
                  <div className="item-facts"><b>₹{item.price}</b>{item.stock !== null && item.stock !== undefined && <span className={item.stock <= 5 ? 'low' : ''}>{item.stock} left</span>}</div>
                  <select className={`item-status ${status}`} aria-label={`Status of ${item.name}`} value={status} onChange={(e) => updateStatus(item._id, e.target.value)}>
                    {STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <div className="item-buttons">
                    <button type="button" className="edit-btn" onClick={() => openEdit(item)}>Edit</button>
                    <button type="button" className="delete-btn" aria-label={`Delete ${item.name}`} onClick={() => deleteFood(item._id, item.name)}>Delete</button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <dialog ref={editDialog} className="edit-dialog" onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={saveEdit}>
            <div className="edit-head"><h2>Edit dish</h2><button type="button" className="erp-close" aria-label="Close" onClick={() => editDialog.current.close()}>✕</button></div>
            <label>Name
              <input value={editing.name} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </label>
            <label>Description
              <textarea rows="3" value={editing.description} required onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </label>
            <div className="edit-photo">
              <img src={smallPhoto(editing.image, 200)} alt="" />
              <label>Change photo (up to 4 MB)
                <input type="file" accept="image/*" onChange={choosePhoto} />
              </label>
            </div>
            <label>Category
              <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                {[...new Set([...DISH_CATEGORIES, editing.category])].map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label>Price (₹)
              <input type="number" min="0" step="any" value={editing.price} required onChange={(e) => setEditing({ ...editing, price: e.target.value })} />
            </label>
            <DishFields value={editing} onChange={setEditing} />
            {editError && <p className="edit-error" role="alert">{editError}</p>}
            <div className="edit-actions">
              <button type="button" className="btn btn-secondary" onClick={() => editDialog.current.close()}>Close</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  )
}

export default List
