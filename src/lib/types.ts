export interface Customer {
  id: string;
  external_id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  postal_code?: string;
  city: string;
  country: string;
  vat_id: string;
  vat_verified?: boolean;
  status: 'active' | 'suspended' | 'banned';
  two_factor_enabled: boolean;
  email_verified: boolean;
  verification_token?: string | null;
  notes: string;
  stripe_customer_id: string | null;
  created_at: string;
  last_login: string | null;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  provider: string;
  target: string;
  specs: Record<string, unknown>;
  cost: string;
  price: string;
  setup_fee: string;
  trial_days?: number | null;
  trial_quota_gb?: number | null;
  quota_gb?: number | null;
  stock: number;
  user_limit: number;
  billing_cycle: 'monthly' | 'yearly' | 'one_time';
  hidden: boolean;
  service_form_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  customer_id: string;
  product_id: string;
  name: string;
  status: 'running' | 'suspended' | 'pending' | 'terminated';
  provider_resource_id: string;
  ip: string;
  hostname: string;
  config: Record<string, unknown>;
  price: string;
  next_due: string | null;
  is_trial?: boolean;
  trial_ends_at?: string | null;
  partner_id?: string | null;
  quota_gb?: number | null;
  cancel_at_period_end?: boolean;
  order_state?: string;
  order_state_note?: string | null;
  order_state_updated_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: string;
  ticket_number: string;
  customer_id: string;
  category: 'support' | 'abuse' | 'dmca';
  subject: string;
  status: 'open' | 'in_progress' | 'waiting_customer' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'critical';
  assignee_id: string | null;
  mailbox: string;
  related_service_id: string | null;
  ip: string;
  created_at: string;
  updated_at: string;
}

export interface TicketAttachment {
  id: string;
  filename: string;
  url: string;
  size: number;
  content_type: string;
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  author_id: string;
  author_type: 'staff' | 'customer' | 'system';
  content: string;
  internal: boolean;
  attachments?: TicketAttachment[] | null;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  mailbox: string;
  default_assignee_id: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_id: string;
  status: 'draft' | 'pending' | 'paid' | 'overdue' | 'void';
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  issue_date: string;
  due_date: string;
  paid_at: string | null;
  stripe_payment_intent_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLineItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: string;
  total: string;
  service_id: string | null;
  sort_order: number;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: string;
  usage_limit: number | null;
  usage_count: number;
  expires_at: string | null;
  status: 'active' | 'exhausted' | 'expired' | 'disabled';
  created_at: string;
  updated_at: string;
  description?: string | null;
  starts_at?: string | null;
  /** Empty = all products. */
  product_ids?: string[];
  /** Empty = all categories. */
  categories?: string[];
  per_customer_limit?: number | null;
  first_order_only?: boolean;
  min_order_net?: string | null;
  /** once = first payment, repeating = first duration_cycles payments, forever = every payment. */
  duration?: 'once' | 'repeating' | 'forever';
  duration_cycles?: number | null;
  /** Uses held right now by customers who are paying. */
  reserved_count?: number;
  discount_given_net?: string;
}

export interface CouponRedemption {
  id: string;
  customer_id: string;
  customer_email: string | null;
  product_name: string | null;
  service_id: string | null;
  invoice_id: string | null;
  kind: 'order' | 'renewal';
  status: 'reserved' | 'applied' | 'released';
  discount_net: string;
  created_at: string;
  applied_at: string | null;
}

export interface TaxRate {
  id: string;
  name: string;
  country: string;
  rate: string;
  created_at: string;
}

export interface Setting {
  key: string;
  value: unknown;
  updated_at: string;
}

