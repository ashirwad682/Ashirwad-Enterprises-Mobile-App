import React, { createContext, useContext, useReducer, useMemo, useEffect } from 'react'
import { resolveApplicableSlab, calculateSlabDiscountAmount } from '../lib/slabUtils'

const CartContext = createContext(null)

function calculateItemTotal(item) {
  const price = Number(item?.product?.price || 0)
  const qty = Number(item?.qty || 0)
  const candidateSlabs = item?.slabs || (Array.isArray(item?.product?.slabs) ? item.product.slabs : []) || (item?.slab ? [item.slab] : [])
  const slab = resolveApplicableSlab(candidateSlabs, qty) || (item?.slab && qty >= Number(item.slab.min_quantity || 0) ? item.slab : null)

  if (slab) {
    const discount = calculateSlabDiscountAmount({ price, quantity: qty, slab })
    return Math.max(0, (price * qty) - discount)
  }

  return price * qty
}

function calculateCartTotal(items) {
  return Object.values(items).reduce((sum, item) => {
    if (item.selected === false) return sum
    return sum + calculateItemTotal(item)
  }, 0)
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'add': {
      const { product, maxQty, qty = 1, slab = null, slabs = null } = action;
      const existing = state.items[product.id];
      const currentQty = existing ? existing.qty : 0;
      let newQty = currentQty + qty;
      if (newQty > (maxQty || product.stock || 0)) {
        return state;
      }
      const candidateSlabs = slabs || existing?.slabs || (Array.isArray(product?.slabs) ? product.slabs : []) || (slab ? [slab] : []);
      const itemSlab = resolveApplicableSlab(candidateSlabs, newQty) || (slab && newQty >= Number(slab.min_quantity || 0) ? slab : null);
      const items = {
        ...state.items,
        [product.id]: {
          product,
          qty: newQty,
          slab: itemSlab,
          slabs: candidateSlabs,
          selected: existing?.selected !== undefined ? existing.selected : true
        }
      };
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'remove': {
      const { id } = action;
      const items = { ...state.items };
      if (!items[id]) return state;
      let newQty = items[id].qty - 1;
      if (newQty > 0) {
        const candidateSlabs = items[id].slabs || (Array.isArray(items[id].product?.slabs) ? items[id].product.slabs : []) || (items[id].slab ? [items[id].slab] : []);
        const itemSlab = resolveApplicableSlab(candidateSlabs, newQty);
        items[id] = {
          ...items[id],
          qty: newQty,
          slab: itemSlab,
          slabs: candidateSlabs,
          selected: items[id].selected !== undefined ? items[id].selected : true
        };
      } else {
        delete items[id];
      }
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'remove_product': {
      const { id } = action;
      const items = { ...state.items };
      if (!items[id]) return state;
      delete items[id];
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'set_qty': {
      const { id, qty: setQty, product: setProduct, slab: setSlab, slabs: setSlabs } = action;
      const items = { ...state.items };
      const existing = items[id];

      if (!existing && !setProduct) {
        return state;
      }

      if (setQty <= 0) {
        delete items[id];
      } else {
        const candidateSlabs = setSlabs || existing?.slabs || (Array.isArray(setProduct?.slabs) ? setProduct.slabs : []) || (setSlab ? [setSlab] : []);
        const resolvedSlab = resolveApplicableSlab(candidateSlabs, setQty) || (setSlab && setQty >= Number(setSlab.min_quantity || 0) ? setSlab : null);

        items[id] = {
          product: setProduct || existing?.product,
          qty: setQty,
          slab: resolvedSlab,
          slabs: candidateSlabs,
          selected: existing?.selected !== undefined ? existing.selected : true
        };
      }

      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'toggle_select': {
      const { id } = action;
      if (!state.items[id]) return state;
      const currentSelected = state.items[id].selected !== false;
      const items = {
        ...state.items,
        [id]: {
          ...state.items[id],
          selected: !currentSelected
        }
      };
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'select_all': {
      const target = action.selected !== undefined ? Boolean(action.selected) : true;
      const items = {};
      for (const [id, item] of Object.entries(state.items)) {
        items[id] = {
          ...item,
          selected: target
        };
      }
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'clear_selected': {
      const items = {};
      for (const [id, item] of Object.entries(state.items)) {
        // Keep unselected items in the cart for future purchases
        if (item.selected === false) {
          items[id] = item;
        }
      }
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'update_item_slabs': {
      const { productId, slabs } = action;
      if (!state.items[productId]) return state;
      const existing = state.items[productId];
      const candidateSlabs = Array.isArray(slabs) ? slabs : [];

      // Check if slabs are already identical to prevent infinite re-render loops
      if (Array.isArray(existing.slabs) && existing.slabs.length === candidateSlabs.length) {
        const isIdentical = existing.slabs.every((s, i) => {
          const c = candidateSlabs[i];
          return s && c && s.id === c.id && Number(s.min_quantity) === Number(c.min_quantity) && Number(s.discount_value) === Number(c.discount_value) && s.discount_type === c.discount_type;
        });
        if (isIdentical) return state;
      }

      const itemSlab = resolveApplicableSlab(candidateSlabs, existing.qty);
      const items = {
        ...state.items,
        [productId]: {
          ...existing,
          slab: itemSlab,
          slabs: candidateSlabs
        }
      };
      const total = calculateCartTotal(items);
      return { items, total };
    }
    case 'refresh_products': {
      const { productsMap } = action;
      if (!productsMap || typeof productsMap !== 'object') return state;
      let hasChanges = false;
      const updatedItems = { ...state.items };

      for (const [id, item] of Object.entries(state.items)) {
        const fresh = productsMap[id];
        if (fresh) {
          const freshPrice = fresh.price !== undefined ? Number(fresh.price) : Number(item.product?.price || 0);
          const freshStock = fresh.stock !== undefined && fresh.stock !== null ? Number(fresh.stock) : item.product?.stock;
          let adjustedQty = item.qty;

          if (freshStock !== undefined && freshStock >= 0 && adjustedQty > freshStock) {
            adjustedQty = freshStock;
          }

          if (freshPrice !== Number(item.product?.price) || adjustedQty !== item.qty || freshStock !== item.product?.stock) {
            hasChanges = true;
            if (adjustedQty <= 0) {
              delete updatedItems[id];
            } else {
              const updatedProduct = { ...item.product, price: freshPrice, stock: freshStock };
              const candidateSlabs = item.slabs || [];
              const itemSlab = resolveApplicableSlab(candidateSlabs, adjustedQty);
              updatedItems[id] = {
                ...item,
                product: updatedProduct,
                qty: adjustedQty,
                slab: itemSlab
              };
            }
          }
        }
      }

      if (!hasChanges) return state;
      const total = calculateCartTotal(updatedItems);
      return { items: updatedItems, total };
    }
    case 'clear':
      return { items: {}, total: 0 };
    default:
      return state;
  }
}

export function CartProvider({ children }) {
  // Load cart from localStorage if available
  const getInitialCart = () => {
    try {
      const stored = localStorage.getItem('cart-state-v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.items) {
          const items = {};
          for (const [id, item] of Object.entries(parsed.items)) {
            items[id] = {
              ...item,
              selected: item.selected !== undefined ? item.selected : true
            };
          }
          return { items, total: calculateCartTotal(items) };
        }
      }
    } catch {}
    return { items: {}, total: 0 };
  };
  const [state, dispatch] = useReducer(cartReducer, undefined, getInitialCart);

  // Persist cart to localStorage on change
  useEffect(() => {
    localStorage.setItem('cart-state-v1', JSON.stringify(state));
  }, [state]);

  const value = useMemo(() => ({ state, dispatch }), [state])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
