import { Coins, Gift, HardDrive, Layers, Percent, RefreshCw, X } from 'lucide-react';
import type { PartnerWithProduct, Product } from '../lib/types';

export interface PartnerFormState {
  name: string;
  slug: string;
  product_id: string;
  trial_days_override: string | number;
  trial_quota_gb_override: string | number;
  quota_gb_override: string | number;
  badge_text: string;
  headline: string;
  description: string;
  limit_one_per_user: boolean;
  active: boolean;
  commission_type: 'percent' | 'fixed' | 'none';
  commission_rate: string | number;
  commission_fixed_eur: string | number;
  ocd_egg_uuid: string;
  ocd_template_slug: string;
  addon_grant_type: string;
  addon_grant_months: string | number;
}

interface PartnerCampaignModalProps {
  open: boolean;
  editingPartner: PartnerWithProduct | null;
  form: PartnerFormState;
  setForm: React.Dispatch<React.SetStateAction<PartnerFormState>>;
  onNameChange: (name: string) => void;
  products: Product[];
  pelicanEggs: Array<{ id: number; uuid: string; name: string }>;
  ocdTemplates?: Array<{ slug: string; name: string }>;
  parseCommissionNum: (val: string | number | null | undefined) => number | null;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}

const FIELD_CLS =
  'w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50';
const LABEL_CLS =
  'block text-[11px] uppercase tracking-wider text-muted-foreground font-mono mb-1.5';

function isOcdProduct(prod?: Product): boolean {
  if (!prod) return false;
  return (
    prod.provider === 'ocd_engine' ||
    ['odp', 'ocd'].includes((prod.category || '').toLowerCase())
  );
}

function isStorageProduct(prod?: Product): boolean {
  if (!prod) return false;
  const cat = (prod.category || '').toLowerCase();
  return cat.includes('storage') || cat.includes('sftp') || prod.provider === 'sftpgo';
}

