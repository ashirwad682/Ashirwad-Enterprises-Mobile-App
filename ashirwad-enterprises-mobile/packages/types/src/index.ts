export type UserRole = 'admin' | 'manager' | 'user' | 'delivery_partner' | 'warehouse';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role: 'user';
  is_verified: boolean;
  is_premium?: boolean;
  can_order?: boolean;
  is_blocked?: boolean;
  block_reason?: string;
  profile_photo_url?: string;
  wallet_balance?: number;
  credit_limit?: number;
  aadhaar_number?: string;
  pan_number?: string;
  shop_name?: string;
  shop_address?: string;
  gstin?: string;
  created_at?: string;
}

export interface ProductSlab {
  id?: string;
  product_id?: string;
  min_quantity: number;
  max_quantity?: number | null;
  discount_percentage?: number;
  slab_price?: number;
  discount_type?: 'percent' | 'fixed';
  discount_value?: number;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
  active?: boolean;
  status?: string;
  label?: string;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  mrp: number;
  stock: number;
  category: string;
  sub_category?: string;
  image_url?: string;
  is_active: boolean;
  unit?: string;
  sku?: string;
  created_at?: string;
  is_best_seller?: boolean;
  slabs?: ProductSlab[];
}

export interface OrderItem {
  id?: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  base_price?: number;
  mrp?: number;
  discount_amount?: number;
  line_total: number;
  image_url?: string;
  slab?: ProductSlab | null;
  slabs?: ProductSlab[];
  category?: string;
  description?: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Approved'
  | 'Packed'
  | 'Dispatched'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryStatus =
  | 'pending'
  | 'assigned'
  | 'packed'
  | 'dispatched'
  | 'out_for_delivery'
  | 'delivered'
  | 'failed';

export interface Order {
  id: string;
  user_id: string;
  customer_name?: string;
  customer_phone?: string;
  items: OrderItem[];
  total_amount: number;
  subtotal?: number;
  discount_amount?: number;
  coupon_code?: string;
  shipping_fee?: number;
  shipping_method?: 'standard' | 'express';
  payment_method: 'COD' | 'RAZORPAY' | 'WALLET';
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  status: OrderStatus;
  delivery_status: DeliveryStatus;
  delivery_partner_id?: string;
  warehouse_id?: string;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  location_source?: string | null;
  shipping_address?: {
    address_id?: string;
    full_name: string;
    phone: string;
    address_line: string;
    city: string;
    state: string;
    pincode: string;
    landmark?: string;
    latitude?: number | null;
    longitude?: number | null;
    location_source?: string | null;
  };
  delivery_otp?: string;
  is_cod_collected?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface DeliveryPartner {
  id: string;
  full_name: string;
  phone: string;
  email?: string;
  vehicle_type?: string;
  vehicle_number?: string;
  is_active: boolean;
  status?: 'idle' | 'busy' | 'offline';
  current_lat?: number;
  current_lng?: number;
}

export interface Warehouse {
  id: string;
  name: string;
  location: string;
  address?: string;
  contact_person?: string;
  phone?: string;
  is_active: boolean;
}

export interface Manager {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  is_verified: boolean;
  permissions?: string[];
  created_at?: string;
}

export interface WalletTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: 'credit' | 'debit';
  description?: string;
  reason?: string;
  transaction_type?: string;
  closing_balance?: number;
  balance_after?: number;
  order_id?: string;
  payment_reference?: string;
  status?: string;
  reference_id?: string;
  initiated_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface WalletData {
  balance: number;
  total_cashback?: number;
  total_refunds?: number;
  total_spent?: number;
  pending_credits?: number;
}

export interface NotificationItem {
  id: string;
  user_id?: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  type?: string;
}

export interface DistributorBranding {
  distributor_title: string;
  admin_name: string;
  company_name: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  gstin: string;
  operating_territory: string;
  support_hours: string;
}

export interface AdminOffer {
  id: string;
  title?: string;
  product_id?: string;
  product_name?: string;
  discount_type?: 'percent' | 'fixed';
  discount_value?: number;
  minimum_amount?: number;
  message?: string;
  end_at?: string;
  usage_type?: 'single' | 'multiple';
  is_active?: boolean;
  is_premium_only?: boolean;
  target_tier?: string;
  created_at?: string;
}

export type RefundStatus =
  | 'initiated'
  | 'processing'
  | 'processed'
  | 'failed'
  | 'verification_pending'
  | 'action_required';

export interface RefundRecord {
  id: string;
  user_id?: string;
  order_id?: string | null;
  order_number?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  razorpay_refund_id?: string | null;
  amount: number;
  payment_amount?: number;
  refund_amount?: number;
  reason?: string;
  failure_details?: Record<string, any>;
  failure_reason?: string;
  refund_status: RefundStatus | string;
  status?: string;
  expected_timeline?: string;
  customer_name?: string;
  customer_email?: string;
  bank_reference_no?: string | null;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export type ReleaseType = 'major' | 'minor' | 'patch' | 'feature' | 'bugfix';
export type ReleasePlatform = 'all' | 'android' | 'ios' | 'web';
export type ReleaseStatus = 'published' | 'draft' | 'archived';

export interface ReleaseNote {
  id: string;
  version: string;
  build_number?: number;
  android_build_number?: number;
  ios_build_number?: number;
  release_date: string;
  release_type: ReleaseType;
  platform: ReleasePlatform;
  status: ReleaseStatus;
  codename?: string;
  summary: string;
  highlights?: string[];
  new_features?: string[];
  improvements?: string[];
  bug_fixes?: string[];
  security_updates?: string[];
  database_and_sync?: string[];
  known_issues?: string[];
  is_current?: boolean;
  min_app_version?: string;
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
}
