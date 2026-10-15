import React, { useEffect, useMemo, useState } from 'react'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { fetchAllSlabs } from '../../api/client'

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

function formatDescriptionText(text) {
  if (!text) return ''
  let cleaned = String(text)
    .replace(/^description"\s*:\s*"/i, '')
    .replace(/^description\s*:\s*"/i, '')
    .replace(/^"/, '')
    .replace(/"$/, '')
    .replace(/\\n/g, '\n')
  
  return cleaned
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join(' | ')
    .replace(/\s*\|\s*\|\s*/g, ' | ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseProductMetadata(descStr) {
  const defaultMeta = {
    description: descStr || '',
    sku: '',
    features: [],
    specifications: {},
    stock_history: [],
    status: 'available',
    expected_launch_date: '',
    banner_url: '',
    gallery: [],
    images: [],
    subscribers: []
  }
  if (!descStr) return defaultMeta
  const trimmed = descStr.trim()
  
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object') {
      return {
        description: formatDescriptionText(parsed.description || ''),
        sku: parsed.sku || '',
        features: Array.isArray(parsed.features) ? parsed.features : [],
        specifications: (parsed.specifications && typeof parsed.specifications === 'object') ? parsed.specifications : {},
        stock_history: Array.isArray(parsed.stock_history) ? parsed.stock_history : [],
        status: parsed.status || 'available',
        expected_launch_date: parsed.expected_launch_date || '',
        banner_url: parsed.banner_url || '',
        gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
        images: Array.isArray(parsed.images) ? parsed.images : [],
        subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : []
      }
    }
  } catch (e) {
    // Direct parse failed
  }

  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const unescaped = JSON.parse(trimmed)
      const parsed = typeof unescaped === 'string' ? JSON.parse(unescaped) : unescaped
      if (parsed && typeof parsed === 'object') {
        return {
          description: formatDescriptionText(parsed.description || ''),
          sku: parsed.sku || '',
          features: Array.isArray(parsed.features) ? parsed.features : [],
          specifications: (parsed.specifications && typeof parsed.specifications === 'object') ? parsed.specifications : {},
          stock_history: Array.isArray(parsed.stock_history) ? parsed.stock_history : [],
          status: parsed.status || 'available',
          expected_launch_date: parsed.expected_launch_date || '',
          banner_url: parsed.banner_url || '',
          gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
          images: Array.isArray(parsed.images) ? parsed.images : [],
          subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : []
        }
      }
    } catch (e) {
      // Ignore
    }
  }

  const regexPatterns = [
    /description"\s*:\s*"([^"]+)"/i,
    /description"\s*:\s*'([^']+)'/i,
    /description"\s*:\s*(.*)/i
  ]
  for (const regex of regexPatterns) {
    const match = trimmed.match(regex)
    if (match && match[1]) {
      let val = match[1].trim()
      val = val.replace(/^[{\s"'\\]+/, '').replace(/[}\s"'\\]+$/, '').replace(/\\"/g, '"')
      return {
        ...defaultMeta,
        description: formatDescriptionText(val)
      }
    }
  }

  return {
    ...defaultMeta,
    description: formatDescriptionText(trimmed)
  }
}

export function serializeProductMetadata({ description, sku, features, specifications, stock_history, status, expected_launch_date, banner_url, gallery, images, subscribers }) {
  return JSON.stringify({
    description: description || '',
    sku: sku || '',
    features: Array.isArray(features) ? features : [],
    specifications: specifications || {},
    stock_history: Array.isArray(stock_history) ? stock_history : [],
    status: status || 'available',
    expected_launch_date: expected_launch_date || '',
    banner_url: banner_url || '',
    gallery: Array.isArray(gallery) ? gallery : [],
    images: Array.isArray(images) ? images : [],
    subscribers: Array.isArray(subscribers) ? subscribers : []
  })
}

export function getProductImages(product) {
  if (!product) return []
  const meta = parseProductMetadata(product.description)
  const productId = product.id || 'prod'

  if (Array.isArray(meta.images) && meta.images.length > 0) {
    const valid = meta.images.filter(img => img && (typeof img === 'string' || img.image_url))
    if (valid.length > 0) {
      const normalized = valid.map((img, idx) => {
        if (typeof img === 'string') {
          return {
            id: `img_${productId}_${idx}`,
            product_id: productId,
            image_url: img,
            is_primary: idx === 0,
            display_order: idx,
            created_at: product.created_at || new Date().toISOString()
          }
        }
        return {
          id: img.id || `img_${productId}_${idx}`,
          product_id: productId,
          image_url: img.image_url,
          is_primary: Boolean(img.is_primary),
          display_order: Number(img.display_order ?? idx),
          created_at: img.created_at || product.created_at || new Date().toISOString()
        }
      })
      normalized.sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
      if (!normalized.some(i => i.is_primary)) {
        normalized[0].is_primary = true
      }
      return normalized
    }
  }

  if (Array.isArray(meta.gallery) && meta.gallery.length > 0) {
    const list = []
    const primaryUrl = product.image_url || meta.gallery[0]
    if (primaryUrl) {
      list.push({
        id: `img_${productId}_0`,
        product_id: productId,
        image_url: primaryUrl,
        is_primary: true,
        display_order: 0,
        created_at: product.created_at || new Date().toISOString()
      })
    }
    meta.gallery.forEach((url, idx) => {
      if (url && url !== primaryUrl) {
        list.push({
          id: `img_${productId}_${list.length}`,
          product_id: productId,
          image_url: url,
          is_primary: false,
          display_order: list.length,
          created_at: product.created_at || new Date().toISOString()
        })
      }
    })
    if (list.length > 0) return list
  }

  if (product.image_url) {
    return [{
      id: `img_${productId}_0`,
      product_id: productId,
      image_url: product.image_url,
      is_primary: true,
      display_order: 0,
      created_at: product.created_at || new Date().toISOString()
    }]
  }

  return []
}

export function extractUnitsPerCaseFromText(text) {
  if (!text) return null
  const cleaned = text.toLowerCase()
  
  let num = null
  let matchedUnit = ''

  const formatUnit = (matched) => {
    if (!matched) return 'pieces'
    const u = matched.trim().toLowerCase()
    if (u.startsWith('packet') || u.startsWith('pkt')) return 'packets'
    if (u.startsWith('pack') || u.startsWith('pkg')) return 'packs'
    if (u.startsWith('bottle') || u.startsWith('bottel')) return 'bottles'
    if (u.startsWith('can') || u.startsWith('cane')) return 'cans'
    if (u.startsWith('piece') || u.startsWith('pcs') || u.startsWith('pc')) return 'pieces'
    if (u.startsWith('unit')) return 'units'
    if (u.startsWith('glass')) return 'glasses'
    if (u.startsWith('cup')) return 'cups'
    if (u.startsWith('box')) return 'boxes'
    if (u.startsWith('tub')) return 'tubs'
    if (u.startsWith('tray')) return 'trays'
    if (u.startsWith('sachet')) return 'sachets'
    if (u.startsWith('bag')) return 'bags'
    if (u.startsWith('pouch')) return 'pouches'
    return 'pieces'
  }

  const unitPiecesMatch = cleaned.match(/1\s*unit\s*[-=]\s*(\d+)\s*(pieces|pcs|pc|units|unit|cans?|canes?|bottles?|bottels?|items?|packets?|pkts?|packs?|pkgs?|glass(?:es)?|cups?|box(?:es)?|tubs?|trays?|sachets?|bags?|pouches?)/i)
  if (unitPiecesMatch) {
    num = parseInt(unitPiecesMatch[1], 10)
    matchedUnit = formatUnit(unitPiecesMatch[2])
    return `${num} ${matchedUnit} per case`
  }

  const perCaseMatch = cleaned.match(/(\d+)\s*(units|pieces|pcs|pc|cans?|canes?|bottles?|bottels?|items?|packets?|pkts?|packs?|pkgs?|qty|count|x)?\s*(?:per|\/)\s*case/i)
  if (perCaseMatch) {
    num = parseInt(perCaseMatch[1], 10)
    matchedUnit = formatUnit(perCaseMatch[2] || 'pieces')
    return `${num} ${matchedUnit} per case`
  }

  const caseOfMatch = cleaned.match(/(?:case|pack|box|tray|bag)\s*of\s*(\d+)(?:\s*(pieces|pcs|pc|units|unit|cans?|canes?|bottles?|bottels?|items?|packets?|pkts?|packs?|pkgs?|glass(?:es)?|cups?|box(?:es)?|tubs?|trays?|sachets?|bags?|pouches?))?/i)
  if (caseOfMatch) {
    num = parseInt(caseOfMatch[1], 10)
    matchedUnit = formatUnit(caseOfMatch[2] || 'pieces')
    return `${num} ${matchedUnit} per case`
  }

  const textWithoutOneUnit = cleaned.replace(/1\s*unit\b/g, '')
  const packMatch = textWithoutOneUnit.match(/(\d+)\s*(pack|packs|pcs|pieces|pc|units|unit|cans?|canes?|bottles?|bottels?|items?|packets?|pkts?|qty)(?:\b)/i)
  if (packMatch) {
    num = parseInt(packMatch[1], 10)
    matchedUnit = formatUnit(packMatch[2])
    return `${num} ${matchedUnit} per case`
  }

  const dimensionsMatch = cleaned.match(/(\d+)\s*(?:x|times)\s*\d+\s*(?:ml|l|g|kg|oz)/i)
  if (dimensionsMatch) {
    num = parseInt(dimensionsMatch[1], 10)
    let inferredUnit = 'pieces'
    if (cleaned.includes('can') || cleaned.includes('cane')) inferredUnit = 'cans'
    else if (cleaned.includes('bottle') || cleaned.includes('bottel')) inferredUnit = 'bottles'
    return `${num} ${inferredUnit} per case`
  }

  return null
}

export function deriveBrand(name = '') {
  const matchers = [
    { label: 'PEPSI', regex: /pepsi/i },
    { label: 'MOUNTAIN DEW', regex: /mountain\s*dew|dew/i },
    { label: "LAY'S", regex: /lay'?s/i },
    { label: '7UP', regex: /7up/i },
    { label: 'AQUAFINA', regex: /aquafina/i },
    { label: 'STING', regex: /sting/i },
    { label: 'KURKURE', regex: /kurkure/i },
    { label: 'DORITOS', regex: /doritos/i },
    { label: 'CHEETOS', regex: /cheetos/i },
    { label: 'MIRINDA', regex: /mirinda/i },
    { label: 'SLICE', regex: /slice/i },
    { label: 'TROPICANA', regex: /tropicana/i },
    { label: 'GATORADE', regex: /gatorade/i },
    { label: 'QUAKER', regex: /quaker/i }
  ]
  const match = matchers.find(m => m.regex.test(name))
  if (match) return match.label
  const firstWord = name.split(' ')[0] || 'PEPSICO'
  return firstWord.toUpperCase()
}

const EMPTY_FORM = {
  name: '',
  category: '',
  price: '',
  mrp: '',
  stock: '',
  description: '',
  image_url: '',
  sku: '',
  features: [],
  specifications: {},
  status: 'available',
  expected_launch_date: '',
  banner_url: '',
  gallery: [],
  images: [],
  subscribers: []
}

const STANDARD_SPEC_KEYS = [
  'Volume',
  'Container Type',
  'Packaging Type',
  'Shelf Life',
  'Units per Case',
  'Calories',
  'Sugar Content',
  'Flavour',
  'Storage Temp'
]

const STANDARD_FEATURE_SUGGESTIONS = [
  'Zero Calories',
  '100% Real Fruit Juice',
  'No Added Preservatives',
  'Caffeine Free',
  'Gluten Free',
  'Best Served Chilled',
  'High Energy Blend',
  'Crunchy & Delicious'
]

export default function ProductsTab({ managerMode = false }) {
  const [products, setProducts] = useState([])
  const [slabsMap, setSlabsMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  
  // Navigation & View State
  const [activeSubTab, setActiveSubTab] = useState('catalog') // 'catalog' | 'studio' | 'inventory'
  const [viewLayout, setViewLayout] = useState('table') // 'table' | 'grid'
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  
  // Advanced Catalog Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedBrand, setSelectedBrand] = useState('all')
  const [stockStatusFilter, setStockStatusFilter] = useState('all') // 'all' | 'in_stock' | 'low' | 'out'
  const [activeStatusFilter, setActiveStatusFilter] = useState('all') // 'all' | 'available' | 'coming_soon' | 'inactive'
  const [offerFilter, setOfferFilter] = useState('all') // 'all' | 'slabs_only' | 'best_sellers_only'
  const [sortBy, setSortBy] = useState('sales-desc') // 'sales-desc' | 'price-asc' | 'price-desc' | 'stock-desc' | 'stock-asc' | 'name-asc' | 'newest'
  
  // Inventory Tab Search & Filter
  const [inventorySearchQuery, setInventorySearchQuery] = useState('')
  const [inventoryStockFilter, setInventoryStockFilter] = useState('all')
  
  // Modals & Drawers
  const [quickViewProduct, setQuickViewProduct] = useState(null)
  const [quickViewActiveImg, setQuickViewActiveImg] = useState(0)
  const [historyModalProduct, setHistoryModalProduct] = useState(null)
  const [adjustModalProduct, setAdjustModalProduct] = useState(null)
  const [adjustTargetStock, setAdjustTargetStock] = useState('')
  const [adjustReason, setAdjustReason] = useState('Inventory audit correction')
  const [adjustCustomReason, setAdjustCustomReason] = useState('')
  const [showBulkModal, setShowBulkModal] = useState(false)
  const [bulkAdjustments, setBulkAdjustments] = useState({})
  const [bulkReason, setBulkReason] = useState('Weekly stock replenishment')
  
  // Media Input helper states
  const [isDragging, setIsDragging] = useState(false)
  const [mediaName, setMediaName] = useState('')
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [urlLoading, setUrlLoading] = useState(false)
  const [urlError, setUrlError] = useState('')
  const [draggedImgIndex, setDraggedImgIndex] = useState(null)
  const [studioPreviewActiveImg, setStudioPreviewActiveImg] = useState(0)
  
  // Form feature/specification helpers
  const [featureInput, setFeatureInput] = useState('')
  const [editingFeatureIndex, setEditingFeatureIndex] = useState(-1)
  const [editingFeatureText, setEditingFeatureText] = useState('')
  const [specKeyInput, setSpecKeyInput] = useState('')
  const [specValInput, setSpecValInput] = useState('')

  const { adminKey } = useAdminAuth ? useAdminAuth() : { adminKey: null }
  const managerToken = localStorage.getItem('manager_token')
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const isMobile = useMediaQuery('(max-width: 640px)')

  const canLoad = managerMode ? Boolean(managerToken) : Boolean(adminKey)

  useEffect(() => {
    if (!canLoad) return
    fetchProducts()
  }, [adminKey, managerToken, managerMode])

  async function fetchProducts() {
    setLoading(true)
    setError(null)
    try {
      const url = managerMode ? `${API_BASE}/api/manager/products` : `${API_BASE}/api/admin/products`
      const headers = managerMode
        ? { 'x-manager-token': managerToken }
        : { 'x-admin-api-key': adminKey }

      const res = await fetch(url, { headers })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to fetch products')
      }

      const data = await res.json()
      const prods = Array.isArray(data) ? data : []
      setProducts(prods)

      // Load active promotional slabs
      try {
        const slabs = await fetchAllSlabs()
        if (Array.isArray(slabs)) {
          const map = {}
          const now = new Date()
          for (const s of slabs) {
            if (s?.product_id && (!s.end_date || new Date(s.end_date) >= now)) {
              if (!map[s.product_id]) map[s.product_id] = []
              map[s.product_id].push(s)
            }
          }
          setSlabsMap(map)
        }
      } catch (slabErr) {
        console.warn('Could not load slabs in ProductsTab:', slabErr)
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch products')
    } finally {
      setLoading(false)
    }
  }

  // Parses description columns and enriches products
  const parsedProductsList = useMemo(() => {
    return products.map(product => {
      const meta = parseProductMetadata(product.description)
      const images = getProductImages(product)
      const stockNum = parseInt(product.stock || 0, 10)
      const priceNum = parseFloat(product.price || 0)
      const mrpNum = parseFloat(product.mrp || 0)
      const brand = deriveBrand(product.name || '')
      const slabs = slabsMap[product.id] || []
      const totalSold = Number(product.total_sold || 0)
      const recentSold24h = Number(product.recent_sold_24h || 0)
      const isBest = Boolean(product.is_best_seller)
      const bestSellerExpiresAt = product.best_seller_expires_at || null
      
      let units = 1
      if (meta.specifications?.['Units per Case']) {
        units = parseInt(meta.specifications['Units per Case'], 10) || 1
      } else {
        const match = String(meta.description || '').match(/1\s*Unit\s*=\s*(\d+)\s*Pieces/i)
        if (match) units = parseInt(match[1], 10) || 1
      }
      const totalCaseMrp = mrpNum * units
      const marginPct = totalCaseMrp > 0 && priceNum > 0 ? Math.round(((totalCaseMrp - priceNum) / totalCaseMrp) * 100) : null

      return {
        ...product,
        parsedMeta: meta,
        images,
        stockNum,
        priceNum,
        mrpNum,
        units,
        totalCaseMrp,
        marginPct,
        brand,
        slabs,
        totalSold,
        recentSold24h,
        bestSellerExpiresAt,
        isBest
      }
    })
  }, [products, slabsMap])

  // Extract list of all unique brands for filter dropdown
  const availableBrands = useMemo(() => {
    const set = new Set()
    parsedProductsList.forEach(p => {
      if (p.brand) set.add(p.brand)
    })
    return Array.from(set).sort()
  }, [parsedProductsList])

  // Extract list of all categories
  const availableCategories = useMemo(() => {
    const set = new Set()
    parsedProductsList.forEach(p => {
      if (p.category) set.add(p.category)
    })
    return Array.from(set).sort()
  }, [parsedProductsList])

  // Filtered & Sorted Catalog Products
  const filteredCatalogueProducts = useMemo(() => {
    let result = parsedProductsList.filter(p => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const haystack = [p.name, p.category, p.brand, p.parsedMeta.sku, p.parsedMeta.description].filter(Boolean).join(' ').toLowerCase()
        if (!haystack.includes(q)) return false
      }

      if (selectedCategory !== 'all' && p.category !== selectedCategory) {
        return false
      }

      if (selectedBrand !== 'all' && p.brand !== selectedBrand) {
        return false
      }

      if (stockStatusFilter === 'in_stock' && p.stockNum <= 0) return false
      if (stockStatusFilter === 'low' && (p.stockNum <= 0 || p.stockNum > 50)) return false
      if (stockStatusFilter === 'out' && p.stockNum > 0) return false

      const status = p.parsedMeta.status || (p.stockNum > 0 ? 'available' : 'out_of_stock')
      if (activeStatusFilter !== 'all' && status !== activeStatusFilter) {
        return false
      }

      if (offerFilter === 'slabs_only' && p.slabs.length === 0) return false
      if (offerFilter === 'best_sellers_only' && !p.isBest) return false

      return true
    })

    result.sort((a, b) => {
      if (sortBy === 'sales-desc') {
        if (b.totalSold !== a.totalSold) return b.totalSold - a.totalSold
        return (a.name || '').localeCompare(b.name || '')
      }
      if (sortBy === 'price-asc') return a.priceNum - b.priceNum
      if (sortBy === 'price-desc') return b.priceNum - a.priceNum
      if (sortBy === 'stock-desc') return b.stockNum - a.stockNum
      if (sortBy === 'stock-asc') return a.stockNum - b.stockNum
      if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '')
      if (sortBy === 'newest') {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0)
      }
      return 0
    })

    return result
  }, [parsedProductsList, searchQuery, selectedCategory, selectedBrand, stockStatusFilter, activeStatusFilter, offerFilter, sortBy])

  // Filtered Inventory Products
  const filteredInventoryProducts = useMemo(() => {
    let list = parsedProductsList
    if (inventorySearchQuery.trim()) {
      const q = inventorySearchQuery.trim().toLowerCase()
      list = list.filter(p => {
        const haystack = [p.name, p.category, p.parsedMeta.sku].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(q)
      })
    }

    if (inventoryStockFilter === 'low') {
      list = list.filter(p => p.stockNum > 0 && p.stockNum <= 50)
    } else if (inventoryStockFilter === 'out') {
      list = list.filter(p => p.stockNum === 0)
    } else if (inventoryStockFilter === 'healthy') {
      list = list.filter(p => p.stockNum > 50)
    }

    return list
  }, [parsedProductsList, inventorySearchQuery, inventoryStockFilter])

  // Metric KPIs
  const metrics = useMemo(() => {
    const total = parsedProductsList.length
    const totalVal = parsedProductsList.reduce((sum, p) => sum + (p.priceNum * p.stockNum), 0)
    const lowStock = parsedProductsList.filter(p => p.stockNum > 0 && p.stockNum <= 50).length
    const outOfStock = parsedProductsList.filter(p => p.stockNum === 0).length
    const withSlabs = parsedProductsList.filter(p => p.slabs.length > 0).length
    const bestSellers = parsedProductsList.filter(p => p.isBest).length
    const activeProducts = parsedProductsList.filter(p => (p.parsedMeta.status || 'available') === 'available').length
    return { total, totalVal, lowStock, outOfStock, withSlabs, bestSellers, activeProducts }
  }, [parsedProductsList])

  // Save Product (Create or Edit)
  async function handleSave() {
    try {
      const parsedPrice = parseFloat(form.price)
      const parsedMrp = parseFloat(form.mrp)
      const parsedStock = parseInt(form.stock, 10)
      if (isNaN(parsedPrice) || parsedPrice < 0) {
        alert('Please enter a valid price.')
        return
      }
      if (isNaN(parsedMrp) || parsedMrp < 0) {
        alert('Please enter a valid MRP.')
        return
      }
      
      let unitsPerCase = 1
      if (form.specifications?.['Units per Case']) {
        unitsPerCase = parseInt(form.specifications['Units per Case'], 10) || 1
      } else {
        const descMatch = String(form.description || '').match(/1\s*Unit\s*=\s*(\d+)\s*Pieces/i)
        if (descMatch) {
          unitsPerCase = parseInt(descMatch[1], 10) || 1
        }
      }
      
      const totalMrp = parsedMrp * unitsPerCase
      if (totalMrp < parsedPrice) {
        if (!window.confirm(`Warning: The total MRP (₹${totalMrp.toFixed(2)} for ${unitsPerCase} pieces) is less than the selling price (₹${parsedPrice.toFixed(2)}). Are you sure you want to save?`)) {
          return
        }
      }

      if (isNaN(parsedStock) || parsedStock < 0) {
        alert('Please enter a valid stock level.')
        return
      }

      let currentSku = form.sku.trim()
      if (!currentSku) {
        const brand = deriveBrand(form.name)
        const catCode = form.category ? form.category.slice(0, 3).toUpperCase() : 'GEN'
        const sizeMatch = form.name.match(/(\d+)\s*(ml|l|kg|g|pack)/i)
        const size = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : 'SKU'
        currentSku = `${brand}-${catCode}-${size}-${Math.floor(100 + Math.random() * 900)}`
      }

      let currentHistory = []
      if (editing) {
        const existing = products.find(p => p.id === editing)
        const meta = parseProductMetadata(existing?.description)
        currentHistory = meta.stock_history || []
        
        const oldStock = parseInt(existing?.stock || 0, 10)
        if (oldStock !== parsedStock) {
          const diff = parsedStock - oldStock
          currentHistory.push({
            timestamp: new Date().toISOString(),
            change: diff > 0 ? `+${diff}` : String(diff),
            newStock: parsedStock,
            reason: 'Form details updated',
            user: managerMode ? 'Manager' : 'Admin'
          })
        }
      } else {
        currentHistory.push({
          timestamp: new Date().toISOString(),
          change: `+${parsedStock}`,
          newStock: parsedStock,
          reason: 'Product record created',
          user: managerMode ? 'Manager' : 'Admin'
        })
      }

      const rawImages = Array.isArray(form.images) && form.images.length > 0
        ? form.images
        : (form.image_url ? [{ id: `img_${editing || 'new'}_0`, product_id: editing || '', image_url: form.image_url, is_primary: true, display_order: 0, created_at: new Date().toISOString() }] : [])

      const cleanImages = rawImages
        .filter(img => img && (typeof img === 'string' || img.image_url))
        .map((img, idx) => {
          if (typeof img === 'string') {
            return {
              id: `img_${editing || 'new'}_${idx}`,
              product_id: editing || '',
              image_url: img,
              is_primary: idx === 0,
              display_order: idx,
              created_at: new Date().toISOString()
            }
          }
          return {
            id: img.id || `img_${editing || 'new'}_${idx}`,
            product_id: editing || '',
            image_url: img.image_url,
            is_primary: Boolean(img.is_primary),
            display_order: Number(img.display_order ?? idx),
            created_at: img.created_at || new Date().toISOString()
          }
        })

      cleanImages.sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
      if (cleanImages.length > 0 && !cleanImages.some(i => i.is_primary)) {
        cleanImages[0].is_primary = true
      }

      const primaryImageUrl = cleanImages.find(i => i.is_primary)?.image_url || form.image_url || ''

      const serializedDescription = serializeProductMetadata({
        description: form.description,
        sku: currentSku,
        features: form.features,
        specifications: form.specifications,
        stock_history: currentHistory,
        status: form.status,
        expected_launch_date: form.expected_launch_date,
        banner_url: form.banner_url,
        gallery: cleanImages.map(i => i.image_url),
        images: cleanImages,
        subscribers: form.subscribers
      })

      const payload = {
        name: form.name.trim(),
        category: form.category,
        price: parsedPrice,
        mrp: parsedMrp,
        stock: parsedStock,
        description: serializedDescription,
        image_url: primaryImageUrl
      }

      const method = editing ? 'PUT' : 'POST'
      const url = managerMode
        ? `${API_BASE}/api/manager/products${editing ? `/${editing}` : ''}`
        : `${API_BASE}/api/admin/products${editing ? `/${editing}` : ''}`

      const headers = managerMode
        ? { 'Content-Type': 'application/json', 'x-manager-token': managerToken }
        : { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey }

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to save product')
      }

      setEditing(null)
      setForm(EMPTY_FORM)
      setMediaName('')
      setActiveSubTab('catalog')
      fetchProducts()
    } catch (err) {
      alert(`Error saving product: ${err.message || 'Unknown error'}`)
    }
  }

  async function handleDelete(id) {
    if (managerMode) return
    if (!window.confirm('Are you sure you want to delete this product? This action cannot be undone.')) return

    try {
      const res = await fetch(`${API_BASE}/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { 'x-admin-api-key': adminKey }
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to delete product')
      }
      fetchProducts()
    } catch (err) {
      alert(`Error deleting product: ${err.message || 'Unknown error'}`)
    }
  }

  function editProduct(product) {
    const meta = parseProductMetadata(product.description)
    const productImages = getProductImages(product)
    const primaryImg = productImages.find(i => i.is_primary)?.image_url || product.image_url || ''

    setEditing(product.id)
    setForm({
      name: product.name || '',
      category: product.category || '',
      price: String(product.price || ''),
      mrp: String(product.mrp || ''),
      stock: String(product.stock || ''),
      description: meta.description || '',
      image_url: primaryImg,
      sku: meta.sku || '',
      features: meta.features || [],
      specifications: meta.specifications || {},
      status: meta.status || 'available',
      expected_launch_date: meta.expected_launch_date || '',
      banner_url: meta.banner_url || '',
      gallery: productImages.map(i => i.image_url),
      images: productImages,
      subscribers: meta.subscribers || []
    })
    setMediaName(productImages.length > 0 ? `${productImages.length} images` : (product.image_url ? 'Saved image' : ''))
    setActiveSubTab('studio')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function startNewProduct() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setMediaName('')
    setActiveSubTab('studio')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function quickUpdateStock(product, newStock, reason = 'Quick inventory adjust') {
    if (newStock < 0 || isNaN(newStock)) return
    try {
      const meta = parseProductMetadata(product.description)
      const oldStock = parseInt(product.stock || 0, 10)
      const diff = newStock - oldStock
      if (diff === 0) return

      const updatedHistory = [...(meta.stock_history || [])]
      updatedHistory.push({
        timestamp: new Date().toISOString(),
        change: diff > 0 ? `+${diff}` : String(diff),
        newStock,
        reason,
        user: managerMode ? 'Manager' : 'Admin'
      })

      const serializedDesc = serializeProductMetadata({
        ...meta,
        stock_history: updatedHistory
      })

      const payload = {
        name: product.name,
        category: product.category,
        price: parseFloat(product.price),
        stock: newStock,
        description: serializedDesc,
        image_url: product.image_url
      }

      const url = managerMode
        ? `${API_BASE}/api/manager/products/${product.id}`
        : `${API_BASE}/api/admin/products/${product.id}`

      const headers = managerMode
        ? { 'Content-Type': 'application/json', 'x-manager-token': managerToken }
        : { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey }

      const res = await fetch(url, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to update stock')
      }

      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock: newStock, description: serializedDesc } : p))
    } catch (err) {
      alert(`Error updating stock: ${err.message || 'Unknown error'}`)
    }
  }

  const openAdjustModal = (product) => {
    setAdjustModalProduct(product)
    setAdjustTargetStock(String(product.stock))
    setAdjustReason('Inventory audit correction')
    setAdjustCustomReason('')
  }

  const handleAdjustSubmit = async (e) => {
    e.preventDefault()
    if (!adjustModalProduct) return
    const newStock = parseInt(adjustTargetStock, 10)
    if (isNaN(newStock) || newStock < 0) {
      alert('Enter a valid stock number.')
      return
    }
    const finalReason = adjustReason === 'Other' ? adjustCustomReason.trim() : adjustReason
    if (!finalReason) {
      alert('Provide a reason for the adjustment.')
      return
    }
    await quickUpdateStock(adjustModalProduct, newStock, finalReason)
    setAdjustModalProduct(null)
  }

  const openBulkModal = () => {
    const initial = {}
    products.forEach(p => { initial[p.id] = 0 })
    setBulkAdjustments(initial)
    setBulkReason('Weekly stock replenishment')
    setShowBulkModal(true)
  }

  const handleBulkChange = (prodId, val) => {
    const num = parseInt(val, 10)
    setBulkAdjustments(prev => ({
      ...prev,
      [prodId]: isNaN(num) ? 0 : num
    }))
  }

  const handleBulkSubmit = async () => {
    const editsToRun = Object.keys(bulkAdjustments).filter(id => bulkAdjustments[id] !== 0)
    if (editsToRun.length === 0) {
      setShowBulkModal(false)
      return
    }
    const finalReason = bulkReason.trim() || 'Bulk stock adjust'

    setLoading(true)
    try {
      for (const prodId of editsToRun) {
        const prod = products.find(p => p.id === prodId)
        if (!prod) continue
        const offset = bulkAdjustments[prodId]
        const currentStock = parseInt(prod.stock || 0, 10)
        const nextStock = Math.max(0, currentStock + offset)
        await quickUpdateStock(prod, nextStock, finalReason)
      }
      setShowBulkModal(false)
    } catch (err) {
      alert(`Error in bulk adjustments: ${err.message}`)
    } finally {
      setLoading(false)
      fetchProducts()
    }
  }

  const handleAutoGenerateSku = () => {
    const brand = deriveBrand(form.name)
    const catCode = form.category ? form.category.slice(0, 3).toUpperCase() : 'GEN'
    const sizeMatch = form.name.match(/(\d+)\s*(ml|l|kg|g|pack)/i)
    const size = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : 'SKU'
    const generated = `${brand}-${catCode}-${size}-${Math.floor(100 + Math.random() * 900)}`
    setForm(prev => ({ ...prev, sku: generated }))
  }

  const handleAddFeature = () => {
    const text = featureInput.trim()
    if (!text) return
    setForm(prev => ({ ...prev, features: [...prev.features, text] }))
    setFeatureInput('')
  }

  const handleApplyTemplateFeature = (val) => {
    if (form.features.includes(val)) return
    setForm(prev => ({ ...prev, features: [...prev.features, val] }))
  }

  const startEditFeature = (idx, text) => {
    setEditingFeatureIndex(idx)
    setEditingFeatureText(text)
  }

  const saveEditFeature = (idx) => {
    const text = editingFeatureText.trim()
    if (!text) return
    setForm(prev => {
      const next = [...prev.features]
      next[idx] = text
      return { ...prev, features: next }
    })
    setEditingFeatureIndex(-1)
  }

  const handleMoveFeature = (idx, dir) => {
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= form.features.length) return
    setForm(prev => {
      const next = [...prev.features]
      const temp = next[idx]
      next[idx] = next[targetIdx]
      next[targetIdx] = temp
      return { ...prev, features: next }
    })
  }

  const handleAddSpec = () => {
    const key = specKeyInput.trim()
    const val = specValInput.trim()
    if (!key || !val) return
    setForm(prev => ({
      ...prev,
      specifications: { ...prev.specifications, [key]: val }
    }))
    setSpecKeyInput('')
    setSpecValInput('')
  }

  const handleDeleteSpec = (key) => {
    setForm(prev => {
      const next = { ...prev.specifications }
      delete next[key]
      return { ...prev, specifications: next }
    })
  }

  function compressImage(dataUrl, maxWidth = 800, maxHeight = 800, quality = 0.82) {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        if (width > maxWidth) {
          height = (height * maxWidth) / width
          width = maxWidth
        }
        if (height > maxHeight) {
          width = (width * maxHeight) / height
          height = maxHeight
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(dataUrl)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.onerror = () => resolve(dataUrl)
      img.src = dataUrl
    })
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }

  async function handleMultipleMediaFiles(files) {
    if (!files || !files.length) return
    const validExtensions = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
    const addedImages = []

    for (const file of Array.from(files)) {
      if (!validExtensions.includes(file.type.toLowerCase())) {
        alert(`Skipped "${file.name}": Only JPG, JPEG, PNG, and WebP formats are supported.`)
        continue
      }
      if (file.size > 5 * 1024 * 1024) {
        alert(`Skipped "${file.name}": File size exceeds 5MB limit.`)
        continue
      }
      try {
        const rawData = await fileToDataUrl(file)
        const compressed = await compressImage(rawData)
        addedImages.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          product_id: editing || '',
          image_url: compressed,
          is_primary: false,
          display_order: 999,
          created_at: new Date().toISOString()
        })
      } catch (err) {
        console.error('Failed to compress image:', file.name, err)
      }
    }

    if (addedImages.length > 0) {
      setForm(prev => {
        const existingImages = Array.isArray(prev.images) && prev.images.length > 0
          ? [...prev.images]
          : (prev.image_url ? [{ id: `img_${editing || 'new'}_0`, product_id: editing || '', image_url: prev.image_url, is_primary: true, display_order: 0, created_at: new Date().toISOString() }] : [])

        const combined = [...existingImages, ...addedImages]
        if (!combined.some(i => i.is_primary) && combined.length > 0) {
          combined[0].is_primary = true
        }
        combined.forEach((img, i) => { img.display_order = i })
        const primaryImg = combined.find(i => i.is_primary)?.image_url || combined[0]?.image_url || ''

        return {
          ...prev,
          images: combined,
          gallery: combined.map(i => i.image_url),
          image_url: primaryImg
        }
      })
      setMediaName(`${addedImages.length} new image(s) added`)
    }
  }

  function setAsPrimaryImage(id) {
    setForm(prev => {
      const currentList = Array.isArray(prev.images) ? [...prev.images] : []
      const updated = currentList.map(img => ({
        ...img,
        is_primary: img.id === id
      }))
      const primaryUrl = updated.find(i => i.id === id)?.image_url || prev.image_url
      return {
        ...prev,
        images: updated,
        image_url: primaryUrl,
        gallery: updated.map(i => i.image_url)
      }
    })
  }

  function reorderImage(fromIndex, toIndex) {
    setForm(prev => {
      const list = Array.isArray(prev.images) ? [...prev.images] : []
      if (toIndex < 0 || toIndex >= list.length) return prev
      const [moved] = list.splice(fromIndex, 1)
      list.splice(toIndex, 0, moved)
      list.forEach((img, i) => { img.display_order = i })
      const primaryUrl = list.find(i => i.is_primary)?.image_url || list[0]?.image_url || prev.image_url
      return {
        ...prev,
        images: list,
        image_url: primaryUrl,
        gallery: list.map(i => i.image_url)
      }
    })
  }

  function deleteImage(id) {
    setForm(prev => {
      const list = (prev.images || []).filter(img => img.id !== id)
      if (list.length > 0 && !list.some(i => i.is_primary)) {
        list[0].is_primary = true
      }
      list.forEach((img, i) => { img.display_order = i })
      const primaryUrl = list.find(i => i.is_primary)?.image_url || (list[0]?.image_url || '')
      return {
        ...prev,
        images: list,
        image_url: primaryUrl,
        gallery: list.map(i => i.image_url)
      }
    })
  }

  async function replaceImage(id, file) {
    if (!file) return
    const validExtensions = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
    if (!validExtensions.includes(file.type.toLowerCase())) {
      alert('Only JPG, JPEG, PNG, and WebP formats are supported.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('File size exceeds 5MB limit.')
      return
    }
    try {
      const rawData = await fileToDataUrl(file)
      const compressed = await compressImage(rawData)
      setForm(prev => {
        const list = (prev.images || []).map(img => {
          if (img.id === id) {
            return { ...img, image_url: compressed }
          }
          return img
        })
        const primaryUrl = list.find(i => i.is_primary)?.image_url || list[0]?.image_url || prev.image_url
        return {
          ...prev,
          images: list,
          image_url: primaryUrl,
          gallery: list.map(i => i.image_url)
        }
      })
    } catch (err) {
      console.error('Failed to replace image:', err)
    }
  }

  async function handleUrlImport() {
    const url = imageUrlInput.trim()
    if (!url) return
    setUrlLoading(true)
    setUrlError('')
    try {
      const res = await fetch(`${API_BASE}/api/admin/proxy-image?url=${encodeURIComponent(url)}`, {
        headers: { 'x-admin-api-key': adminKey }
      })
      if (!res.ok) throw new Error('Failed to fetch image via proxy.')
      const blob = await res.blob()
      const rawData = await fileToDataUrl(blob)
      const compressed = await compressImage(rawData)
      const newImg = {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        product_id: editing || '',
        image_url: compressed,
        is_primary: false,
        display_order: 999,
        created_at: new Date().toISOString()
      }
      setForm(prev => {
        const existingImages = Array.isArray(prev.images) && prev.images.length > 0
          ? [...prev.images]
          : (prev.image_url ? [{ id: `img_${editing || 'new'}_0`, product_id: editing || '', image_url: prev.image_url, is_primary: true, display_order: 0, created_at: new Date().toISOString() }] : [])
        const combined = [...existingImages, newImg]
        if (!combined.some(i => i.is_primary) && combined.length > 0) {
          combined[0].is_primary = true
        }
        combined.forEach((img, i) => { img.display_order = i })
        const primaryImg = combined.find(i => i.is_primary)?.image_url || combined[0]?.image_url || ''
        return {
          ...prev,
          images: combined,
          image_url: primaryImg,
          gallery: combined.map(i => i.image_url)
        }
      })
      setMediaName('Imported URL image added')
      setImageUrlInput('')
    } catch (err) {
      setUrlError(err.message || 'Could not proxy image.')
    } finally {
      setUrlLoading(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 24, fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}>

      {/* ── TOP KPI METRICS COMMAND DECK ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
        
        {/* KPI 1: Total Catalog Items */}
        <div 
          onClick={() => { setActiveSubTab('catalog'); setStockStatusFilter('all'); setOfferFilter('all'); }}
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
            borderRadius: 18,
            padding: '18px 20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.04)',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            position: 'relative',
            overflow: 'hidden'
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.borderColor = '#4f46e5' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#e2e8f0' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Total Catalog</span>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📦</div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, color: '#0f172a', marginTop: 10, letterSpacing: '-0.5px' }}>
            {metrics.total} <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>SKUs</span>
          </div>
          <div style={{ fontSize: 12, color: '#059669', fontWeight: 700, marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>●</span> {metrics.activeProducts} Live & Available
          </div>
        </div>

        {/* KPI 2: Inventory Valuation */}
        <div 
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
            borderRadius: 18,
            padding: '18px 20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.04)',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Stock Valuation</span>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>💰</div>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#059669', marginTop: 10, letterSpacing: '-0.5px' }}>
            {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(metrics.totalVal)}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, marginTop: 6 }}>
            Total Warehouse Asset Worth
          </div>
        </div>

        {/* KPI 3: Low Stock Alerts */}
        <div 
          onClick={() => { setActiveSubTab('catalog'); setStockStatusFilter('low'); }}
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #fffbeb 100%)',
            borderRadius: 18,
            padding: '18px 20px',
            border: stockStatusFilter === 'low' ? '2px solid #d97706' : '1px solid #fef3c7',
            boxShadow: '0 4px 20px -2px rgba(217, 119, 6, 0.08)',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Low Stock</span>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>⚠️</div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, color: '#b45309', marginTop: 10, letterSpacing: '-0.5px' }}>
            {metrics.lowStock} <span style={{ fontSize: 13, fontWeight: 600 }}>items</span>
          </div>
          <div style={{ fontSize: 12, color: metrics.lowStock > 0 ? '#b45309' : '#059669', fontWeight: 700, marginTop: 6 }}>
            {metrics.lowStock > 0 ? 'Action required (≤50 units)' : 'All inventory healthy'}
          </div>
        </div>

        {/* KPI 4: Out of Stock */}
        <div 
          onClick={() => { setActiveSubTab('catalog'); setStockStatusFilter('out'); }}
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #fef2f2 100%)',
            borderRadius: 18,
            padding: '18px 20px',
            border: stockStatusFilter === 'out' ? '2px solid #dc2626' : '1px solid #fee2e2',
            boxShadow: '0 4px 20px -2px rgba(220, 38, 38, 0.08)',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Out of Stock</span>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🚨</div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, color: '#dc2626', marginTop: 10, letterSpacing: '-0.5px' }}>
            {metrics.outOfStock} <span style={{ fontSize: 13, fontWeight: 600 }}>items</span>
          </div>
          <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 700, marginTop: 6 }}>
            {metrics.outOfStock > 0 ? 'Replenishment needed' : 'Zero stockouts'}
          </div>
        </div>

        {/* KPI 5: Active Slab Deals & Best Sellers */}
        <div 
          onClick={() => { setActiveSubTab('catalog'); setOfferFilter('slabs_only'); }}
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)',
            borderRadius: 18,
            padding: '18px 20px',
            border: offerFilter === 'slabs_only' ? '2px solid #ea580c' : '1px solid #ffedd5',
            boxShadow: '0 4px 20px -2px rgba(234, 88, 12, 0.08)',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.6px' }}>Offers & Slabs</span>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ffedd5', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🔥</div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, color: '#ea580c', marginTop: 10, letterSpacing: '-0.5px' }}>
            {metrics.withSlabs} <span style={{ fontSize: 13, fontWeight: 600 }}>active deals</span>
          </div>
          <div style={{ fontSize: 12, color: '#c2410c', fontWeight: 700, marginTop: 6 }}>
            ⭐ {metrics.bestSellers} Best Sellers
          </div>
        </div>

      </div>

      {/* ── SEGMENTED TOP NAV SWITCHER ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div style={{
          display: 'inline-flex',
          background: '#f1f5f9',
          padding: 4,
          borderRadius: 14,
          border: '1px solid #e2e8f0',
          gap: 4
        }}>
          <button
            type="button"
            onClick={() => setActiveSubTab('catalog')}
            style={{
              padding: '10px 18px',
              borderRadius: 10,
              border: 0,
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
              background: activeSubTab === 'catalog' ? '#fff' : 'transparent',
              color: activeSubTab === 'catalog' ? '#0f172a' : '#64748b',
              boxShadow: activeSubTab === 'catalog' ? '0 4px 12px rgba(15,23,42,0.08)' : 'none',
              transition: 'all 0.18s ease',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <span>📋</span> Catalog Index <span style={{ fontSize: 11, background: activeSubTab === 'catalog' ? '#e0e7ff' : '#e2e8f0', color: activeSubTab === 'catalog' ? '#4338ca' : '#475569', padding: '2px 7px', borderRadius: 999 }}>{metrics.total}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeSubTab !== 'studio') startNewProduct()
              else setActiveSubTab('studio')
            }}
            style={{
              padding: '10px 18px',
              borderRadius: 10,
              border: 0,
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
              background: activeSubTab === 'studio' ? '#fff' : 'transparent',
              color: activeSubTab === 'studio' ? '#0f172a' : '#64748b',
              boxShadow: activeSubTab === 'studio' ? '0 4px 12px rgba(15,23,42,0.08)' : 'none',
              transition: 'all 0.18s ease',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <span>⚡</span> Product Studio {editing && <span style={{ fontSize: 10, background: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: 6 }}>Editing</span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('inventory')}
            style={{
              padding: '10px 18px',
              borderRadius: 10,
              border: 0,
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
              background: activeSubTab === 'inventory' ? '#fff' : 'transparent',
              color: activeSubTab === 'inventory' ? '#0f172a' : '#64748b',
              boxShadow: activeSubTab === 'inventory' ? '0 4px 12px rgba(15,23,42,0.08)' : 'none',
              transition: 'all 0.18s ease',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <span>📊</span> Stock & Inventory Control
          </button>
        </div>

        {/* Action Button: Create New Product */}
        <button
          type="button"
          onClick={startNewProduct}
          style={{
            padding: '10px 20px',
            borderRadius: 12,
            background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
            color: '#fff',
            border: 0,
            fontSize: 13,
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 4px 14px rgba(79, 70, 229, 0.35)',
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
          onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
        >
          <span>+</span> Create New Product
        </button>
      </div>

      {/* ── VIEW 1: ADVANCED CATALOG EXPLORER (TABLE / GRID) ── */}
      {activeSubTab === 'catalog' && (
        <div style={{ display: 'grid', gap: 18 }}>

          {/* Advanced Filter Toolbar */}
          <div style={{
            background: '#fff',
            borderRadius: 20,
            padding: 18,
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.03)',
            display: 'grid',
            gap: 14
          }}>
            {/* Search + View Toggle row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 280px' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 16, color: '#94a3b8' }}>🔍</span>
                <input
                  placeholder="Search products by name, brand, SKU..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 36px 11px 40px',
                    borderRadius: 12,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    fontWeight: 500,
                    outline: 'none',
                    background: '#f8fafc',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.2s'
                  }}
                  onFocus={e => { e.target.style.borderColor = '#4f46e5'; e.target.style.background = '#fff' }}
                  onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.background = '#f8fafc' }}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: '#94a3b8', cursor: 'pointer', fontSize: 16 }}
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Controls: Sort + View Layout */}
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                {/* Sorting */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>Sort:</span>
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value)}
                    style={{
                      width: 'auto',
                      minWidth: 170,
                      padding: '7px 12px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      color: '#0f172a',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      outline: 'none',
                      boxShadow: 'none'
                    }}
                  >
                    <option value="sales-desc">Top Sales / Best Sellers</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="stock-desc">Stock: High to Low</option>
                    <option value="stock-asc">Stock: Low to High</option>
                    <option value="name-asc">Name: A to Z</option>
                    <option value="newest">Newest Added</option>
                  </select>
                </div>

                {/* View layout switch (Table vs Grid) */}
                <div style={{
                  display: 'flex',
                  background: '#f1f5f9',
                  padding: 3,
                  borderRadius: 10,
                  border: '1px solid #e2e8f0'
                }}>
                  <button
                    type="button"
                    onClick={() => setViewLayout('table')}
                    title="Table View"
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: 0,
                      background: viewLayout === 'table' ? '#fff' : 'transparent',
                      color: viewLayout === 'table' ? '#0f172a' : '#64748b',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: viewLayout === 'table' ? '0 2px 5px rgba(0,0,0,0.06)' : 'none'
                    }}
                  >
                    ☰ Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout('grid')}
                    title="Grid Cards View"
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: 0,
                      background: viewLayout === 'grid' ? '#fff' : 'transparent',
                      color: viewLayout === 'grid' ? '#0f172a' : '#64748b',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: viewLayout === 'grid' ? '0 2px 5px rgba(0,0,0,0.06)' : 'none'
                    }}
                  >
                    ⊞ Grid
                  </button>
                </div>

                {/* Clear filter indicator if KPI card filter is active */}
                {(stockStatusFilter !== 'all' || offerFilter !== 'all' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setStockStatusFilter('all')
                      setOfferFilter('all')
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 8,
                      border: '1px solid #fecaca',
                      background: '#fef2f2',
                      color: '#dc2626',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    ✕ Reset
                  </button>
                )}
              </div>
            </div>

            {/* Filter Results Summary */}
            <div style={{ fontSize: 12, color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Showing <strong>{filteredCatalogueProducts.length}</strong> of <strong>{parsedProductsList.length}</strong> products</span>
              {filteredCatalogueProducts.length === 0 && (
                <span style={{ color: '#ea580c', fontWeight: 700 }}>No products matched your search / filters</span>
              )}
            </div>
          </div>

          {/* ── LAYOUT A: MODERN ENTERPRISE DATA TABLE ── */}
          {viewLayout === 'table' ? (
            <div style={{
              background: '#fff',
              borderRadius: 20,
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
              boxShadow: '0 4px 25px -2px rgba(15, 23, 42, 0.04)'
            }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Product</th>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Category & Brand</th>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Pricing & Margin</th>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Stock & Health</th>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Badges & Offers</th>
                      <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCatalogueProducts.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>
                          <div style={{ fontSize: 32, marginBottom: 8 }}>🔍</div>
                          <div style={{ fontWeight: 700, fontSize: 15, color: '#475569' }}>No products match your criteria</div>
                          <div style={{ fontSize: 13, marginTop: 4 }}>Try clearing search queries or relaxing filter selections.</div>
                        </td>
                      </tr>
                    ) : (
                      filteredCatalogueProducts.map(p => {
                        const status = p.parsedMeta.status || (p.stockNum > 0 ? 'available' : 'out_of_stock')
                        return (
                          <tr
                            key={p.id}
                            style={{
                              borderBottom: '1px solid #f1f5f9',
                              transition: 'background 0.15s ease'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                            onMouseLeave={e => e.currentTarget.style.background = '#fff'}
                          >
                            {/* Product Info */}
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                <div 
                                  onClick={() => setQuickViewProduct(p)}
                                  style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: 12,
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    position: 'relative',
                                    flexShrink: 0,
                                    cursor: 'pointer'
                                  }}
                                  title="Click to view full preview"
                                >
                                  {p.image_url ? (
                                    <img src={p.image_url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                  ) : (
                                    <span style={{ fontSize: 20 }}>🥤</span>
                                  )}
                                  {p.images.length > 1 && (
                                    <span style={{
                                      position: 'absolute',
                                      bottom: 2,
                                      right: 2,
                                      fontSize: 9,
                                      fontWeight: 900,
                                      background: 'rgba(15,23,42,0.85)',
                                      color: '#fff',
                                      padding: '1px 4px',
                                      borderRadius: 4
                                    }}>
                                      {p.images.length}
                                    </span>
                                  )}
                                </div>
                                <div style={{ minWidth: 160 }}>
                                  <div 
                                    onClick={() => setQuickViewProduct(p)}
                                    style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', cursor: 'pointer' }}
                                    onMouseEnter={e => e.currentTarget.style.color = '#4f46e5'}
                                    onMouseLeave={e => e.currentTarget.style.color = '#0f172a'}
                                  >
                                    {p.name}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                    <span style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace', background: '#f1f5f9', padding: '1px 6px', borderRadius: 4 }}>
                                      {p.parsedMeta.sku || 'NO-SKU'}
                                    </span>
                                    {p.totalSold > 0 && (
                                      <span style={{ fontSize: 11, color: '#059669', fontWeight: 600 }}>
                                        {p.totalSold} sold
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Category & Brand */}
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>{p.category}</div>
                              <div style={{ display: 'inline-block', marginTop: 4, padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: '#f1f5f9', color: '#475569' }}>
                                {p.brand}
                              </div>
                            </td>

                            {/* Pricing & Margin */}
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
                                ₹{p.priceNum.toFixed(2)}
                              </div>
                              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                MRP: ₹{p.mrpNum.toFixed(2)}/pc
                              </div>
                              {p.marginPct !== null && p.marginPct > 0 && (
                                <div style={{ fontSize: 10, fontWeight: 800, color: '#059669', marginTop: 2 }}>
                                  +{p.marginPct}% Retail Margin
                                </div>
                              )}
                            </td>

                            {/* Stock & Health */}
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{
                                  fontSize: 14,
                                  fontWeight: 900,
                                  color: p.stockNum > 50 ? '#059669' : p.stockNum > 0 ? '#d97706' : '#dc2626'
                                }}>
                                  {p.stockNum}
                                </span>
                                <span style={{ fontSize: 11, color: '#64748b' }}>units</span>
                              </div>
                              <div style={{ marginTop: 4 }}>
                                {p.stockNum > 50 ? (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#ecfdf5', color: '#059669', padding: '2px 6px', borderRadius: 4 }}>Healthy Stock</span>
                                ) : p.stockNum > 0 ? (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#fffbeb', color: '#b45309', padding: '2px 6px', borderRadius: 4 }}>Low Stock</span>
                                ) : (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#fef2f2', color: '#dc2626', padding: '2px 6px', borderRadius: 4 }}>Out of Stock</span>
                                )}
                              </div>
                            </td>

                            {/* Badges & Offers */}
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                                {status === 'coming_soon' ? (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#eff6ff', color: '#1d4ed8', padding: '2px 7px', borderRadius: 6 }}>🚀 Coming Soon</span>
                                ) : status === 'inactive' ? (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#f1f5f9', color: '#64748b', padding: '2px 7px', borderRadius: 6 }}>⚪ Inactive</span>
                                ) : (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#ecfdf5', color: '#047857', padding: '2px 7px', borderRadius: 6 }}>🟢 Active</span>
                                )}

                                {p.slabs.length > 0 && (
                                  <span style={{ fontSize: 10, fontWeight: 800, background: '#fff7ed', color: '#ea580c', padding: '2px 7px', borderRadius: 6, border: '1px solid #fed7aa' }}>
                                    🔥 {p.slabs.length} Bulk Slab{p.slabs.length === 1 ? '' : 's'}
                                  </span>
                                )}

                                {p.isBest && (
                                  <span
                                    title={p.bestSellerExpiresAt ? `Active 24h Best Seller (valid until ${new Date(p.bestSellerExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : 'Active 24h Best Seller'}
                                    style={{ fontSize: 10, fontWeight: 800, background: '#fef3c7', color: '#b45309', padding: '2px 7px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'help' }}
                                  >
                                    ⭐ Best Seller
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Actions */}
                            <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                <button
                                  type="button"
                                  onClick={() => setQuickViewProduct(p)}
                                  title="Quick View Details"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: 8,
                                    border: '1px solid #e2e8f0',
                                    background: '#fff',
                                    color: '#334155',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                  onMouseEnter={e => e.currentTarget.style.borderColor = '#4f46e5'}
                                  onMouseLeave={e => e.currentTarget.style.borderColor = '#e2e8f0'}
                                >
                                  👁️ View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => editProduct(p)}
                                  title="Edit Product in Studio"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    color: '#0f172a',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                  onMouseEnter={e => { e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = '#4338ca' }}
                                  onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#0f172a' }}
                                >
                                  ✏️ Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openAdjustModal(p)}
                                  title="Adjust Stock"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    fontSize: 12,
                                    cursor: 'pointer'
                                  }}
                                >
                                  📦
                                </button>
                                {!managerMode && (
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(p.id)}
                                    title="Delete Product"
                                    style={{
                                      padding: '6px 10px',
                                      borderRadius: 8,
                                      border: '1px solid #fecaca',
                                      background: '#fef2f2',
                                      color: '#dc2626',
                                      fontSize: 12,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    🗑️
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ── LAYOUT B: MODERN CARDS GRID VIEW ── */
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 20
            }}>
              {filteredCatalogueProducts.map(p => {
                const status = p.parsedMeta.status || (p.stockNum > 0 ? 'available' : 'out_of_stock')
                return (
                  <div
                    key={p.id}
                    style={{
                      background: '#fff',
                      borderRadius: 20,
                      border: '1px solid #e2e8f0',
                      overflow: 'hidden',
                      boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.04)',
                      display: 'flex',
                      flexDirection: 'column',
                      transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                    onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = '0 12px 30px -4px rgba(15, 23, 42, 0.1)' }}
                    onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 20px -2px rgba(15, 23, 42, 0.04)' }}
                  >
                    {/* Card Top Image Box */}
                    <div style={{
                      height: 180,
                      background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 16,
                      borderBottom: '1px solid #f1f5f9'
                    }}>
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
                      ) : (
                        <span style={{ fontSize: 42 }}>🥤</span>
                      )}

                      <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {status === 'coming_soon' ? (
                          <span style={{ fontSize: 10, fontWeight: 800, background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: 999 }}>🚀 Coming Soon</span>
                        ) : p.stockNum > 50 ? (
                          <span style={{ fontSize: 10, fontWeight: 800, background: '#ecfdf5', color: '#059669', padding: '3px 8px', borderRadius: 999 }}>{p.stockNum} Available</span>
                        ) : p.stockNum > 0 ? (
                          <span style={{ fontSize: 10, fontWeight: 800, background: '#fffbeb', color: '#b45309', padding: '3px 8px', borderRadius: 999 }}>{p.stockNum} Low Stock</span>
                        ) : (
                          <span style={{ fontSize: 10, fontWeight: 800, background: '#fef2f2', color: '#dc2626', padding: '3px 8px', borderRadius: 999 }}>Out of Stock</span>
                        )}
                      </div>

                      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 4, flexDirection: 'column', alignItems: 'flex-end' }}>
                        {p.isBest && (
                          <span
                            title={p.bestSellerExpiresAt ? `Active 24h Best Seller (valid until ${new Date(p.bestSellerExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : 'Active 24h Best Seller'}
                            style={{ fontSize: 10, fontWeight: 800, background: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: 6, boxShadow: '0 2px 5px rgba(0,0,0,0.06)', cursor: 'help' }}
                          >
                            ⭐ Best Seller
                          </span>
                        )}
                        {p.slabs.length > 0 && (
                          <span style={{ fontSize: 10, fontWeight: 800, background: '#ffedd5', color: '#ea580c', padding: '3px 8px', borderRadius: 6, border: '1px solid #fed7aa' }}>
                            🔥 {p.slabs.length} Slabs
                          </span>
                        )}
                        {p.images.length > 1 && (
                          <span style={{ fontSize: 10, fontWeight: 800, background: 'rgba(15,23,42,0.85)', color: '#fff', padding: '2px 6px', borderRadius: 6 }}>
                            📸 {p.images.length}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Content Body */}
                    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', flex: 1, gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{p.category}</span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#4f46e5', background: '#eef2ff', padding: '2px 6px', borderRadius: 4 }}>{p.brand}</span>
                      </div>

                      <div 
                        onClick={() => setQuickViewProduct(p)}
                        style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', cursor: 'pointer', lineHeight: 1.3 }}
                      >
                        {p.name}
                      </div>

                      <div style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace' }}>
                        SKU: {p.parsedMeta.sku || 'N/A'}
                      </div>

                      <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                        <div>
                          <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>₹{p.priceNum.toFixed(2)}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>MRP: ₹{p.mrpNum.toFixed(2)}</div>
                        </div>
                        {p.marginPct !== null && p.marginPct > 0 && (
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#059669', background: '#ecfdf5', padding: '3px 8px', borderRadius: 6 }}>
                            +{p.marginPct}% Margin
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 6, marginTop: 10 }}>
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(p)}
                          style={{ padding: '8px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          👁️ View
                        </button>
                        <button
                          type="button"
                          onClick={() => editProduct(p)}
                          style={{ padding: '8px', borderRadius: 8, border: 0, background: '#4f46e5', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjustModal(p)}
                          title="Adjust Stock"
                          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 12, cursor: 'pointer' }}
                        >
                          📦
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

        </div>
      )}

      {/* ── VIEW 2: PRODUCT STUDIO (CREATE & EDIT FORM + BLINKIT MULTI-IMAGE) ── */}
      {activeSubTab === 'studio' && (
        <div style={{ display: 'grid', gap: 24 }}>
          
          {/* Header Bar */}
          <div style={{
            background: '#fff',
            borderRadius: 18,
            padding: '16px 22px',
            border: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12
          }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                {editing ? `Editing SKU: ${form.name || 'Untitled'}` : 'Product Creation Studio'}
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                Configure pricing, packaging, specifications, and upload multiple high-res product photos.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  setEditing(null)
                  setForm(EMPTY_FORM)
                  setActiveSubTab('catalog')
                }}
                style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#64748b', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
              >
                Back to Catalog
              </button>
              <button
                type="button"
                onClick={handleSave}
                style={{
                  padding: '9px 22px',
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
                  color: '#fff',
                  border: 0,
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: (!form.name || !form.category || !form.price || !form.mrp || !form.stock) ? 'not-allowed' : 'pointer',
                  opacity: (!form.name || !form.category || !form.price || !form.mrp || !form.stock) ? 0.6 : 1,
                  boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
                }}
              >
                {editing ? '💾 Save Updates' : '🆕 Create Product'}
              </button>
            </div>
          </div>

          {/* 2-Column Studio Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: isTablet ? '1fr' : '1.35fr 1fr', gap: 24, alignItems: 'start' }}>

            {/* Left Column: Form Panels */}
            <div style={{ display: 'grid', gap: 20 }}>
              
              {/* Panel 1: Core Details */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>1</span>
                  Core Details & Identifiers
                </div>

                <div style={{ display: 'grid', gap: 16 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.2fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Product Name *</label>
                      <input
                        placeholder="e.g. Pepsi Black 500ml Can"
                        value={form.name}
                        onChange={e => setForm({ ...form, name: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Category *</label>
                      <select
                        value={form.category}
                        onChange={e => setForm({ ...form, category: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                      >
                        <option value="">Select Category</option>
                        <option value="Beverages">Beverages</option>
                        <option value="Snacks">Snacks</option>
                        <option value="Packaged Foods">Packaged Foods</option>
                      </select>
                    </div>
                  </div>

                  {/* SKU Row */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <label style={{ fontSize: 12, fontWeight: 800, color: '#475569' }}>SKU Code (Stock Keeping Unit)</label>
                      <button
                        type="button"
                        onClick={handleAutoGenerateSku}
                        style={{ background: 'none', border: 0, color: '#4f46e5', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >
                        ✨ Auto-generate SKU
                      </button>
                    </div>
                    <input
                      placeholder="e.g. PEP-BEV-500ML-101"
                      value={form.sku}
                      onChange={e => setForm({ ...form, sku: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>

                  {/* Pricing and Stock Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Selling Price (₹) *</label>
                      <input
                        type="number"
                        placeholder="₹0.00"
                        value={form.price}
                        onChange={e => setForm({ ...form, price: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>MRP per piece (₹) *</label>
                      <input
                        type="number"
                        placeholder="₹0.00"
                        value={form.mrp}
                        onChange={e => setForm({ ...form, mrp: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Stock Units *</label>
                      <input
                        type="number"
                        placeholder="Current warehouse units"
                        value={form.stock}
                        onChange={e => setForm({ ...form, stock: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>

                  {/* Status and Launch Date */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Status</label>
                      <select
                        value={form.status || 'available'}
                        onChange={e => setForm({ ...form, status: e.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                      >
                        <option value="available">🟢 Available (Active)</option>
                        <option value="coming_soon">🚀 Coming Soon (Upcoming Launch)</option>
                        <option value="out_of_stock">🚨 Out of Stock</option>
                        <option value="inactive">⚪ Inactive (Archived)</option>
                      </select>
                    </div>

                    {form.status === 'coming_soon' && (
                      <div>
                        <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 800, color: '#475569' }}>Expected Launch Date</label>
                        <input
                          type="date"
                          value={form.expected_launch_date || ''}
                          onChange={e => setForm({ ...form, expected_launch_date: e.target.value })}
                          style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Panel 2: Description & AI Auto-Detection */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>2</span>
                  Description & Packaging Content
                </div>

                <textarea
                  placeholder="e.g. Crisp and refreshing carbonated beverage. 1 Unit = 24 Cans (24 x 330ml)"
                  value={form.description}
                  onChange={e => {
                    const val = e.target.value
                    const units = extractUnitsPerCaseFromText(val)
                    setForm(prev => {
                      const nextSpecs = { ...prev.specifications }
                      if (units !== null) nextSpecs['Units per Case'] = String(units)
                      return {
                        ...prev,
                        description: val,
                        specifications: nextSpecs
                      }
                    })
                  }}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, minHeight: 80, resize: 'vertical', outline: 'none', boxSizing: 'border-box' }}
                />

                {(() => {
                  const extracted = extractUnitsPerCaseFromText(form.description)
                  if (!extracted) return null
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 12, color: '#16a34a', fontWeight: 600 }}>
                      <span>✨ AI auto-detected packaging:</span>
                      <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 6, fontWeight: 800 }}>
                        {extracted}
                      </span>
                    </div>
                  )
                })()}
              </div>

              {/* Panel 3: Key Features Builder */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 26, height: 26, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>3</span>
                    Key Features ({form.features.length})
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input
                    placeholder="Add a bullet point feature (e.g. Best Served Chilled)..."
                    value={featureInput}
                    onChange={e => setFeatureInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddFeature())}
                    style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    style={{ padding: '9px 16px', background: '#4f46e5', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    Add
                  </button>
                </div>

                {/* Suggestions */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {STANDARD_FEATURE_SUGGESTIONS.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleApplyTemplateFeature(s)}
                      style={{ padding: '4px 9px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 999, fontSize: 11, color: '#475569', fontWeight: 600, cursor: 'pointer' }}
                    >
                      + {s}
                    </button>
                  ))}
                </div>

                {/* Features List */}
                {form.features.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', padding: '12px 0' }}>No features added yet.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {form.features.map((feat, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }}>
                        {editingFeatureIndex === idx ? (
                          <input
                            value={editingFeatureText}
                            onChange={e => setEditingFeatureText(e.target.value)}
                            onBlur={() => saveEditFeature(idx)}
                            onKeyDown={e => e.key === 'Enter' && saveEditFeature(idx)}
                            autoFocus
                            style={{ flex: 1, padding: '4px 8px', borderRadius: 4, border: '1px solid #4f46e5' }}
                          />
                        ) : (
                          <span style={{ fontWeight: 600, color: '#1e293b' }}>• {feat}</span>
                        )}

                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <button type="button" onClick={() => handleMoveFeature(idx, 'up')} disabled={idx === 0} style={{ background: 'none', border: 0, cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }}>▲</button>
                          <button type="button" onClick={() => handleMoveFeature(idx, 'down')} disabled={idx === form.features.length - 1} style={{ background: 'none', border: 0, cursor: idx === form.features.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === form.features.length - 1 ? 0.3 : 1 }}>▼</button>
                          <button type="button" onClick={() => startEditFeature(idx, feat)} style={{ background: 'none', border: 0, cursor: 'pointer', color: '#4f46e5' }}>✏️</button>
                          <button type="button" onClick={() => setForm(prev => ({ ...prev, features: prev.features.filter((_, i) => i !== idx) }))} style={{ background: 'none', border: 0, cursor: 'pointer', color: '#dc2626', fontWeight: 800 }}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Panel 4: Specifications */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>4</span>
                  Product Specifications Matrix
                </div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                  <select
                    value={STANDARD_SPEC_KEYS.includes(specKeyInput) ? specKeyInput : ''}
                    onChange={e => { setSpecKeyInput(e.target.value); setSpecValInput('') }}
                    style={{ flex: '1 1 140px', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
                  >
                    <option value="">Custom key...</option>
                    {STANDARD_SPEC_KEYS.map(k => <option key={k} value={k}>{k}</option>)}
                  </select>
                  <input
                    placeholder="Specification Key"
                    value={specKeyInput}
                    onChange={e => setSpecKeyInput(e.target.value)}
                    style={{ flex: '1 1 120px', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                  />
                  <input
                    placeholder="Specification Value"
                    value={specValInput}
                    onChange={e => setSpecValInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddSpec())}
                    style={{ flex: '1 1 140px', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                  />
                  <button
                    type="button"
                    onClick={handleAddSpec}
                    style={{ padding: '8px 14px', background: '#4f46e5', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    Add
                  </button>
                </div>

                {Object.keys(form.specifications || {}).length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                    {Object.entries(form.specifications).map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}>
                        <div>
                          <div style={{ fontWeight: 800, color: '#475569' }}>{k}</div>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{v}</div>
                        </div>
                        <button type="button" onClick={() => handleDeleteSpec(k)} style={{ background: 'none', border: 0, color: '#dc2626', cursor: 'pointer', fontWeight: 800 }}>✕</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Right Column: Blinkit Multi-Photo Studio + Live Customer Preview */}
            <div style={{ display: 'grid', gap: 20 }}>
              
              {/* Blinkit Multi-Photo Studio */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>📸</span> Blinkit Multi-Image Studio
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: 6 }}>
                    {form.images?.length || (form.image_url ? 1 : 0)} Photo{form.images?.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 14 }}>
                  Add multiple angles (packaging front, back, nutrition). Mark one as <strong>★ Primary</strong> for storefront cards.
                </div>

                {/* Upload Zone */}
                <div
                  onDragOver={e => { e.preventDefault(); setIsDragging(true) }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={e => {
                    e.preventDefault()
                    setIsDragging(false)
                    if (e.dataTransfer.files) handleMultipleMediaFiles(e.dataTransfer.files)
                  }}
                  style={{
                    border: `2px dashed ${isDragging ? '#4f46e5' : '#cbd5e1'}`,
                    background: isDragging ? '#eef2ff' : '#f8fafc',
                    borderRadius: 14,
                    padding: '24px 16px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    marginBottom: 14
                  }}
                  onClick={() => document.getElementById('studio-file-upload')?.click()}
                >
                  <input
                    id="studio-file-upload"
                    type="file"
                    multiple
                    accept="image/png, image/jpeg, image/webp"
                    style={{ display: 'none' }}
                    onChange={e => handleMultipleMediaFiles(e.target.files)}
                  />
                  <div style={{ fontSize: 28, marginBottom: 4 }}>📤</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Click to Browse or Drag & Drop Multiple Images</div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Supports JPG, PNG, WebP (Max 5MB each)</div>
                </div>

                {/* URL Import */}
                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                  <input
                    placeholder="Or import from direct image URL..."
                    value={imageUrlInput}
                    onChange={e => setImageUrlInput(e.target.value)}
                    style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
                  />
                  <button
                    type="button"
                    onClick={handleUrlImport}
                    disabled={urlLoading || !imageUrlInput.trim()}
                    style={{ padding: '8px 14px', background: '#0f172a', color: '#fff', border: 0, borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {urlLoading ? 'Importing...' : 'Import'}
                  </button>
                </div>
                {urlError && <div style={{ fontSize: 11, color: '#dc2626', marginBottom: 12 }}>{urlError}</div>}

                {/* Image Gallery & Reordering */}
                {Array.isArray(form.images) && form.images.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
                    {form.images.map((img, idx) => {
                      const isPrimary = Boolean(img.is_primary)
                      return (
                        <div
                          key={img.id || idx}
                          draggable
                          onDragStart={() => setDraggedImgIndex(idx)}
                          onDragOver={e => e.preventDefault()}
                          onDrop={e => {
                            e.preventDefault()
                            if (draggedImgIndex !== null && draggedImgIndex !== idx) {
                              reorderImage(draggedImgIndex, idx)
                              setDraggedImgIndex(null)
                            }
                          }}
                          style={{
                            borderRadius: 12,
                            border: isPrimary ? '2px solid #f97316' : '1px solid #e2e8f0',
                            background: isPrimary ? '#fffbf7' : '#fff',
                            padding: 6,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            cursor: 'grab',
                            position: 'relative'
                          }}
                        >
                          <div style={{ height: 80, borderRadius: 8, background: '#f8fafc', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                            <img src={img.image_url} alt="pic" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                            <span style={{ position: 'absolute', top: 3, left: 3, fontSize: 9, fontWeight: 900, background: 'rgba(0,0,0,0.7)', color: '#fff', padding: '1px 4px', borderRadius: 3 }}>
                              #{idx + 1}
                            </span>
                            {isPrimary && (
                              <span style={{ position: 'absolute', top: 3, right: 3, fontSize: 8, fontWeight: 900, background: '#ea580c', color: '#fff', padding: '1px 4px', borderRadius: 3 }}>
                                ★ MAIN
                              </span>
                            )}
                          </div>

                          {!isPrimary ? (
                            <button
                              type="button"
                              onClick={() => setAsPrimaryImage(img.id)}
                              style={{ width: '100%', padding: '3px', fontSize: 10, fontWeight: 700, borderRadius: 4, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                            >
                              ⭐ Make Primary
                            </button>
                          ) : (
                            <div style={{ fontSize: 10, fontWeight: 800, color: '#ea580c', textAlign: 'center', padding: '3px 0' }}>
                              Primary Card Photo
                            </div>
                          )}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={() => reorderImage(idx, idx - 1)}
                              disabled={idx === 0}
                              style={{ border: 0, background: 'none', cursor: idx === 0 ? 'not-allowed' : 'pointer', fontSize: 11, opacity: idx === 0 ? 0.3 : 1 }}
                            >
                              ◀
                            </button>
                            <label style={{ fontSize: 10, color: '#4f46e5', cursor: 'pointer', fontWeight: 700 }}>
                              Replace
                              <input
                                type="file"
                                accept="image/*"
                                style={{ display: 'none' }}
                                onChange={e => e.target.files?.[0] && replaceImage(img.id, e.target.files[0])}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => deleteImage(img.id)}
                              style={{ border: 0, background: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: 800, fontSize: 12 }}
                            >
                              ✕
                            </button>
                            <button
                              type="button"
                              onClick={() => reorderImage(idx, idx + 1)}
                              disabled={idx === form.images.length - 1}
                              style={{ border: 0, background: 'none', cursor: idx === form.images.length - 1 ? 'not-allowed' : 'pointer', fontSize: 11, opacity: idx === form.images.length - 1 ? 0.3 : 1 }}
                            >
                              ▶
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Live Storefront Preview Card */}
              <div style={{ background: '#fff', borderRadius: 20, padding: 22, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a' }}>
                    🛍️ Live Customer Storefront Preview
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 800, background: '#f1f5f9', color: '#64748b', padding: '2px 6px', borderRadius: 4 }}>
                    Customer View
                  </span>
                </div>

                <div style={{
                  maxWidth: 280,
                  margin: '0 auto',
                  background: '#fff',
                  borderRadius: 18,
                  border: '1px solid #ecdcc4',
                  overflow: 'hidden',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.06)'
                }}>
                  {/* Mockup Card Image */}
                  <div style={{ height: 180, background: 'linear-gradient(180deg, #fff 0%, #fafafa 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', padding: 12 }}>
                    {(() => {
                      const imgs = form.images?.length > 0 ? form.images : (form.image_url ? [{ image_url: form.image_url }] : [])
                      const activeImg = imgs[studioPreviewActiveImg]?.image_url || imgs[0]?.image_url
                      if (activeImg) {
                        return <img src={activeImg} alt="preview" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
                      }
                      return <span style={{ fontSize: 40 }}>🥤</span>
                    })()}

                    {/* Badge */}
                    <div style={{ position: 'absolute', top: 10, left: 10 }}>
                      <span style={{ fontSize: 9, fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '3px 8px', borderRadius: 999 }}>
                        {Number(form.stock) > 0 ? `${form.stock} in stock` : 'Out of stock'}
                      </span>
                    </div>

                    {/* Pagination dots if multiple images */}
                    {form.images?.length > 1 && (
                      <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 4, background: 'rgba(255,255,255,0.85)', padding: '2px 6px', borderRadius: 10 }}>
                        {form.images.map((_, i) => (
                          <div
                            key={i}
                            onClick={() => setStudioPreviewActiveImg(i)}
                            style={{
                              width: i === studioPreviewActiveImg ? 12 : 5,
                              height: 4,
                              borderRadius: 3,
                              background: i === studioPreviewActiveImg ? '#f97316' : '#cbd5e1',
                              cursor: 'pointer'
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mockup Content */}
                  <div style={{ padding: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#f0641c', textTransform: 'uppercase' }}>{form.category || 'Category'}</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{form.name || 'Sample Product Name'}</div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                      MRP: ₹{form.mrp || '0.00'}/pc
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>₹{form.price || '0.00'}</span>
                      <button type="button" style={{ padding: '6px 12px', background: '#f0641c', color: '#fff', border: 0, borderRadius: 8, fontSize: 11, fontWeight: 800 }}>
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ── VIEW 3: INVENTORY OPERATIONS & AUDIT CONTROL ── */}
      {activeSubTab === 'inventory' && (
        <div style={{ display: 'grid', gap: 20 }}>
          
          {/* Controls Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: 18, borderRadius: 18, border: '1px solid #e2e8f0', boxShadow: '0 4px 20px -2px rgba(15,23,42,0.03)' }}>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', flex: 1 }}>
              <input
                placeholder="Search inventory by product or SKU..."
                value={inventorySearchQuery}
                onChange={e => setInventorySearchQuery(e.target.value)}
                style={{ padding: '9px 14px', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 13, minWidth: 240, outline: 'none' }}
              />
              
              <div style={{ display: 'flex', border: '1px solid #cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
                <button
                  onClick={() => setInventoryStockFilter('all')}
                  style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700, border: 0, background: inventoryStockFilter === 'all' ? '#0f172a' : '#fff', color: inventoryStockFilter === 'all' ? '#fff' : '#475569', cursor: 'pointer' }}
                >
                  All ({metrics.total})
                </button>
                <button
                  onClick={() => setInventoryStockFilter('low')}
                  style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700, border: 0, background: inventoryStockFilter === 'low' ? '#fef3c7' : '#fff', color: inventoryStockFilter === 'low' ? '#b45309' : '#475569', cursor: 'pointer' }}
                >
                  Low Stock ({metrics.lowStock})
                </button>
                <button
                  onClick={() => setInventoryStockFilter('out')}
                  style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700, border: 0, background: inventoryStockFilter === 'out' ? '#fee2e2' : '#fff', color: inventoryStockFilter === 'out' ? '#dc2626' : '#475569', cursor: 'pointer' }}
                >
                  Out of Stock ({metrics.outOfStock})
                </button>
              </div>
            </div>

            <button
              onClick={openBulkModal}
              style={{
                padding: '10px 18px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
                color: '#fff',
                border: 0,
                borderRadius: 10,
                fontWeight: 800,
                cursor: 'pointer',
                fontSize: 13,
                boxShadow: '0 4px 12px rgba(79,70,229,0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <span>📦</span> Bulk Stock Adjuster
            </button>
          </div>

          {/* Inventory Control Table */}
          <div style={{ background: '#fff', borderRadius: 20, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 25px -2px rgba(15,23,42,0.04)' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 800, borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Product Inventory</th>
                    <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Current Stock</th>
                    <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Unit Price & MRP</th>
                    <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', textAlign: 'center' }}>Quick Adjust</th>
                    <th style={{ padding: '14px 20px', fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', textAlign: 'right' }}>Audit Logs</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInventoryProducts.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ padding: 36, textAlign: 'center', color: '#94a3b8' }}>No inventory matches found.</td>
                    </tr>
                  ) : (
                    filteredInventoryProducts.map(p => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              {p.image_url ? (
                                <img src={p.image_url} alt="p" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                              ) : (
                                <span style={{ fontSize: 18 }}>🥤</span>
                              )}
                            </div>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 13, color: '#0f172a' }}>{p.name}</div>
                              <div style={{ fontSize: 11, color: '#64748b' }}>{p.category} • SKU: {p.parsedMeta.sku || 'N/A'}</div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px' }}>
                          <span style={{
                            fontSize: 14,
                            fontWeight: 900,
                            color: p.stockNum > 50 ? '#059669' : p.stockNum > 0 ? '#d97706' : '#dc2626'
                          }}>
                            {p.stockNum} Units
                          </span>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            Valuation: ₹{(p.priceNum * p.stockNum).toLocaleString('en-IN')}
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>₹{p.priceNum.toFixed(2)}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>MRP: ₹{p.mrpNum.toFixed(2)}/pc</div>
                        </td>

                        <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                            <button
                              onClick={() => quickUpdateStock(p, Math.max(0, p.stockNum - 10), 'Quick button -10')}
                              style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer', color: '#dc2626' }}
                            >
                              -10
                            </button>
                            <button
                              onClick={() => quickUpdateStock(p, Math.max(0, p.stockNum - 1), 'Quick button -1')}
                              style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                            >
                              -1
                            </button>
                            <button
                              onClick={() => openAdjustModal(p)}
                              style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                            >
                              Set Stock
                            </button>
                            <button
                              onClick={() => quickUpdateStock(p, p.stockNum + 1, 'Quick button +1')}
                              style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                            >
                              +1
                            </button>
                            <button
                              onClick={() => quickUpdateStock(p, p.stockNum + 10, 'Quick button +10')}
                              style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer', color: '#059669' }}
                            >
                              +10
                            </button>
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                          <button
                            onClick={() => setHistoryModalProduct(p)}
                            style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                          >
                            📜 History ({p.parsedMeta.stock_history?.length || 0})
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ── MODAL: QUICK VIEW PRODUCT DETAILS ── */}
      {quickViewProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', zIndex: 1200, padding: 16 }} onClick={() => setQuickViewProduct(null)}>
          <div style={{ background: '#fff', borderRadius: 24, width: '100%', maxWidth: 750, maxHeight: '90vh', overflowY: 'auto', padding: 26, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 14 }}>
              <div>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase' }}>{quickViewProduct.category} • {quickViewProduct.brand}</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 900, color: '#0f172a' }}>{quickViewProduct.name}</h3>
              </div>
              <button onClick={() => setQuickViewProduct(null)} style={{ background: 'none', border: 0, fontSize: 24, color: '#94a3b8', cursor: 'pointer' }}>×</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.3fr', gap: 24, marginTop: 20 }}>
              {/* Left Column: Photos Gallery */}
              <div>
                <div style={{ height: 220, borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'hidden' }}>
                  {quickViewProduct.images?.[quickViewActiveImg]?.image_url || quickViewProduct.image_url ? (
                    <img src={quickViewProduct.images?.[quickViewActiveImg]?.image_url || quickViewProduct.image_url} alt="view" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
                  ) : (
                    <span style={{ fontSize: 48 }}>🥤</span>
                  )}
                </div>

                {quickViewProduct.images?.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, overflowX: 'auto', paddingBottom: 4 }}>
                    {quickViewProduct.images.map((im, idx) => (
                      <div
                        key={im.id || idx}
                        onClick={() => setQuickViewActiveImg(idx)}
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 8,
                          border: idx === quickViewActiveImg ? '2px solid #4f46e5' : '1px solid #cbd5e1',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        <img src={im.image_url} alt="thumb" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Key Details */}
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: '#f8fafc', padding: 14, borderRadius: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>Selling Price</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>₹{quickViewProduct.priceNum.toFixed(2)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>MRP / Piece</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>₹{quickViewProduct.mrpNum.toFixed(2)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>Stock Level</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: quickViewProduct.stockNum > 50 ? '#059669' : '#dc2626' }}>{quickViewProduct.stockNum} units</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>Total Sold</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#4f46e5' }}>{quickViewProduct.totalSold} units</div>
                  </div>
                </div>

                {quickViewProduct.parsedMeta.description && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Description</div>
                    <div style={{ fontSize: 13, color: '#334155', marginTop: 4, lineHeight: 1.5 }}>{quickViewProduct.parsedMeta.description}</div>
                  </div>
                )}

                {quickViewProduct.parsedMeta.features?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>Key Features</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {quickViewProduct.parsedMeta.features.map((f, i) => (
                        <span key={i} style={{ fontSize: 11, background: '#f1f5f9', color: '#334155', padding: '3px 8px', borderRadius: 6, fontWeight: 600 }}>• {f}</span>
                      ))}
                    </div>
                  </div>
                )}

                {Object.keys(quickViewProduct.parsedMeta.specifications || {}).length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>Specifications</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
                      {Object.entries(quickViewProduct.parsedMeta.specifications).map(([k, v]) => (
                        <div key={k} style={{ background: '#f8fafc', padding: '4px 8px', borderRadius: 6 }}>
                          <span style={{ color: '#64748b' }}>{k}:</span> <strong style={{ color: '#0f172a' }}>{v}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, paddingTop: 16, borderTop: '1px solid #f1f5f9' }}>
              <button
                type="button"
                onClick={() => {
                  const p = quickViewProduct
                  setQuickViewProduct(null)
                  editProduct(p)
                }}
                style={{ padding: '8px 16px', background: '#4f46e5', color: '#fff', border: 0, borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
              >
                ✏️ Edit in Studio
              </button>
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SINGLE STOCK ADJUSTMENT WITH AUDIT REASON ── */}
      {adjustModalProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', zIndex: 1200 }} onClick={() => setAdjustModalProduct(null)}>
          <div style={{ background: '#fff', padding: 24, borderRadius: 20, width: '90%', maxWidth: 440, boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 900 }}>Adjust Inventory Stock</h3>
            <p style={{ margin: '0 0 16px', fontSize: 12, color: '#64748b' }}>{adjustModalProduct.name} • Current: <strong>{adjustModalProduct.stock} units</strong></p>
            
            <form onSubmit={handleAdjustSubmit} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>New Stock Count</label>
                <input
                  type="number"
                  value={adjustTargetStock}
                  onChange={e => setAdjustTargetStock(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Audit Reason</label>
                <select
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                >
                  <option value="Inventory audit correction">Inventory audit correction</option>
                  <option value="Restock shipment received">Restock shipment received</option>
                  <option value="Damaged box write-off">Damaged box write-off</option>
                  <option value="Customer return restock">Customer return restock</option>
                  <option value="Other">Other (Custom reason)</option>
                </select>
              </div>

              {adjustReason === 'Other' && (
                <div>
                  <input
                    placeholder="Type custom audit explanation..."
                    value={adjustCustomReason}
                    onChange={e => setAdjustCustomReason(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setAdjustModalProduct(null)}
                  style={{ padding: '8px 16px', border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '8px 18px', background: '#4f46e5', color: '#fff', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 800, fontSize: 13 }}
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: STOCK ADJUSTMENT AUDIT LOG VIEWER ── */}
      {historyModalProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', zIndex: 1200 }} onClick={() => setHistoryModalProduct(null)}>
          <div style={{ background: '#fff', padding: 24, borderRadius: 20, width: '90%', maxWidth: 640, maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>Inventory Audit Log</h3>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{historyModalProduct.name} • SKU: {historyModalProduct.parsedMeta.sku || 'None'}</div>
              </div>
              <button onClick={() => setHistoryModalProduct(null)} style={{ background: 'none', border: 0, fontSize: 24, color: '#94a3b8', cursor: 'pointer' }}>×</button>
            </div>

            {(!historyModalProduct.parsedMeta.stock_history || historyModalProduct.parsedMeta.stock_history.length === 0) ? (
              <div style={{ textAlign: 'center', padding: '36px 0', color: '#94a3b8', fontStyle: 'italic', fontSize: 13 }}>No audit records found for this product.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1' }}>
                      <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748b' }}>Date & Time</th>
                      <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748b' }}>Operator</th>
                      <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748b' }}>Change</th>
                      <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748b' }}>New Stock</th>
                      <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748b' }}>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyModalProduct.parsedMeta.stock_history.map((log, idx) => {
                      const isPositive = String(log.change).startsWith('+')
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 8px', color: '#64748b' }}>{new Date(log.timestamp).toLocaleString('en-IN')}</td>
                          <td style={{ padding: '10px 8px', fontWeight: 700 }}>{log.user || 'Admin'}</td>
                          <td style={{ padding: '10px 8px', textAlign: 'center', fontWeight: 800, color: isPositive ? '#059669' : '#dc2626' }}>{log.change}</td>
                          <td style={{ padding: '10px 8px', textAlign: 'center', fontWeight: 700 }}>{log.newStock}</td>
                          <td style={{ padding: '10px 8px', color: '#334155' }}>{log.reason || 'Manual Adjust'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
              <button
                onClick={() => setHistoryModalProduct(null)}
                style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: BULK INVENTORY ADJUSTER ── */}
      {showBulkModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', zIndex: 1200 }}>
          <div style={{ background: '#fff', padding: 24, borderRadius: 20, width: '90%', maxWidth: 720, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>Bulk Stock Adjustments</h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>Apply stock adjustments across multiple products simultaneously.</p>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gap: 10, paddingRight: 6 }}>
              {products.map(p => {
                const meta = parseProductMetadata(p.description)
                const currentStock = parseInt(p.stock || 0, 10)
                const currentOffset = bulkAdjustments[p.id] || 0
                const nextStock = Math.max(0, currentStock + currentOffset)

                return (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'grid', gap: 2 }}>
                      <span style={{ fontWeight: 800, fontSize: 13, color: '#0f172a' }}>{p.name}</span>
                      <span style={{ fontSize: 11, color: '#64748b' }}>SKU: {meta.sku || 'None'}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        <span>Current: <b>{currentStock}</b></span>
                        <span style={{ margin: '0 6px' }}>➔</span>
                        <span>New: <b style={{ color: nextStock !== currentStock ? '#4f46e5' : '#475569' }}>{nextStock}</b></span>
                      </div>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          onClick={() => handleBulkChange(p.id, currentOffset - 10)}
                          style={{ padding: '4px 8px', fontSize: 11, background: '#fee2e2', color: '#dc2626', border: 0, borderRadius: 6, cursor: 'pointer', fontWeight: 700 }}
                        >
                          -10
                        </button>
                        <input
                          type="number"
                          value={currentOffset === 0 ? '' : currentOffset}
                          onChange={e => handleBulkChange(p.id, e.target.value)}
                          placeholder="Offset"
                          style={{ width: 70, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13, textAlign: 'center' }}
                        />
                        <button
                          onClick={() => handleBulkChange(p.id, currentOffset + 10)}
                          style={{ padding: '4px 8px', fontSize: 11, background: '#dcfce7', color: '#16a34a', border: 0, borderRadius: 6, cursor: 'pointer', fontWeight: 700 }}
                        >
                          +10
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 16, marginTop: 16, display: 'grid', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Audit Reason</label>
                <input
                  placeholder="e.g. Weekly batch restock from depot"
                  value={bulkReason}
                  onChange={e => setBulkReason(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  onClick={() => setShowBulkModal(false)}
                  style={{ padding: '10px 16px', border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkSubmit}
                  style={{ padding: '10px 20px', background: '#4f46e5', color: '#fff', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 800, fontSize: 13 }}
                >
                  Apply Batch Adjustments
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