export function PartnerCampaignModal({
  open,
  editingPartner,
  form,
  setForm,
  onNameChange,
  products,
  pelicanEggs,
  ocdTemplates = [],
  parseCommissionNum,
  saving,
  onClose,
  onSave,
}: PartnerCampaignModalProps) {
  if (!open) return null;

  const selectedProduct = products.find((p) => p.id === form.product_id);
  const showOcdOptions = isOcdProduct(selectedProduct);
  const showStorageQuota =
    isStorageProduct(selectedProduct) ||
    (form.trial_quota_gb_override !== '' && form.trial_quota_gb_override !== undefined);

  const selectedPriceNum = selectedProduct ? parseFloat(selectedProduct.price) : 0;
  const safePrice = Number.isFinite(selectedPriceNum) ? selectedPriceNum : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-ui-fade">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl p-5 sm:p-6 my-6 space-y-5 max-h-[92dvh] overflow-y-auto animate-ui-scale">
        {/* Header */}
        <div className="flex justify-between items-start gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {editingPartner ? `Edit Partner: ${editingPartner.name}` : 'New Partner Campaign'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Landing URL:{' '}
              <code className="font-mono text-foreground">/ps/{form.slug || ':slug'}</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground cursor-pointer p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section 1: Identity & Product */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Partner / Community Name *</label>
              <input
                type="text"
                placeholder="e.g. FTHR Software, Nodvard"
                value={form.name}
                onChange={(e) => onNameChange(e.target.value)}
                className={FIELD_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>URL Slug *</label>
              <input
                type="text"
                placeholder="e.g. fthr"
                value={form.slug}
                onChange={(e) =>
                  setForm({
                    ...form,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''),
                  })
                }
                className={`${FIELD_CLS} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>Linked Product *</label>
              <select
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className={FIELD_CLS}
              >
                <option value="" disabled>
                  Select a product to promote
                </option>
                {products.map((prod) => {
                  const unit = prod.billing_cycle === 'yearly' ? 'yr' : 'mo';
                  const priceLabel = Number.isFinite(parseFloat(prod.price))
                    ? `€${parseFloat(prod.price).toFixed(2)}/${unit}`
                    : prod.price;
                  return (
                    <option key={prod.id} value={prod.id}>
                      {prod.name} ({prod.target}) — {priceLabel}
                      {prod.trial_days ? ` · ${prod.trial_days}d trial` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Trial Override (Days)</label>
              <input
                type="number"
                min="0"
                placeholder="Product default"
                value={form.trial_days_override}
                onChange={(e) => setForm({ ...form, trial_days_override: e.target.value })}
                className={`${FIELD_CLS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Contextual: OCD App / Egg Lock */}
        {showOcdOptions && (
          <div className="p-4 rounded-xl border border-border bg-muted/15 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs uppercase tracking-wider font-mono font-semibold text-foreground">
                Lock to Specific OCD App / Egg (Optional)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="partnerOcdTemplate" className={LABEL_CLS}>
                  App Template
                </label>
                <select
                  id="partnerOcdTemplate"
                  value={form.ocd_template_slug}
                  onChange={(e) => setForm({ ...form, ocd_template_slug: e.target.value })}
                  className={FIELD_CLS}
                >
                  <option value="">Any app (not locked)</option>
                  {form.ocd_template_slug &&
                    !ocdTemplates.some((t) => t.slug === form.ocd_template_slug) && (
                      <option value={form.ocd_template_slug}>{form.ocd_template_slug} (custom)</option>
                    )}
                  {ocdTemplates.map((tpl) => (
                    <option key={tpl.slug} value={tpl.slug}>
                      {tpl.name} ({tpl.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="partnerOcdEgg" className={LABEL_CLS}>
                  Pelican Egg
                </label>
                <select
                  id="partnerOcdEgg"
                  value={form.ocd_egg_uuid}
                  onChange={(e) => setForm({ ...form, ocd_egg_uuid: e.target.value })}
                  className={FIELD_CLS}
                >
                  <option value="">Auto (derived from app)</option>
                  {form.ocd_egg_uuid && !pelicanEggs.some((egg) => egg.uuid === form.ocd_egg_uuid) && (
                    <option value={form.ocd_egg_uuid}>{form.ocd_egg_uuid} (custom)</option>
                  )}
                  {pelicanEggs.map((egg) => (
                    <option key={egg.uuid} value={egg.uuid}>
                      #{egg.id} — {egg.name}
                    </option>
                  ))}
                </select>
                {pelicanEggs.length === 0 && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    No eggs loaded from Pelican. Check the Pelican connection in Settings.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Contextual: Bundled Add-On Grant */}
        {showOcdOptions && (
          <div className="p-4 rounded-xl border border-border bg-muted/15 space-y-3">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs uppercase tracking-wider font-mono font-semibold text-foreground">
                Bundled Add-On (Optional)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="partnerAddonType" className={LABEL_CLS}>
                  Add-On
                </label>
                <select
                  id="partnerAddonType"
                  value={form.addon_grant_type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addon_grant_type: e.target.value,
                      addon_grant_months: e.target.value ? form.addon_grant_months || 12 : '',
                    })
                  }
                  className={FIELD_CLS}
                >
                  <option value="">None</option>
                  <option value="ocd_domain">Domain Add-On (+5 subdomains, custom domains)</option>
                </select>
              </div>

              <div>
                <label htmlFor="partnerAddonMonths" className={LABEL_CLS}>
                  Free For (Months)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="partnerAddonMonths"
                    type="number"
                    min="1"
                    max="12"
                    disabled={!form.addon_grant_type}
                    value={form.addon_grant_months}
                    onChange={(e) => setForm({ ...form, addon_grant_months: e.target.value })}
                    className={`${FIELD_CLS} font-mono disabled:opacity-50`}
                  />
                  {[1, 3, 6, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={!form.addon_grant_type}
                      onClick={() => setForm((prev) => ({ ...prev, addon_grant_months: m }))}
                      className={`px-2 py-1 text-[11px] font-mono rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                        String(form.addon_grant_months) === String(m)
                          ? 'bg-foreground text-background border-foreground font-semibold'
                          : 'bg-background border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {form.addon_grant_type && (
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Granted when a customer claims this campaign. Ends after{' '}
                {form.addon_grant_months || '…'} month(s) or when the claimed instance is deleted,
                whichever comes first. A customer's paid add-on is never replaced.
              </p>
            )}
          </div>
        )}
        {/* Contextual: Storage Trial Quota */}
        {showStorageQuota && (
          <div className="p-4 rounded-xl border border-border bg-muted/15 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs uppercase tracking-wider font-mono font-semibold text-foreground">
                  Trial Storage Quota (GB)
                </span>
              </div>
              <span className="text-xs font-mono text-muted-foreground">
                Full Plan: {selectedProduct?.quota_gb ?? 150} GB
              </span>
            </div>
            <input
              type="number"
              min="1"
              placeholder="e.g. 25"
              value={form.trial_quota_gb_override}
              onChange={(e) => setForm({ ...form, trial_quota_gb_override: e.target.value })}
              className={`${FIELD_CLS} font-mono`}
            />
          </div>
        )}

        {/* Section 2: Commission Split */}
        <div className="p-4 rounded-xl border border-border bg-muted/15 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs uppercase tracking-wider font-mono font-semibold text-foreground">
                Partner Commission
              </span>
            </div>
            <span className="text-[10px] font-mono uppercase text-muted-foreground px-2 py-0.5 rounded-md border border-border bg-background">
              Admin Only
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-background border border-border rounded-xl">
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, commission_type: 'none' }))}
              className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                form.commission_type === 'none'
                  ? 'bg-muted text-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              No Cut
            </button>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  commission_type: 'percent',
                  commission_rate: prev.commission_rate || '15',
                }))
              }
              className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                form.commission_type === 'percent'
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Percent className="w-3 h-3" />
              Percent (%)
            </button>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  commission_type: 'fixed',
                  commission_fixed_eur: prev.commission_fixed_eur || '5.00',
                }))
              }
              className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                form.commission_type === 'fixed'
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Coins className="w-3 h-3" />
              Fixed (€)
            </button>
          </div>

          {form.commission_type === 'percent' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 15"
                  value={form.commission_rate}
                  onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                  className={`${FIELD_CLS} pr-8 font-mono`}
                />
                <span className="absolute right-3 top-2 text-sm text-muted-foreground font-mono">
                  %
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {[10, 15, 20, 30].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, commission_rate: pct }))}
                      className={`px-2 py-1 text-[11px] font-mono rounded-md border transition-colors cursor-pointer ${
                        String(form.commission_rate) === String(pct)
                          ? 'bg-foreground text-background border-foreground font-semibold'
                          : 'bg-background border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono text-foreground font-semibold">
                  €{(safePrice * ((parseCommissionNum(form.commission_rate) || 0) / 100)).toFixed(2)}/sale
                </span>
              </div>
            </div>
          )}

          {form.commission_type === 'fixed' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 5.00"
                  value={form.commission_fixed_eur}
                  onChange={(e) => setForm({ ...form, commission_fixed_eur: e.target.value })}
                  className={`${FIELD_CLS} pr-8 font-mono`}
                />
                <span className="absolute right-3 top-2 text-sm text-muted-foreground font-mono">
                  €
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {[1, 2.5, 5, 10].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, commission_fixed_eur: amt.toFixed(2) }))
                      }
                      className={`px-2 py-1 text-[11px] font-mono rounded-md border transition-colors cursor-pointer ${
                        String(form.commission_fixed_eur) === amt.toFixed(2) ||
                        String(form.commission_fixed_eur) === String(amt)
                          ? 'bg-foreground text-background border-foreground font-semibold'
                          : 'bg-background border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      €{amt}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono text-foreground font-semibold">
                  €{(parseCommissionNum(form.commission_fixed_eur) || 0).toFixed(2)}/sale
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Landing Page Copy & Rules */}
        <div className="space-y-4 border-t border-border pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Badge Text (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Community Special"
                value={form.badge_text}
                onChange={(e) => setForm({ ...form, badge_text: e.target.value })}
                className={FIELD_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Custom Headline (Optional)</label>
              <input
                type="text"
                placeholder="Overrides auto-generated headline"
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                className={FIELD_CLS}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Custom Description (Optional)</label>
            <textarea
              rows={2}
              placeholder="Optional intro paragraph displayed under headline..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={`${FIELD_CLS} resize-none`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label
              htmlFor="limitOnePerUserCheckbox"
              className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/10 text-xs cursor-pointer select-none"
            >
              <input
                type="checkbox"
                id="limitOnePerUserCheckbox"
                checked={form.limit_one_per_user}
                onChange={(e) =>
                  setForm({ ...form, limit_one_per_user: e.target.checked })
                }
                className="rounded border-border accent-foreground cursor-pointer"
              />
              <span className="font-medium text-foreground">Limit to 1 claim per user</span>
            </label>

            <label
              htmlFor="activeCheckbox"
              className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/10 text-xs cursor-pointer select-none"
            >
              <input
                type="checkbox"
                id="activeCheckbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="rounded border-border accent-foreground cursor-pointer"
              />
              <span className="font-medium text-foreground">Campaign active on site</span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted/20 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !form.name.trim() || !form.slug.trim() || !form.product_id}
            className="rounded-xl bg-foreground text-background font-medium px-5 py-2 text-sm hover:bg-foreground/90 disabled:opacity-50 cursor-pointer flex items-center gap-2"
          >
            {saving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Saving...
              </>
            ) : editingPartner ? (
              'Update Partner'
            ) : (
              'Create Campaign'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
