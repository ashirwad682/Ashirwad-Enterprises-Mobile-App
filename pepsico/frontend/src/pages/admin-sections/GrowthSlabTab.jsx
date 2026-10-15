import React, { useEffect, useState, useMemo, useRef } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';

const API_BASE = import.meta.env.VITE_API_BASE
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '')
  : (import.meta.env.PROD ? '' : 'http://localhost:5001')

export default function GrowthSlabTab({ adminKey, managerMode = false }) {
  const managerToken = localStorage.getItem('manager_token');
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [slabs, setSlabs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Product search states
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const [form, setForm] = useState({
    min_quantity: '',
    discount_type: 'percent',
    discount_value: '',
    start_date: '',
    end_date: ''
  });
  const [editingSlab, setEditingSlab] = useState(null);

  // Close product dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (managerMode && !managerToken) {
      setProducts([]);
      return;
    }

    if (!managerMode && !adminKey) {
      setProducts([]);
      return;
    }

    const headers = managerMode
      ? { 'x-manager-token': managerToken }
      : { 'x-admin-api-key': adminKey };
    const endpoint = managerMode ? '/api/manager/products' : '/api/products';

    axios.get(`${API_BASE}${endpoint}`, { headers })
      .then(res => setProducts(Array.isArray(res.data) ? res.data : []))
      .catch(() => setProducts([]));
  }, [adminKey, managerMode, managerToken]);

  useEffect(() => {
    if (selectedProduct) fetchSlabs(selectedProduct.id);
    else setSlabs([]);
  }, [selectedProduct]);

  function fetchSlabs(productId) {
    setLoading(true);
    setError('');
    setSuccess('');

    const headers = managerMode
      ? { 'x-manager-token': managerToken }
      : { 'x-admin-api-key': adminKey };
    const basePath = managerMode ? 'api/manager/products' : 'api/admin/products';

    axios.get(`${API_BASE}/${basePath}/${productId}/slabs`, { headers })
      .then(res => setSlabs(Array.isArray(res.data) ? res.data : []))
      .catch(() => setSlabs([]))
      .finally(() => setLoading(false));
  }

  function handleFormChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function validateForm() {
    if (!form.min_quantity || Number(form.min_quantity) < 1) return 'Min quantity must be at least 1';
    if (!form.discount_value || Number(form.discount_value) < 0) return 'Discount value must be 0 or more';
    if (form.discount_type === 'percent' && Number(form.discount_value) > 100) return 'Discount percentage cannot exceed 100%';
    if (!form.start_date) return 'Start date required';
    if (!form.end_date) return 'End date required';
    if (form.end_date < form.start_date) return 'End date cannot be before start date';
    return '';
  }

  function handleCreateOrUpdate(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!selectedProduct) return;
    const validation = validateForm();
    if (validation) {
      setError(validation);
      return;
    }
    setLoading(true);
    const method = editingSlab ? 'put' : 'post';
    const headers = managerMode
      ? { 'x-manager-token': managerToken }
      : { 'x-admin-api-key': adminKey };
    const basePath = managerMode ? 'api/manager/products' : 'api/admin/products';
    const url = editingSlab
      ? `/${basePath}/${selectedProduct.id}/slabs/${editingSlab.id}`
      : `/${basePath}/${selectedProduct.id}/slabs`;

    axios[method](`${API_BASE}${url}`, form, { headers })
      .then(() => {
        fetchSlabs(selectedProduct.id);
        setForm({ min_quantity: '', discount_type: 'percent', discount_value: '', start_date: '', end_date: '' });
        setEditingSlab(null);
        setSuccess(editingSlab ? 'Slab updated successfully!' : 'Slab added successfully!');
        setTimeout(() => setSuccess(''), 4000);
      })
      .catch(err => setError(err?.response?.data?.error || 'Failed to save slab configuration.'))
      .finally(() => setLoading(false));
  }

  function handleEdit(slab) {
    setEditingSlab(slab);
    setForm({
      min_quantity: slab.min_quantity,
      discount_type: slab.discount_type,
      discount_value: slab.discount_value,
      start_date: slab.start_date,
      end_date: slab.end_date
    });
    setError('');
    setSuccess('');
    // Scroll form into view
    window.scrollTo({ top: 120, behavior: 'smooth' });
  }

  function handleDelete(slab) {
    if (!selectedProduct || !window.confirm('Are you sure you want to delete this slab?')) return;
    setLoading(true);
    setError('');
    setSuccess('');

    const headers = managerMode
      ? { 'x-manager-token': managerToken }
      : { 'x-admin-api-key': adminKey };
    const basePath = managerMode ? 'api/manager/products' : 'api/admin/products';

    axios.delete(`${API_BASE}/${basePath}/${selectedProduct.id}/slabs/${slab.id}`, { headers })
      .then(() => {
        fetchSlabs(selectedProduct.id);
        setSuccess('Slab deleted successfully.');
        setTimeout(() => setSuccess(''), 4000);
      })
      .catch(err => setError(err?.response?.data?.error || 'Error deleting slab.'))
      .finally(() => setLoading(false));
  }

  function selectProduct(prod) {
    setSelectedProduct(prod);
    setSearchQuery('');
    setDropdownOpen(false);
    setForm({ min_quantity: '', discount_type: 'percent', discount_value: '', start_date: '', end_date: '' });
    setEditingSlab(null);
    setError('');
    setSuccess('');
  }

  // Filter products based on search query
  const filteredProducts = useMemo(() => {
    if (!searchQuery) return products;
    return products.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [products, searchQuery]);

  // Live calculator calculation helper
  const liveCalculation = useMemo(() => {
    const qty = Number(form.min_quantity || 0);
    const price = Number(selectedProduct?.price || 0);
    const totalBefore = qty * price;
    const discountType = form.discount_type;
    const discountValue = Number(form.discount_value || 0);
    let discount = 0;
    if (qty >= 1) {
      if (discountType === 'percent') {
        discount = totalBefore * (discountValue / 100);
      } else {
        discount = discountValue * qty;
      }
    }
    const totalAfter = totalBefore - discount;
    const unitSlabPrice = qty >= 1 ? totalAfter / qty : price;
    return {
      totalBefore,
      discount,
      totalAfter,
      unitSlabPrice
    };
  }, [form.min_quantity, form.discount_type, form.discount_value, selectedProduct]);

  return (
    <div style={{ padding: '24px 16px', maxWidth: '1000px', margin: '0 auto', fontFamily: '"Inter", system-ui, sans-serif' }}>
      
      {/* Title Header */}
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ margin: '0 0 6px 0', fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>
          📈 Growth Slab Pricing
        </h2>
        <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>
          Set up volume discount tiers (slabs) for specific products to incentivize bulk procurement.
        </p>
      </div>

      {/* Custom Searchable Product Selector */}
      <div style={{ position: 'relative', marginBottom: 32 }} ref={dropdownRef}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#475569', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          🎯 Target Product Selection
        </label>
        
        <div 
          onClick={() => setDropdownOpen(!dropdownOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            border: '2px solid #e2e8f0',
            borderRadius: '12px',
            background: '#fff',
            cursor: 'pointer',
            fontSize: '15px',
            fontWeight: '600',
            color: selectedProduct ? '#0f172a' : '#94a3b8',
            boxShadow: '0 2px 4px rgba(0,0,0,0.01)',
            transition: 'border-color 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.borderColor = '#cbd5e1'}
          onMouseLeave={(e) => e.currentTarget.style.borderColor = dropdownOpen ? '#3b82f6' : '#e2e8f0'}
        >
          <span>
            {selectedProduct 
              ? `${selectedProduct.name} ${selectedProduct.mrp ? `(MRP: ₹${selectedProduct.mrp})` : ''}` 
              : 'Choose a product to manage slabs...'
            }
          </span>
          <span style={{ fontSize: '12px', transform: dropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
            ▼
          </span>
        </div>

        {/* Dropdown Popover */}
        <AnimatePresence>
          {dropdownOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.15 }}
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                right: 0,
                background: '#fff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                boxShadow: '0 12px 28px rgba(0,0,0,0.12)',
                zIndex: 100,
                overflow: 'hidden'
              }}
            >
              {/* Search input in dropdown */}
              <div style={{ padding: '12px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                <input
                  type="text"
                  placeholder="Search products by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                    outline: 'none',
                    fontFamily: 'inherit'
                  }}
                />
              </div>

              {/* Products list */}
              <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
                {filteredProducts.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '14px' }}>
                    No products found
                  </div>
                ) : (
                  filteredProducts.map(p => (
                    <div
                      key={p.id}
                      onClick={() => selectProduct(p)}
                      style={{
                        padding: '12px 18px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: '500',
                        color: '#334155',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: selectedProduct?.id === p.id ? '#f1f5f9' : 'transparent',
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = '#f8fafc'}
                      onMouseLeave={(e) => e.currentTarget.style.background = selectedProduct?.id === p.id ? '#f1f5f9' : 'transparent'}
                    >
                      <span>{p.name}</span>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#3b82f6', background: '#eff6ff', padding: '3px 8px', borderRadius: '6px' }}>
                        ₹{p.price}/unit {p.mrp ? `(MRP ₹${p.mrp})` : ''}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Slabs Section when product selected */}
      <AnimatePresence mode="wait">
        {selectedProduct && (
          <motion.div
            key={selectedProduct.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: 24, alignItems: 'start' }}
          >
            {/* Column 1: Slab Form */}
            <div style={{
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
            }}>
              <h3 style={{ margin: '0 0 18px 0', fontSize: '18px', fontWeight: '700', color: '#1e293b' }}>
                {editingSlab ? '✏️ Modify Volume Slab' : '➕ Create New Volume Slab'}
              </h3>
              
              <form onSubmit={handleCreateOrUpdate} style={{ display: 'grid', gap: '16px' }}>
                {/* Min Quantity Input */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                    📦 Minimum Quantity Threshold
                  </label>
                  <input
                    name="min_quantity"
                    type="number"
                    placeholder="e.g. 50 (units)"
                    value={form.min_quantity}
                    onChange={handleFormChange}
                    required
                    min={1}
                    style={{
                      width: '100%',
                      padding: '12px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '14px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* Discount Setup (Segmented Control + Input) */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                    💸 Discount Value
                  </label>
                  
                  {/* Premium Segmented Control Selector */}
                  <div style={{
                    display: 'flex',
                    background: '#f1f5f9',
                    padding: '3px',
                    borderRadius: '8px',
                    marginBottom: '10px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, discount_type: 'percent' })}
                      style={{
                        flex: 1,
                        padding: '8px',
                        background: form.discount_type === 'percent' ? '#fff' : 'transparent',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '13px',
                        fontWeight: '700',
                        color: form.discount_type === 'percent' ? '#3b82f6' : '#64748b',
                        cursor: 'pointer',
                        boxShadow: form.discount_type === 'percent' ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                        transition: 'all 0.15s'
                      }}
                    >
                      % Percentage Off
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, discount_type: 'fixed' })}
                      style={{
                        flex: 1,
                        padding: '8px',
                        background: form.discount_type === 'fixed' ? '#fff' : 'transparent',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '13px',
                        fontWeight: '700',
                        color: form.discount_type === 'fixed' ? '#3b82f6' : '#64748b',
                        cursor: 'pointer',
                        boxShadow: form.discount_type === 'fixed' ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                        transition: 'all 0.15s'
                      }}
                    >
                      ₹ Fixed Amount Off (per unit)
                    </button>
                  </div>

                  <input
                    name="discount_value"
                    type="number"
                    step="any"
                    placeholder={form.discount_type === 'percent' ? 'e.g. 5 (%)' : 'e.g. 10 (₹ per unit)'}
                    value={form.discount_value}
                    onChange={handleFormChange}
                    required
                    min={0}
                    style={{
                      width: '100%',
                      padding: '12px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '14px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* Validity Dates (Grid layout) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                      🗓️ Start Date
                    </label>
                    <input
                      name="start_date"
                      type="date"
                      value={form.start_date}
                      onChange={handleFormChange}
                      required
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '14px',
                        boxSizing: 'border-box',
                        fontFamily: 'inherit'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                      🗓️ Expiration Date
                    </label>
                    <input
                      name="end_date"
                      type="date"
                      value={form.end_date}
                      onChange={handleFormChange}
                      required
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '14px',
                        boxSizing: 'border-box',
                        fontFamily: 'inherit'
                      }}
                    />
                  </div>
                </div>

                {/* Status Inline Messages */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      style={{ color: '#dc2626', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', fontWeight: '600' }}
                    >
                      ⚠️ {error}
                    </motion.div>
                  )}
                  {success && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      style={{ color: '#16a34a', background: '#f0fdf4', border: '1px solid #dcfce7', borderRadius: '8px', padding: '10px 12px', fontSize: '13px', fontWeight: '600' }}
                    >
                      ✓ {success}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Form Buttons */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      flex: 1,
                      padding: '12px 18px',
                      background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '700',
                      fontSize: '14px',
                      cursor: 'pointer',
                      boxShadow: '0 4px 10px rgba(59, 130, 246, 0.25)',
                      transition: 'transform 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-1px)'}
                    onMouseLeave={(e) => e.currentTarget.style.transform = 'none'}
                  >
                    {editingSlab ? 'Update' : 'Add'} Slab Tier
                  </button>
                  {editingSlab && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSlab(null);
                        setForm({ min_quantity: '', discount_type: 'percent', discount_value: '', start_date: '', end_date: '' });
                        setError('');
                        setSuccess('');
                      }}
                      style={{
                        padding: '12px 18px',
                        background: '#f1f5f9',
                        color: '#475569',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: '700',
                        fontSize: '14px',
                        cursor: 'pointer'
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Column 2: Live Slab Price Calculator Summary */}
            <div style={{ display: 'grid', gap: 20 }}>
              <div style={{
                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                border: '1px solid #bfdbfe',
                borderRadius: '16px',
                padding: '24px',
                color: '#1e3a8a',
                boxShadow: '0 4px 12px rgba(59, 130, 246, 0.03)'
              }}>
                <h4 style={{ margin: '0 0 14px 0', fontSize: '15px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  📊 Live Calculator Simulator
                </h4>
                
                <div style={{ display: 'grid', gap: '10px', fontSize: '14px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #bfdbfe', paddingBottom: '6px' }}>
                    <span>Standard Unit Price:</span>
                    <strong>₹{selectedProduct?.price?.toFixed(2) || '0.00'}</strong>
                  </div>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #bfdbfe', paddingBottom: '6px' }}>
                    <span>Total Cost ({form.min_quantity || 0} units):</span>
                    <strong>₹{liveCalculation.totalBefore.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  </div>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #bfdbfe', paddingBottom: '6px', color: '#166534' }}>
                    <span>Estimated Slab Discount:</span>
                    <strong>-₹{liveCalculation.discount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #bfdbfe', paddingBottom: '6px', fontWeight: '700', fontSize: '15px' }}>
                    <span>Effective Unit Price:</span>
                    <span style={{ color: '#1d4ed8' }}>₹{liveCalculation.unitSlabPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                </div>

                <div style={{
                  background: '#fff',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Net Order Bill</div>
                    <div style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a' }}>
                      ₹{liveCalculation.totalAfter.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  {liveCalculation.totalBefore > 0 && liveCalculation.discount > 0 && (
                    <div style={{
                      background: '#dcfce7',
                      color: '#15803d',
                      fontSize: '12px',
                      fontWeight: '800',
                      padding: '6px 12px',
                      borderRadius: '999px',
                      boxShadow: '0 2px 4px rgba(22, 163, 74, 0.1)'
                    }}>
                      🔥 Saved {((liveCalculation.discount / liveCalculation.totalBefore) * 100).toFixed(0)}%
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slabs List & History Section */}
      <AnimatePresence>
        {selectedProduct && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ marginTop: '36px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#1e293b' }}>
                📋 Configured Tiers for <span style={{ color: '#3b82f6' }}>{selectedProduct.name}</span>
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b', background: '#f1f5f9', padding: '4px 10px', borderRadius: '20px', fontWeight: '600' }}>
                {slabs.length} slab tiers active
              </span>
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#3b82f6', fontWeight: '600' }}>
                ⏳ Fetching slabs configs...
              </div>
            ) : slabs.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '48px 24px',
                background: '#f8fafc',
                border: '2px dashed #cbd5e1',
                borderRadius: '16px',
                color: '#64748b'
              }}>
                <div style={{ fontSize: '32px', marginBottom: '10px' }}>🏷️</div>
                <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '4px', color: '#475569' }}>No Active Slabs Found</div>
                <div style={{ fontSize: '13px' }}>There are no volume discount slabs defined for this product yet. Add one above.</div>
              </div>
            ) : (
              <div style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.01)',
                overflow: 'hidden'
              }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '13px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '14px 16px', fontWeight: '700', color: '#475569', textAlign: 'center' }}>Threshold Qty</th>
                      <th style={{ padding: '14px 16px', fontWeight: '700', color: '#475569' }}>Benefit Value</th>
                      <th style={{ padding: '14px 16px', fontWeight: '700', color: '#475569' }}>Validity Dates</th>
                      <th style={{ padding: '14px 16px', fontWeight: '700', color: '#475569', minWidth: '180px' }}>Unit & Bill Summary</th>
                      <th style={{ padding: '14px 16px', fontWeight: '700', color: '#475569', textAlign: 'center', width: '140px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slabs.map((slab) => {
                      const qty = Number(slab.min_quantity || 0);
                      const price = Number(selectedProduct?.price || 0);
                      const totalBefore = qty * price;
                      const isPercent = slab.discount_type === 'percent';
                      const valueVal = Number(slab.discount_value || 0);
                      const discAmount = isPercent ? totalBefore * (valueVal / 100) : valueVal * qty;
                      const billAfter = totalBefore - discAmount;
                      const uPrice = qty > 0 ? billAfter / qty : price;

                      // Format dates
                      const startFmt = new Date(slab.start_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                      const endFmt = new Date(slab.end_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                      
                      // Status (Expired vs Active)
                      const isExpired = new Date(slab.end_date) < new Date();

                      return (
                        <tr key={slab.id} style={{ borderBottom: '1px solid #f1f5f9', background: editingSlab?.id === slab.id ? '#eff6ff' : '#fff' }}>
                          {/* Min Qty */}
                          <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                            <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>{slab.min_quantity}+</span>
                            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>units</div>
                          </td>

                          {/* Benefit Value */}
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{
                              background: isPercent ? '#dcfce7' : '#fef9c3',
                              color: isPercent ? '#15803d' : '#a16207',
                              fontWeight: '700',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              fontSize: '12px'
                            }}>
                              {isPercent ? `${slab.discount_value}% OFF` : `₹${slab.discount_value}/unit OFF`}
                            </span>
                          </td>

                          {/* Validity Dates */}
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ fontWeight: '600', color: '#334155' }}>{startFmt} — {endFmt}</div>
                            <div style={{ marginTop: '4px' }}>
                              {isExpired ? (
                                <span style={{ fontSize: '10px', fontWeight: '700', color: '#ef4444', background: '#fef2f2', padding: '2px 6px', borderRadius: '4px' }}>Expired</span>
                              ) : (
                                <span style={{ fontSize: '10px', fontWeight: '700', color: '#16a34a', background: '#f0fdf4', padding: '2px 6px', borderRadius: '4px' }}>Active</span>
                              )}
                            </div>
                          </td>

                          {/* Unit & Bill Summary */}
                          <td style={{ padding: '14px 16px', lineHeight: '1.4' }}>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              Standard cost: <span style={{ textDecoration: 'line-through' }}>₹{totalBefore.toLocaleString()}</span>
                            </div>
                            <div style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>
                              Net bill: <span style={{ color: '#166534' }}>₹{billAfter.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                            </div>
                            <div style={{ fontSize: '11px', fontWeight: '600', color: '#3b82f6', marginTop: '2px' }}>
                              Effective Price: ₹{uPrice.toFixed(2)}/unit
                            </div>
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                              <button
                                onClick={() => handleEdit(slab)}
                                style={{
                                  background: '#fff',
                                  border: '1px solid #cbd5e1',
                                  color: '#334155',
                                  padding: '6px 12px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  fontWeight: '600',
                                  fontSize: '12px',
                                  transition: 'all 0.15s'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.borderColor = '#3b82f6';
                                  e.currentTarget.style.color = '#3b82f6';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.borderColor = '#cbd5e1';
                                  e.currentTarget.style.color = '#334155';
                                }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDelete(slab)}
                                style={{
                                  background: '#fff',
                                  border: '1px solid #fecaca',
                                  color: '#dc2626',
                                  padding: '6px 12px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  fontWeight: '600',
                                  fontSize: '12px',
                                  transition: 'all 0.15s'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.background = '#fef2f2';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = '#fff';
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
