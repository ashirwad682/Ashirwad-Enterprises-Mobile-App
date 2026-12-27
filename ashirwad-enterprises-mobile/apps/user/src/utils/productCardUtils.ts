import { Product, ProductSlab } from '@ashirwad/types';
import { deriveBrand, isSlabActive, parseProductMetadata } from '@ashirwad/utils';

export const BRAND_ORANGE = '#f0641c';
export const BRAND_ORANGE_LIGHT = 'rgba(240, 100, 28, 0.08)';
export const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';

export interface EffectiveTier {
  packCount: number;
  title: string;
  unitPrice: number;
  totalPrice: number;
  unitMrp: number;
  totalMrp: number;
  slabOfferLabel: string;
  slab: ProductSlab | null;
}

export interface ProductGroup {
  name: string;
  category?: string;
  brand?: string;
  activeVariant: Product;
  variants: Product[];
}

export function getEffectiveTiers(product: Product): EffectiveTier[] {
  const rawSlabs: ProductSlab[] = Array.isArray(product.slabs) ? [...product.slabs] : [];
  const validSlabs = rawSlabs.filter((s) => isSlabActive(s));
  validSlabs.sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

  const dbSlabs = validSlabs.filter(
    (s, idx, arr) => arr.findIndex((x) => Number(x.min_quantity) === Number(s.min_quantity)) === idx
  );

  const pr = Number(product.price || 0);
  const dbMrp = Number(product.mrp || 0);
  const caseMrp = dbMrp > pr ? dbMrp : Math.round(pr * 1.25) || pr;

  const tiers: EffectiveTier[] = [
    {
      packCount: 1,
      title: '1 Unit (Base Rate)',
      unitPrice: pr,
      totalPrice: pr,
      unitMrp: caseMrp,
      totalMrp: caseMrp,
      slabOfferLabel: 'Standard Rate',
      slab: null,
    },
  ];

  dbSlabs.forEach((slab) => {
    const qty = Number(slab.min_quantity || 0);
    if (qty <= 1) return;
    const discVal = Number(slab.discount_value ?? slab.discount_percentage ?? 0);
    const discType = slab.discount_type || 'percent';
    const baseTot = qty * pr;
    const discountAmt = discType === 'percent' ? baseTot * (discVal / 100) : discVal * qty;
    const totalAfter = Math.round((baseTot - discountAmt) * 10) / 10;
    const perPack = Math.round((totalAfter / qty) * 10) / 10;

    tiers.push({
      packCount: qty,
      title: `Slab: ${qty}+ Units`,
      unitPrice: perPack,
      totalPrice: totalAfter,
      unitMrp: caseMrp,
      totalMrp: caseMrp * qty,
      slabOfferLabel: `Wholesale Slab (${qty}+ units) • ${discVal}% OFF`,
      slab,
    });
  });

  return tiers;
}

export function getProductUnitLabel(product?: Product | null): string {
  if (!product) return '1 Unit';
  try {
    const meta = parseProductMetadata(product.description);
    const spec = meta?.specifications || {};
    const found =
      spec['Units per Case'] ||
      spec['Units Per Case'] ||
      spec['units per case'] ||
      spec['Units'] ||
      spec['units'] ||
      spec['Pack'] ||
      spec['pack'] ||
      spec['Weight'] ||
      spec['weight'] ||
      spec['Net Weight'] ||
      spec['Net Quantity'] ||
      spec['Size'] ||
      spec['size'] ||
      spec['Volume'] ||
      spec['volume'] ||
      '';
    if (found) return String(found).trim();

    const desc = typeof product.description === 'string' ? product.description : '';
    const unitCaseMatch = desc.match(
      /(?:1\s*Unit\s*=\s*)?(\d+\s*(?:Pieces|pieces|Pcs|pcs|Bottles|bottles|Packets|packets|Cans|cans|Units|units))/i
    );
    if (unitCaseMatch) return unitCaseMatch[1].trim();

    const match = product.name?.match(/\b(\d+(?:\.\d+)?\s*(?:ml|l|g|kg|pcs|pc|pack|gm|ltr))\b/i);
    if (match) return match[1];

    if (product.unit && !['pc', '1 pc', 'pcs', '1 pcs'].includes(product.unit.trim().toLowerCase())) {
      return String(product.unit).trim();
    }

    return '1 Case';
  } catch {
    return product.unit ? String(product.unit).trim() : '1 Case';
  }
}

export function getCleanProductDescription(product: Product, category?: string, name?: string): string {
  const raw = product.description;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.description) return String(parsed.description).trim();
    } catch {
      const clean = raw
        .replace(/\{.*?\}|\[.*?\]/g, '')
        .replace(/\|.*$/g, '')
        .trim();
      if (clean && !clean.toLowerCase().includes('pepsi')) return clean;
    }
  }
  if (category?.toLowerCase().includes('bev')) return 'Refreshing wholesale beverage';
  if (category?.toLowerCase().includes('snack')) return 'Crisp wholesale snack pack';
  return `${name || product.name} authentic wholesale stock`;
}

export function groupProductsByName(
  products: Product[],
  selectedVariants: Record<string, string> = {}
): ProductGroup[] {
  const groups: Record<string, Product[]> = {};
  products.forEach((p) => {
    const key = (p.name || '').trim().toLowerCase();
    if (!key) return;
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(p);
  });

  return Object.values(groups).map((variants) => {
    variants.sort((a, b) => Number(a.mrp || 0) - Number(b.mrp || 0));
    const groupKey = (variants[0].name || '').trim().toLowerCase();
    const selectedId = selectedVariants[groupKey];
    const variantWithActiveSlabs = variants.find(
      (v) => Array.isArray(v.slabs) && v.slabs.some((s: any) => isSlabActive(s))
    );
    const activeVariant =
      variants.find((v) => v.id === selectedId) || variantWithActiveSlabs || variants[0];
    return {
      name: variants[0].name,
      category: activeVariant.category || variants[0].category,
      brand: deriveBrand(variants[0].name),
      activeVariant,
      variants,
    };
  });
}
