import { useState } from 'react';
import { Page } from '../components/Layout';
import { Plus, Tag, X, RefreshCw, Pencil, ListChecks } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import type { Coupon, CouponRedemption, Product } from '../lib/types';
import { useDialog } from '../components/dialogContext';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'odp', label: 'OCD apps' },
  { value: 'gameserver', label: 'Game servers' },
  { value: 'dedicated', label: 'Dedicated servers' },
  { value: 'vps', label: 'Cloud VPS' },
  { value: 'storage', label: 'SFTP storage' },
];

type Duration = 'once' | 'repeating' | 'forever';

interface FormState {
  code: string;
  description: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: string;
  duration: Duration;
  duration_cycles: string;
  usage_limit: string;
  per_customer_limit: string;
  first_order_only: boolean;
  min_order_net: string;
  starts_at: string;
  expires_at: string;
  product_ids: string[];
  categories: string[];
}

const EMPTY: FormState = {
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  duration: 'once',
  duration_cycles: '3',
  usage_limit: '',
  per_customer_limit: '1',
  first_order_only: false,
  min_order_net: '',
  starts_at: '',
  expires_at: '',
  product_ids: [],
  categories: [],
};

/** ISO timestamp → value for <input type="datetime-local"> in local time. */
function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromCoupon(c: Coupon): FormState {
  return {
    code: c.code,
    description: c.description ?? '',
    discount_type: c.discount_type,
    discount_value: String(parseFloat(c.discount_value)),
    duration: c.duration ?? 'once',
    duration_cycles: String(c.duration_cycles ?? 3),
    usage_limit: c.usage_limit ? String(c.usage_limit) : '',
    per_customer_limit: c.per_customer_limit ? String(c.per_customer_limit) : '',
    first_order_only: Boolean(c.first_order_only),
    min_order_net: c.min_order_net ? String(parseFloat(c.min_order_net)) : '',
    starts_at: toLocalInput(c.starts_at),
    expires_at: toLocalInput(c.expires_at),
    product_ids: c.product_ids ?? [],
    categories: c.categories ?? [],
  };
}

const intOrNull = (s: string) => (s.trim() ? parseInt(s, 10) : null);
const numOrNull = (s: string) => (s.trim() ? Number(s) : null);
const isoOrNull = (s: string) => (s ? new Date(s).toISOString() : null);

/** Body for POST/PUT /admin/coupons. */
function toPayload(f: FormState, status?: Coupon['status']) {
  return {
    code: f.code.trim(),
    description: f.description.trim() || null,
    discount_type: f.discount_type,
    discount_value: Number(f.discount_value),
    duration: f.duration,
    duration_cycles: f.duration === 'repeating' ? intOrNull(f.duration_cycles) : null,
    usage_limit: intOrNull(f.usage_limit),
    per_customer_limit: intOrNull(f.per_customer_limit),
    first_order_only: f.first_order_only,
    min_order_net: numOrNull(f.min_order_net),
    starts_at: isoOrNull(f.starts_at),
    expires_at: isoOrNull(f.expires_at),
    product_ids: f.product_ids,
    categories: f.categories,
    ...(status === 'active' || status === 'disabled' ? { status } : {}),
  };
}

function formatDiscount(c: Coupon) {
  return c.discount_type === 'percentage'
    ? `${parseFloat(c.discount_value)}% off`
    : `€${parseFloat(c.discount_value).toFixed(2)} off`;
}

function formatDuration(c: Pick<Coupon, 'duration' | 'duration_cycles'>) {
  if (c.duration === 'forever') return 'Every payment';
  if (c.duration === 'repeating') return `First ${c.duration_cycles ?? 2} payments`;
  return 'First payment';
}

function formatLocks(c: Coupon, products: Product[]) {
  const parts: string[] = [];
  if (c.product_ids?.length) {
    const names = c.product_ids.map(id => products.find(p => p.id === id)?.name ?? 'Unknown product');
    parts.push(names.length > 2 ? `${names.length} products` : names.join(', '));
  }
  if (c.categories?.length) {
    parts.push(c.categories.map(v => CATEGORIES.find(x => x.value === v)?.label ?? v).join(', '));
  }
  if (c.first_order_only) parts.push('First order only');
  if (c.min_order_net) parts.push(`Min. €${parseFloat(c.min_order_net).toFixed(2)}`);
  return parts.length ? parts.join(' · ') : 'Everything';
}

