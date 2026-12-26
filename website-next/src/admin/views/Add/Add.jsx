'use client';

import "./Add.css";
import { useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import DishFields, { emptyDetails } from "../../components/DishFields/DishFields";
import { photoProblem } from "../../photo";
import { DISH_CATEGORIES } from "../../../utils/category";

const EMPTY = { name: "", description: "", category: "Salad", price: "", status: "available" };

const Add = ({url}) => {
  const [image, setImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [data, setData] = useState(EMPTY);

  const photoField = useRef(null);
  const [details, setDetails] = useState(emptyDetails);

  const handleSubmit = (e) => {
    const name = e.target.name;
    const value = e.target.value;
    setData((data) => ({ ...data, [name]: value }));
  };

  const OnSubmitHandler = async (e) => {
    e.preventDefault();
    if (!image) {
      toast.error("Please choose a photo of the dish.");
      photoField.current.scrollIntoView({ block: "center" });
      return;
    }
    setIsSubmitting(true);
    
    const form = new FormData();
    form.append("name", data.name);
    form.append("description", data.description);
    form.append("category", data.category);
    form.append("price", Number(data.price));
    form.append("status", data.status);
    form.append("image", image);
    form.append("isVeg", details.isVeg);
    form.append("spice", details.spice);
    form.append("allergens", details.allergens.join(","));
    form.append("prepMins", details.prepMins);
    form.append("stock", details.stock);
    form.append("taxRate", details.taxRate);
    form.append("stationId", details.stationId);
    form.append("branchId", details.branchId);
    form.append("options", JSON.stringify(details.options));

    try {
      const response = await axios.post(`${url}/api/food/add`, form);
      if (response.data.success) {
        setData(EMPTY);
        setImage(false);
        setDetails(emptyDetails);
        toast.success(response.data.message);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      toast.error("Failed to add item");
    }
    setIsSubmitting(false);
  };

  return (
    <div className="add-page">
      <div className="page-header">
        <div className="header-left">
          <h1>Add New Item</h1>
          <p>Add a new dish to your menu</p>
        </div>
      </div>

      <div className="add-form-card">
        <form onSubmit={OnSubmitHandler}>
          {/* Image Upload */}
          <div className="form-section">
            <h3>Product Image</h3>
            <div className="image-upload-area" ref={photoField}>
              <label htmlFor="image" className="upload-label">
                {image ? (
                  <img src={URL.createObjectURL(image)} alt="Preview" className="preview-img" />
                ) : (
                  <div className="upload-placeholder">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                      <circle cx="8.5" cy="8.5" r="1.5"/>
                      <polyline points="21 15 16 10 5 21"/>
                    </svg>
                    <span>Tap to add a photo</span>
                    <span className="upload-hint">PNG or JPG, up to 4 MB</span>
                  </div>
                )}
              </label>
              <input
                onChange={(e) => {
                  const file = e.target.files[0];
                  e.target.value = '';
                  if (!file) return;
                  const problem = photoProblem(file);
                  if (problem) {
                    setImage(false);
                    toast.error(problem);
                  } else setImage(file);
                }}
                type="file"
                id="image"
                className="sr"
                accept="image/*"
              />
              {image && (
                <button type="button" className="change-image-btn" onClick={() => setImage(false)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12"/>
                  </svg>
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Product Details */}
          <div className="form-section">
            <h3>Product Details</h3>
            <div className="form-grid">
              <div className="form-group full-width">
                <label>Product Name</label>
                <input
                  onChange={handleSubmit}
                  value={data.name}
                  type="text"
                  name="name"
                  placeholder="Enter product name"
                  required
                />
              </div>

              <div className="form-group full-width">
                <label>Description</label>
                <textarea
                  onChange={handleSubmit}
                  value={data.description}
                  name="description"
                  placeholder="Write a brief description about the dish..."
                  rows="4"
                  required
                ></textarea>
              </div>

              <div className="form-group">
                <label>Category</label>
                <select onChange={handleSubmit} name="category" value={data.category}>
                  {DISH_CATEGORIES.map((name) => <option key={name}>{name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Price (₹)</label>
                <input
                  onChange={handleSubmit}
                  value={data.price}
                  type="number"
                  name="price"
                  placeholder="Enter price"
                  required
                  min="0"
                  step="any"
                  inputMode="decimal"
                />
              </div>

              <div className="form-group">
                <label htmlFor="dish-status">On the menu</label>
                <select id="dish-status" onChange={handleSubmit} name="status" value={data.status}>
                  <option value="available">Available now</option>
                  <option value="unavailable">Unavailable, show it later</option>
                </select>
              </div>
            </div>
          </div>

          <div className="form-section">
            <h3>Table QR Menu</h3>
            <DishFields value={details} onChange={setDetails} />
          </div>

          {/* Submit Button */}
          <div className="form-actions">
            <button type="button" className="btn-cancel" onClick={() => {
              setData(EMPTY);
              setImage(false);
              setDetails(emptyDetails);
            }}>
              Clear Form
            </button>
            <button type="submit" className="btn-submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="spinner"></span>
                  Adding...
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                  Add Item
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Add;
