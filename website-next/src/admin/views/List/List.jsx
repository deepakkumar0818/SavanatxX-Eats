'use client';

import { useEffect, useRef, useState } from 'react'
import './List.css'
import { toast } from "react-toastify";
import axios from 'axios'
import DishFields, { emptyDetails } from '../../components/DishFields/DishFields'
import { photoProblem } from '../../photo'
import { DISH_CATEGORIES, categoryLabel, cleanCategory, isSameCategory, uniqueCategories } from '../../../utils/category'

const List = ({ url, search = '' }) => {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState(search)
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedStatus, setSelectedStatus] = useState('All')

  const fetchList = async () => {
    setLoading(true)
    try {
      const response = await axios.get(`${url}/api/food/list?all=1`)
      if(response.data.success){
        setList(response.data.data)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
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
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;
    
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

  // Status options
  const statusOptions = [
    { value: 'All', label: 'All Status' },
    { value: 'available', label: 'Available' },
    { value: 'unavailable', label: 'Unavailable' },
    { value: 'out_of_stock', label: 'Out of Stock' }
  ]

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
        <button className="btn-refresh" onClick={fetchList}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
          </svg>
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="list-stats">
        <div className="stat-card">
          <div className="stat-icon total">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
            </svg>
          </div>
          <div className="stat-info">
            <span className="stat-number">{list.length}</span>
            <span className="stat-label">Total Items</span>
          </div>
        </div>
        <div className="stat-card available">
          <div className="stat-icon available">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <div className="stat-info">
            <span className="stat-number">{statusCounts.available}</span>
            <span className="stat-label">Available</span>
          </div>
        </div>
        <div className="stat-card unavailable">
          <div className="stat-icon unavailable">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
            </svg>
          </div>
          <div className="stat-info">
            <span className="stat-number">{statusCounts.unavailable}</span>
            <span className="stat-label">Unavailable</span>
          </div>
        </div>
        <div className="stat-card out-of-stock">
          <div className="stat-icon out-of-stock">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <div className="stat-info">
            <span className="stat-number">{statusCounts.out_of_stock}</span>
            <span className="stat-label">Out of Stock</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="list-filters">
        <div className="search-box">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/>
            <path d="m21 21-4.35-4.35"/>
          </svg>
          <input 
            type="text" 
            placeholder="Search items..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="filter-groups">
          <div className="category-filter">
            <span className="filter-label">Category:</span>
            {categories.map((cat, idx) => (
              <button 
                key={idx}
                className={`filter-btn ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {categoryLabel(cat)}
              </button>
            ))}
          </div>
          <div className="status-filter">
            <span className="filter-label">Status:</span>
            {statusOptions.map((opt, idx) => (
              <button 
                key={idx}
                className={`filter-btn status-btn ${selectedStatus === opt.value ? 'active' : ''} ${opt.value !== 'All' ? opt.value : ''}`}
                onClick={() => setSelectedStatus(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Items Grid */}
      {loading ? (
        <div className="loading-state">
          <div className="spinner-large"></div>
          <p>Loading items...</p>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="empty-state">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <p>No items found</p>
          <span>Try adjusting your search or filter</span>
        </div>
      ) : (
        <div className="items-grid">
          {filteredList.map((item, index) => {
            const itemStatus = item.status || 'available';
            return (
              <div key={index} className={`item-card ${itemStatus !== 'available' ? 'inactive' : ''}`}>
                <div className="item-image">
                  <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
                  <span className="item-category">{categoryLabel(item.category)}</span>
                  <span className={`item-status-badge ${itemStatus}`}>
                    {itemStatus === 'available' && '✓ Available'}
                    {itemStatus === 'unavailable' && '✗ Unavailable'}
                    {itemStatus === 'out_of_stock' && '⚠ Out of Stock'}
                  </span>
                </div>
                <div className="item-details">
                  <h3>{item.name}</h3>
                  <p className="item-description">{item.description?.slice(0, 60)}...</p>
                  
                  {/* Status Controls */}
                  <div className="status-controls">
                    <span className="status-label">Status:</span>
                    <div className="status-buttons">
                      <button 
                        className={`status-toggle available ${itemStatus === 'available' ? 'active' : ''}`}
                        onClick={() => updateStatus(item._id, 'available')}
                        title="Mark as Available"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      </button>
                      <button 
                        className={`status-toggle unavailable ${itemStatus === 'unavailable' ? 'active' : ''}`}
                        onClick={() => updateStatus(item._id, 'unavailable')}
                        title="Mark as Unavailable"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <line x1="18" y1="6" x2="6" y2="18"/>
                          <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                      </button>
                      <button 
                        className={`status-toggle out_of_stock ${itemStatus === 'out_of_stock' ? 'active' : ''}`}
                        onClick={() => updateStatus(item._id, 'out_of_stock')}
                        title="Mark as Out of Stock"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <circle cx="12" cy="12" r="10"/>
                          <line x1="12" y1="8" x2="12" y2="12"/>
                          <line x1="12" y1="16" x2="12.01" y2="16"/>
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="item-footer">
                    <span className="item-price">₹{item.price}</span>
                    <button className="edit-btn" onClick={() => openEdit(item)}>Edit</button>
                    <button 
                      className="delete-btn"
                      onClick={() => deleteFood(item._id, item.name)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                      </svg>
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <dialog ref={editDialog} className="edit-dialog" onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={saveEdit}>
            <h2>Edit dish</h2>
            <label>Name
              <input value={editing.name} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </label>
            <label>Description
              <textarea rows="3" value={editing.description} required onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </label>
            <div className="edit-photo">
              <img src={editing.image} alt="" />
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
