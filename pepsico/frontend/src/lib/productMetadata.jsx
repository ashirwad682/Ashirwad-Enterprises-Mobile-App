import React, { useEffect, useState } from 'react'

export const BRAND_MATCHERS = [
  { label: 'Pepsi', regex: /pepsi/i },
  { label: 'Mountain Dew', regex: /mountain\s*dew|dew/i },
  { label: "Lay's", regex: /lay'?s/i },
  { label: 'Kurkure', regex: /kurkure/i },
  { label: 'Doritos', regex: /doritos/i },
  { label: 'Cheetos', regex: /cheetos/i },
  { label: 'Uncle Chipps', regex: /uncle\s*chipps/i },
  { label: 'Mirinda', regex: /\bmirinda\b/i },
  { label: '7UP', regex: /7up/i },
  { label: 'Aquafina', regex: /aquafina/i },
  { label: 'Sting', regex: /\bsting\b/i },
  { label: 'Gatorade', regex: /gatorade/i },
  { label: 'Tropicana', regex: /tropicana/i },
  { label: 'Quaker', regex: /quaker/i },
  { label: 'Slice', regex: /\bslice\b/i },
  { label: 'Nimbooz', regex: /nimbooz/i }
]

export function formatDescriptionText(text) {
  if (!text) return ''
  let cleaned = String(text)
    .replace(/^description"\s*:\s*"/i, '')
    .replace(/^description\s*:\s*"/i, '')
    .replace(/^description\s*:\s*/i, '')
    .replace(/^"description"\s*:\s*"/i, '')
    .replace(/^\{"description"\s*:\s*"/i, '')
    .replace(/"\s*,\s*"sku".*$/i, '')
    .replace(/"\s*,\s*"features".*$/i, '')
    .replace(/"\s*\}\s*$/i, '')
    .replace(/^"|"$/g, '')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .trim()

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

  // 1. Try parsing JSON first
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

  // 2. If it's wrapped in quotes, try unescaping first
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

  // 3. Regex match for "description":"value" pattern (even if it's malformed JSON)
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

  // 4. Fallback: clean the string and format it
  return {
    ...defaultMeta,
    description: formatDescriptionText(trimmed)
  }
}

export function deriveBrand(name = '') {
  const match = BRAND_MATCHERS.find((item) => item.regex.test(name))
  if (match) return match.label
  const fallback = name.split(' ').filter(Boolean)[0]
  return fallback ? `${fallback.charAt(0).toUpperCase()}${fallback.slice(1)}` : 'Other'
}

export function CountdownTimer({ targetDate }) {
  const [timeLeft, setTimeLeft] = useState(null)

  useEffect(() => {
    if (!targetDate) return

    const calculateTimeLeft = () => {
      const difference = +new Date(targetDate) - +new Date()
      if (difference <= 0) return null

      return {
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60)
      }
    }

    setTimeLeft(calculateTimeLeft())
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft())
    }, 1000)

    return () => clearInterval(timer)
  }, [targetDate])

  if (!timeLeft) {
    return <div style={{ fontSize: 11, fontWeight: 700, color: '#f97316', marginTop: 4 }}>Launching Soon! 🚀</div>
  }

  return (
    <div style={{ display: 'flex', gap: 4, justifyContent: 'center', marginTop: 6 }}>
      {Object.entries(timeLeft).map(([unit, val]) => (
        <div key={unit} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '2px 6px', minWidth: 36 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#1e293b' }}>{val}</span>
          <span style={{ fontSize: 8, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>{unit.slice(0, 3)}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Returns an array of normalized product image objects:
 * [{ id, product_id, image_url, is_primary, display_order, created_at }]
 * Always ensures the primary image is first or flagged as is_primary: true.
 * Works seamlessly with existing single-image products.
 */
export function getProductImages(product) {
  if (!product) return []
  const meta = parseProductMetadata(product.description)
  const productId = product.id || 'prod'

  // 1. If structured images array exists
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

  // 2. If legacy gallery exists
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

  // 3. Fallback: single primary image from product.image_url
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