function formatUsage(c: Coupon) {
  const held = c.reserved_count ? ` (+${c.reserved_count} paying)` : '';
  return `${c.usage_count} / ${c.usage_limit ?? '∞'}${held}`;
}

function formatValidity(c: Coupon) {
  const fmt = (s: string) => new Date(s).toLocaleDateString();
  if (c.starts_at && c.expires_at) return `${fmt(c.starts_at)} – ${fmt(c.expires_at)}`;
  if (c.expires_at) return `Until ${fmt(c.expires_at)}`;
  if (c.starts_at) return `From ${fmt(c.starts_at)}`;
  return 'Always';
}

const inputCls =
  'w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50';

function RedemptionsModal({ coupon, onClose }: { coupon: Coupon; onClose: () => void }) {
  const { data, loading, error } = useApi<CouponRedemption[]>(`/admin/coupons/${coupon.id}/redemptions`);
  const rows = Array.isArray(data) ? data : [];
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-ui-fade">
      <div className="bg-card rounded-2xl border border-border shadow-2xl p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto animate-ui-scale">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">Uses of {coupon.code}</h3>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p className="text-sm text-red-500">Failed to load: {error}</p>}
        {!loading && !error && rows.length === 0 && <p className="text-sm text-muted-foreground">Not used yet.</p>}
        {rows.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="text-left">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 font-medium">Customer</th>
                <th className="py-2 font-medium">Product</th>
                <th className="py-2 font-medium">Type</th>
                <th className="py-2 font-medium text-right">Discount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="py-2 text-xs">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="py-2 text-xs">{r.customer_email ?? r.customer_id}</td>
                  <td className="py-2 text-xs">{r.product_name ?? '—'}</td>
                  <td className="py-2 text-xs">
                    {r.kind === 'renewal' ? 'Renewal' : r.status === 'reserved' ? 'Paying now' : r.status === 'released' ? 'Not finished' : 'Order'}
                  </td>
                  <td className="py-2 text-xs font-mono text-right">€{parseFloat(r.discount_net).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default function CouponsPage() {
  const { data: coupons, loading, error, refetch } = useApi<Coupon[]>('/admin/coupons');
  const { data: productData } = useApi<Product[]>('/admin/products');
  const products = Array.isArray(productData) ? productData.filter(p => p && typeof p.name === 'string' && 'category' in p) : [];
  const toast = useToast();
  const dialog = useDialog();
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [usesOf, setUsesOf] = useState<Coupon | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(f => ({ ...f, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setShowModal(true);
  };

  const openEdit = (c: Coupon) => {
    setEditing(c);
    setForm(fromCoupon(c));
    setShowModal(true);
  };

  const handleGenerateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < 10; i++) code += chars[bytes[i] % chars.length];
    set('code', code);
  };

  const handleSave = async () => {
    if (saving || !form.code.trim() || !(Number(form.discount_value) > 0)) return;
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/admin/coupons/${editing.id}`, toPayload(form));
        toast.success(`Coupon ${editing.code} saved. Existing customers keep the discount they ordered with.`);
      } else {
        await api.post('/admin/coupons', toPayload(form));
      }
      setShowModal(false);
      refetch();
    } catch (err) {
      toast.error(`Could not save the coupon: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (c: Coupon) => {
    const newStatus = c.status === 'disabled' ? 'active' : 'disabled';
    try {
      await api.put(`/admin/coupons/${c.id}`, toPayload(fromCoupon(c), newStatus));
      refetch();
    } catch (err) {
      toast.error(`Could not update the coupon: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleDelete = async (c: Coupon) => {
    if (!(await dialog.confirm({ title: `Delete coupon "${c.code}"?`, confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/coupons/${c.id}`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the coupon');
    }
  };

  const list = Array.isArray(coupons) ? coupons : [];
  const filteredCoupons = list.filter(c => {
    const q = searchQuery.toLowerCase();
    const matchesSearch = c.code.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q);
    const matchesStatus = filterStatus === 'all' || c.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const toggleIn = (key: 'product_ids' | 'categories', value: string) =>
    setForm(f => ({ ...f, [key]: f[key].includes(value) ? f[key].filter(v => v !== value) : [...f[key], value] }));

  return (
    <Page title="Coupons" requiredPermission="coupons.manage">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <p className="text-sm text-muted-foreground">
          Discount codes customers enter at checkout. Prices are always calculated by VaultScope.
        </p>
        <button
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background px-4 py-2 text-sm font-medium hover:bg-foreground/90 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> Create Coupon
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-5 bg-card border border-border rounded-2xl p-3 shadow-xs">
        <input
          type="text"
          placeholder="Search coupons..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="flex-1 rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
        />
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 sm:w-44 cursor-pointer"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="exhausted">Used up</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {loading && <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Failed to load coupons: {error}</div>}

      {!loading && !error && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-[960px] w-full text-sm">
              <thead className="bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr className="text-left">
                  <th className="p-4 font-medium">Code</th>
                  <th className="p-4 font-medium">Discount</th>
                  <th className="p-4 font-medium">Applies to</th>
                  <th className="p-4 font-medium">Uses</th>
                  <th className="p-4 font-medium">Valid</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCoupons.map(c => (
                  <tr key={c.id} className="hover:bg-foreground/[0.025] transition-colors align-top">
                    <td className="p-4">
                      <div className="flex items-center gap-2 font-mono font-medium">
                        <Tag className="w-4 h-4 text-muted-foreground shrink-0" /> {c.code}
                      </div>
                      {c.description && <div className="text-xs text-muted-foreground mt-1">{c.description}</div>}
                    </td>
                    <td className="p-4">
                      <div>{formatDiscount(c)}</div>
                      <div className="text-xs text-muted-foreground">{formatDuration(c)}</div>
                    </td>
                    <td className="p-4 text-xs text-muted-foreground">{formatLocks(c, products)}</td>
                    <td className="p-4">
                      <div className="font-mono text-xs">{formatUsage(c)}</div>
                      {c.per_customer_limit ? (
                        <div className="text-xs text-muted-foreground">{c.per_customer_limit}× per customer</div>
                      ) : null}
                    </td>
                    <td className="p-4 text-xs text-muted-foreground">{formatValidity(c)}</td>
                    <td className="p-4 text-xs capitalize">{c.status === 'exhausted' ? 'Used up' : c.status}</td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setUsesOf(c)}
                          title="Uses"
                          aria-label={`Uses of ${c.code}`}
                          className="text-xs p-1.5 rounded-lg border border-border hover:bg-foreground/5 cursor-pointer"
                        >
                          <ListChecks className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEdit(c)}
                          title="Edit"
                          aria-label={`Edit ${c.code}`}
                          className="text-xs p-1.5 rounded-lg border border-border hover:bg-foreground/5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleStatus(c)}
                          className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                            c.status === 'disabled'
                              ? 'border-green-500/30 text-green-500 hover:bg-green-500/10'
                              : 'border-yellow-500/30 text-yellow-500 hover:bg-yellow-500/10'
                          }`}
                        >
                          {c.status === 'disabled' ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="text-xs px-2.5 py-1 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredCoupons.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground text-sm">No coupons match your filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {usesOf && <RedemptionsModal coupon={usesOf} onClose={() => setUsesOf(null)} />}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-6 max-w-xl w-full max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium">{editing ? `Edit ${editing.code}` : 'Create Coupon'}</h3>
              <button onClick={() => setShowModal(false)} aria-label="Close" className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="cpn-code" className="block text-sm font-medium mb-1">Code *</label>
                <div className="flex gap-2">
                  <input
                    id="cpn-code"
                    type="text"
                    value={form.code}
                    disabled={Boolean(editing)}
                    maxLength={64}
                    onChange={e => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    className={`${inputCls} font-mono disabled:opacity-60`}
                    placeholder="SUMMER2026"
                  />
                  {!editing && (
                    <button onClick={handleGenerateCode} className="px-3 rounded-xl border border-border hover:bg-foreground/5 cursor-pointer" title="Generate random code" aria-label="Generate random code">
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {editing && <p className="text-xs text-muted-foreground mt-1">Codes can not be renamed.</p>}
              </div>

              <div>
                <label htmlFor="cpn-desc" className="block text-sm font-medium mb-1">Note shown to customers (optional)</label>
                <input id="cpn-desc" type="text" maxLength={200} value={form.description} onChange={e => set('description', e.target.value)} className={inputCls} placeholder="Spring sale" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cpn-type" className="block text-sm font-medium mb-1">Discount type</label>
                  <select id="cpn-type" value={form.discount_type} onChange={e => set('discount_type', e.target.value as FormState['discount_type'])} className={inputCls}>
                    <option value="percentage">Percentage</option>
                    <option value="fixed">Fixed amount (€, before tax)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cpn-value" className="block text-sm font-medium mb-1">
                    Discount * {form.discount_type === 'percentage' ? '(%)' : '(€)'}
                  </label>
                  <input
                    id="cpn-value"
                    type="number"
                    min="0"
                    max={form.discount_type === 'percentage' ? 100 : undefined}
                    step={form.discount_type === 'percentage' ? '1' : '0.01'}
                    value={form.discount_value}
                    onChange={e => set('discount_value', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cpn-duration" className="block text-sm font-medium mb-1">How long</label>
                  <select id="cpn-duration" value={form.duration} onChange={e => set('duration', e.target.value as Duration)} className={inputCls}>
                    <option value="once">First payment only</option>
                    <option value="repeating">First few payments</option>
                    <option value="forever">Every payment</option>
                  </select>
                </div>
                {form.duration === 'repeating' && (
                  <div>
                    <label htmlFor="cpn-cycles" className="block text-sm font-medium mb-1">Number of payments</label>
                    <input id="cpn-cycles" type="number" min="2" max="120" step="1" value={form.duration_cycles} onChange={e => set('duration_cycles', e.target.value)} className={inputCls} />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cpn-limit" className="block text-sm font-medium mb-1">Total uses (optional)</label>
                  <input id="cpn-limit" type="number" min="1" step="1" value={form.usage_limit} onChange={e => set('usage_limit', e.target.value)} className={inputCls} placeholder="Unlimited" />
                </div>
                <div>
                  <label htmlFor="cpn-per" className="block text-sm font-medium mb-1">Uses per customer (optional)</label>
                  <input id="cpn-per" type="number" min="1" step="1" value={form.per_customer_limit} onChange={e => set('per_customer_limit', e.target.value)} className={inputCls} placeholder="Unlimited" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cpn-start" className="block text-sm font-medium mb-1">Valid from (optional)</label>
                  <input id="cpn-start" type="datetime-local" value={form.starts_at} onChange={e => set('starts_at', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="cpn-end" className="block text-sm font-medium mb-1">Valid until (optional)</label>
                  <input id="cpn-end" type="datetime-local" value={form.expires_at} onChange={e => set('expires_at', e.target.value)} className={inputCls} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="cpn-min" className="block text-sm font-medium mb-1">Minimum order (€, optional)</label>
                  <input id="cpn-min" type="number" min="0" step="0.01" value={form.min_order_net} onChange={e => set('min_order_net', e.target.value)} className={inputCls} placeholder="None" />
                </div>
                <label className="flex items-center gap-2 text-sm pb-2 cursor-pointer">
                  <input type="checkbox" checked={form.first_order_only} onChange={e => set('first_order_only', e.target.checked)} />
                  First order only
                </label>
              </div>

              <fieldset>
                <legend className="block text-sm font-medium mb-1">Product types (none ticked = all)</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map(c => (
                    <label key={c.value} className="inline-flex items-center gap-1.5 text-xs rounded-lg border border-border px-2.5 py-1.5 cursor-pointer">
                      <input type="checkbox" checked={form.categories.includes(c.value)} onChange={() => toggleIn('categories', c.value)} />
                      {c.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="block text-sm font-medium mb-1">Only these products (none ticked = all)</legend>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                  {products.length === 0 && <p className="p-3 text-xs text-muted-foreground">No products loaded.</p>}
                  {products.map(p => (
                    <label key={p.id} className="flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-foreground/[0.03]">
                      <input type="checkbox" checked={form.product_ids.includes(p.id)} onChange={() => toggleIn('product_ids', p.id)} />
                      <span className="flex-1">{p.name}</span>
                      <span className="text-muted-foreground">{p.category}{p.hidden ? ' · hidden' : ''}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {editing && (
                <p className="text-xs text-muted-foreground">
                  Changes apply to new orders. Customers who already used this code keep the discount they ordered with.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-foreground/5 cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!form.code.trim() || !(Number(form.discount_value) > 0) || saving}
                className="px-4 py-2 rounded-xl bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : editing ? 'Save' : 'Create Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