export interface Job {
  id: string;
  task: string;
  target_api: string;
  customer_id: string | null;
  service_id: string | null;
  status: 'queued' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  error: string | null;
  request_payload: unknown;
  response_payload: unknown;
  attempts: number;
  max_attempts: number;
  scheduled_at: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Staff {
  id: string;
  external_id: string;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  email_verified: boolean;
  avatar_url: string;
  role_id: string;
  mfa_enabled: boolean;
  last_login: string | null;
  last_login_ip: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceForm {
  id: string;
  name: string;
  description: string;
  fields: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface InternalTool {
  id: string;
  name: string;
  url: string;
  required_permission: string;
  created_at: string;
}

export interface Role {
  id: string;
  name: string;
  permissions: string[];
  mapped_group: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_type: 'staff' | 'system' | 'customer';
  actor_name: string;
  category: string;
  action: string;
  target: string;
  detail: string;
  created_at: string;
}

export interface Notification {
  id: string;
  category: string;
  title: string;
  detail: string;
  severity: 'critical' | 'warning' | 'info';
  read: boolean;
  resolved: boolean;
  actions: unknown;
  created_at: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
  enabled: boolean;
  variables: string[];
  mailbox_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Mailbox {
  id: string;
  name: string;
  host: string;
  port: number;
  user_name: string;
  password?: string;
  password_configured?: boolean;
  is_default: boolean;
  created_at: string;
}

export interface AuthClaims {
  sub: string;
  email: string;
  role: string;
  audience: 'admin' | 'storefront';
  permissions?: string[];
  exp: number;
  iat: number;
}

export interface Partner {
  id: string;
  slug: string;
  name: string;
  headline?: string | null;
  description?: string | null;
  badge_text?: string | null;
  product_id: string;
  trial_days_override?: number | null;
  trial_quota_gb_override?: number | null;
  quota_gb_override?: number | null;
  active: boolean;
  clicks: number;
  conversions: number;
  created_at: string;
  updated_at: string;
}

export interface PartnerWithProduct {
  id: string;
  slug: string;
  name: string;
  headline?: string | null;
  description?: string | null;
  badge_text?: string | null;
  product_id: string;
  product_name: string;
  product_price: string;
  product_trial_days?: number | null;
  trial_days_override?: number | null;
  trial_quota_gb_override?: number | null;
  quota_gb_override?: number | null;
  product_trial_quota_gb?: number | null;
  product_quota_gb?: number | null;
  limit_one_per_user?: boolean;
  active: boolean;
  clicks: number;
  conversions: number;
  commission_type?: 'percent' | 'fixed' | 'none' | null;
  commission_rate?: string | number | null;
  commission_fixed_eur?: string | number | null;
  ocd_egg_uuid?: string | null;
  ocd_template_slug?: string | null;
  addon_grant_type?: string | null;
  addon_grant_months?: number | null;
  per_sale_commission_eur?: string | number;
  earned_commission_eur?: string | number;
  created_at: string;
  updated_at: string;
}

// ── Providers (upstream catalogs) ──────────────────────────────────────────
// Decimals arrive as strings from the API.

export interface ProviderSyncRun {
  id: string;
  provider: string;
  trigger: 'manual' | 'schedule';
  staff_id: string | null;
  started_at: string;
  finished_at: string | null;
  ok: boolean;
  offers_seen: number;
  offers_added: number;
  offers_removed: number;
  price_changes: number;
  error: string | null;
}

export interface ProviderStatus {
  id: string;
  name: string;
  description: string;
  configured: boolean;
  credentials: string[];
  offers_total: number;
  offers_available: number;
  linked_products: number;
  cost_drift_products: number | null;
  last_run: ProviderSyncRun | null;
  auto_sync_hours: number | null;
}

export interface ProviderLinkedProduct {
  id: string;
  name: string;
  cost: string;
  price: string;
  hidden: boolean;
  cost_drift: boolean;
}

export interface ProviderOffer {
  provider: string;
  offer_id: string;
  kind: 'cloud' | 'dedicated' | 'auction';
  name: string;
  specs: Record<string, unknown>;
  locations: string[];
  monthly_net: string | null;
  setup_net: string | null;
  hourly_net: string | null;
  previous_monthly_net: string | null;
  price_changed_at: string | null;
  currency: string;
  available: boolean;
  deprecated: boolean;
  synced_at: string | null;
  suggested_price: string | null;
  linked_products: ProviderLinkedProduct[];
}

export interface ProviderPreset {
  id: string;
  name: string;
  target: string;
  category: string;
  cost: string;
  price: string;
  specs: Record<string, string>;
  locations: string[];
  synced_at: string | null;
}

export interface AppliedCost {
  id: string;
  name: string;
  old_cost: string;
  new_cost: string;
  price: string;
  at_or_below_cost: boolean;
}
