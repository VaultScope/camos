import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ChevronDown, ChevronRight, Tag } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { HelpTooltip } from './HelpTooltip';

type Num = string | number;

export interface PriceChange {
  kind: 'product' | 'offer';
  id: string;
  name: string;
  field: 'price' | 'cost' | 'setup_fee' | 'provider_cost';
  old: Num;
  new: Num;
}

export interface AffectedProduct {
  id: string;
  name: string;
  price: Num;
  cost: Num;
  provider_cost: Num | null;
  margin: Num;
  at_or_below_cost: boolean;
}

export interface PriceChangeEvent {
  id: string;
  source: string;
  title: string;
  actor_email: string | null;
  changes: PriceChange[];
  affected_products: AffectedProduct[];
  created_at: string;
}

const SOURCE_LABEL: Record<string, string> = {
  staff_edit: 'Staff edit',
  markup_setting: 'Markup setting',
  reliablesite_sync: 'ReliableSite sync',
  hetzner_cloud_sync: 'Hetzner Cloud sync',
  hetzner_robot_sync: 'Hetzner Robot sync',
  apply_costs: 'Applied provider costs',
};

const FIELD_LABEL: Record<string, string> = {
  price: 'Price',
  cost: 'Cost',
  setup_fee: 'Setup fee',
  provider_cost: 'Provider price',
};

const eur = (v: Num | null | undefined) =>
  v === null || v === undefined || v === '' ? '–' : `€${Number(v).toFixed(2)}`;

function pct(oldV: Num, newV: Num): string | null {
  const o = Number(oldV);
  const n = Number(newV);
  if (!o || !Number.isFinite(o) || !Number.isFinite(n)) return null;
  const p = ((n - o) / o) * 100;
  return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
}

function EventRow({ ev }: { ev: PriceChangeEvent }) {
  const [open, setOpen] = useState(false);
  const below = ev.affected_products.filter((a) => a.at_or_below_cost).length;
  const showProvider = ev.affected_products.some((a) => a.provider_cost !== null && a.provider_cost !== undefined);
  return (
    <div className="rounded-xl border border-border/70">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-foreground/[0.03] transition-colors cursor-pointer rounded-xl"
      >
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="flex-1 min-w-0">
          <span className="block truncate text-sm text-foreground/90">{ev.title}</span>
          <span className="block text-[11px] text-muted-foreground">
            {SOURCE_LABEL[ev.source] ?? ev.source} · {ev.actor_email ?? 'automatic'} · {ev.changes.length} change
            {ev.changes.length === 1 ? '' : 's'} · {ev.affected_products.length} product
            {ev.affected_products.length === 1 ? '' : 's'}
          </span>
        </span>
        {below > 0 && (
          <span className="inline-flex items-center gap-1 shrink-0 text-[11px] px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="w-3 h-3" /> {below} at/below cost
          </span>
        )}
        <span className="text-xs shrink-0 font-mono text-muted-foreground">{new Date(ev.created_at).toLocaleString()}</span>
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">What changed</div>
            <div className="rounded-lg border border-border/70 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground bg-foreground/[0.03]">
                  <tr>
                    <th className="text-left font-medium px-2.5 py-1.5">Item</th>
                    <th className="text-left font-medium px-2.5 py-1.5">Field</th>
                    <th className="text-right font-medium px-2.5 py-1.5">Before</th>
                    <th className="text-right font-medium px-2.5 py-1.5">After</th>
                    <th className="text-right font-medium px-2.5 py-1.5">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {ev.changes.map((c, i) => {
                    const up = Number(c.new) > Number(c.old);
                    return (
                      <tr key={`${c.id}-${c.field}-${i}`} className="border-t border-border/60">
                        <td className="px-2.5 py-1.5 text-foreground/90">{c.name}</td>
                        <td className="px-2.5 py-1.5 text-muted-foreground">{FIELD_LABEL[c.field] ?? c.field}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums line-through text-muted-foreground">{eur(c.old)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-foreground">{eur(c.new)}</td>
                        <td
                          className={`px-2.5 py-1.5 text-right font-mono tabular-nums ${
                            up ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {up ? '▲' : '▼'} {pct(c.old, c.new) ?? ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {ev.affected_products.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Affected products</div>
              <div className="rounded-lg border border-border/70 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-muted-foreground bg-foreground/[0.03]">
                    <tr>
                      <th className="text-left font-medium px-2.5 py-1.5">Product</th>
                      <th className="text-right font-medium px-2.5 py-1.5">Price</th>
                      <th className="text-right font-medium px-2.5 py-1.5">Cost</th>
                      {showProvider && <th className="text-right font-medium px-2.5 py-1.5">Provider price</th>}
                      <th className="text-right font-medium px-2.5 py-1.5">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ev.affected_products.map((a) => (
                      <tr key={a.id} className="border-t border-border/60">
                        <td className="px-2.5 py-1.5">
                          <Link to={`/products?edit=${encodeURIComponent(a.id)}`} className="text-foreground/90 hover:underline">
                            {a.name}
                          </Link>
                          {a.at_or_below_cost && (
                            <span className="ml-2 inline-flex items-center gap-1 text-[10px] px-1.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="w-2.5 h-2.5" /> at/below cost
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{eur(a.price)}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{eur(a.cost)}</td>
                        {showProvider && <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{eur(a.provider_cost)}</td>}
                        <td
                          className={`px-2.5 py-1.5 text-right font-mono tabular-nums ${
                            Number(a.margin) <= 0 ? 'text-amber-600 dark:text-amber-400' : ''
                          }`}
                        >
                          {eur(a.margin)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** CAMOS dashboard card: recent price changes from every source, newest first. */
export function PricingUpdates() {
  const { data, loading, error } = useApi<PriceChangeEvent[]>('/admin/pricing-changes?days=30&limit=8');
  return (
    <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden mb-6">
      <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-border bg-foreground/[0.03]">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
            <Tag className="w-3.5 h-3.5 text-muted-foreground" /> Pricing Updates
          </h3>
          <HelpTooltip
            title="Price changes"
            content="Every change to a product's price, cost or setup fee, and every provider offer price change from the Hetzner syncs, with before and after values. Sources: staff edits, the markup setting, the ReliableSite sync, Hetzner syncs and applied provider costs. Also sent to webhooks subscribed to product.price_changed and provider.price_changed."
          />
        </div>
        <Link to="/products" className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors">
          Products <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      <div className="p-3 sm:p-4 text-sm text-muted-foreground">
        {error ? (
          <div className="py-4 text-center text-red-500">Couldn't load price changes: {error}</div>
        ) : loading && !data ? (
          <div className="py-4 text-center">Loading…</div>
        ) : data && data.length > 0 ? (
          <div className="space-y-2">
            {data.map((ev) => (
              <EventRow key={ev.id} ev={ev} />
            ))}
          </div>
        ) : (
          <div className="py-4 text-center">No price changes in the last 30 days.</div>
        )}
      </div>
    </div>
  );
}

export default PricingUpdates;
