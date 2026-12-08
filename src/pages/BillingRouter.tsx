import { Routes, Route, Navigate } from 'react-router-dom';
import BillingInvoices from './BillingNew';
import TaxRates from './TaxRatesNew';
import { Page } from '../components/Layout';
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList,
} from 'recharts';

// Money arrives as decimal strings from the API ("123.45"); charts need numbers.
type Num = number | string | null | undefined;

interface ComprehensiveStats {
  unpaid_invoices: Num;
  paid_invoices: Num;
  revenue: Num;
  profit: Num;
  stripe_balance: Num;
  revenue_per_month: { month: string; revenue: Num }[];
  infrastructure_cost: Num;
  top_clients: { customer_id: string; name: string; total_spent: Num }[];
  coupons_loss: Num;
  top_products: { name: string; count: Num }[];
}

const toNum = (v: Num) => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const eurShort = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 });
const formatEur = (n: number) => eur.format(n);

/** Last `count` months as YYYY-MM, oldest first, so months without revenue show as 0 instead of vanishing. */
function lastMonths(count: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
};

const axisTick = { fontSize: 12, fill: 'var(--muted-foreground)' };
const tooltipProps = {
  cursor: { fill: 'var(--muted)', fillOpacity: 0.5, stroke: 'var(--border)' },
  contentStyle: {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: 10,
    color: 'var(--popover-foreground)',
    fontSize: 12,
    boxShadow: '0 4px 16px rgb(0 0 0 / 0.18)',
  },
  labelStyle: { color: 'var(--muted-foreground)', marginBottom: 2 },
  itemStyle: { color: 'var(--popover-foreground)', padding: 0 },
};

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border p-4 bg-card shadow-xs">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  empty,
  table,
  children,
}: {
  title: string;
  subtitle?: string;
  empty: boolean;
  table: { head: [string, string]; rows: [string, string][] };
  children: React.ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="rounded-2xl border border-border p-5 bg-card shadow-xs">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-medium">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {!empty && (
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            className="text-xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            {asTable ? 'Chart' : 'Table'}
          </button>
        )}
      </div>
      <div className="h-64">
        {empty ? (
          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No data yet</div>
        ) : asTable ? (
          <div className="h-full overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground text-left">
                  <th className="py-1.5 font-medium">{table.head[0]}</th>
                  <th className="py-1.5 font-medium text-right">{table.head[1]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {table.rows.map(([k, v]) => (
                  <tr key={k}>
                    <td className="py-1.5 truncate max-w-0 w-full">{k}</td>
                    <td className="py-1.5 text-right tabular-nums whitespace-nowrap pl-4">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

function BillingInsights() {
  const [stats, setStats] = useState<ComprehensiveStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.get<ComprehensiveStats>('/admin/invoices/stats/comprehensive')
      .then(res => setStats(res))
      .catch(() => setFailed(true));
  }, []);

  if (!stats) {
    return (
      <Page title="Billing Insights" requiredPermission="billing.view">
        <div className="p-8 text-center text-sm text-muted-foreground">
          {failed ? 'Could not load billing statistics.' : 'Loading...'}
        </div>
      </Page>
    );
  }

  const revenue = toNum(stats.revenue);
  const cost = toNum(stats.infrastructure_cost);
  const margin = revenue - cost;
  const byMonth = new Map((stats.revenue_per_month ?? []).map((r) => [r.month, toNum(r.revenue)]));
  const months = lastMonths(6).map((m) => ({ month: m, label: monthLabel(m), revenue: byMonth.get(m) ?? 0 }));
  const clients = (stats.top_clients ?? []).map((c) => ({ name: c.name || 'Unnamed', value: toNum(c.total_spent) }));
  const products = (stats.top_products ?? []).map((p) => ({ name: p.name, value: toNum(p.count) })).sort((a, b) => b.value - a.value);
  const paid = toNum(stats.paid_invoices);
  const open = toNum(stats.unpaid_invoices);
  const series = 'var(--viz-series-1)';

  return (
    <Page title="Billing Insights" requiredPermission="billing.view">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-5">
        <StatTile label="Revenue (paid, all time)" value={formatEur(revenue)} />
        <StatTile label="Infrastructure cost" value={formatEur(cost)} hint="Running services, monthly" />
        <StatTile label="Revenue minus cost" value={`${margin < 0 ? '−' : ''}${formatEur(Math.abs(margin))}`} />
        <StatTile label="Stripe balance" value={formatEur(toNum(stats.stripe_balance))} hint="Available now" />
        <StatTile label="Coupon discounts" value={formatEur(toNum(stats.coupons_loss))} />
        <StatTile label="Invoices" value={`${paid} paid`} hint={`${open} open or overdue`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="xl:col-span-2">
          <ChartCard
            title="Revenue by month"
            subtitle="Paid invoices, last 6 months"
            empty={months.every((m) => m.revenue === 0)}
            table={{ head: ['Month', 'Revenue'], rows: months.map((m) => [m.label, formatEur(m.revenue)]) }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={months} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--viz-grid)" vertical={false} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--border)' }} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => eurShort.format(v)} />
                <Tooltip {...tooltipProps} cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }} formatter={(v) => [formatEur(Number(v)), 'Revenue']} />
                <Area type="monotoneX" dataKey="revenue" stroke={series} strokeWidth={2} fill={series} fillOpacity={0.15} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <ChartCard
          title="Top clients by spend"
          subtitle="Paid invoices"
          empty={clients.length === 0}
          table={{ head: ['Client', 'Spent'], rows: clients.map((c) => [c.name, formatEur(c.value)]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={clients} margin={{ top: 0, right: 72, left: 0, bottom: 0 }} barCategoryGap={10}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" tick={axisTick} tickLine={false} axisLine={false} width={120} />
              <Tooltip {...tooltipProps} formatter={(v) => [formatEur(Number(v)), 'Spent']} />
              <Bar dataKey="value" fill={series} radius={[0, 4, 4, 0]} maxBarSize={22}>
                <LabelList dataKey="value" position="right" formatter={(v) => formatEur(Number(v))} style={{ fill: 'var(--foreground)', fontSize: 12 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Top products"
          subtitle="Active services per product"
          empty={products.length === 0}
          table={{ head: ['Product', 'Services'], rows: products.map((p) => [p.name, String(p.value)]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={products} margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap={10}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis type="category" dataKey="name" tick={axisTick} tickLine={false} axisLine={false} width={160} />
              <Tooltip {...tooltipProps} formatter={(v) => [String(v), 'Services']} />
              <Bar dataKey="value" fill={series} radius={[0, 4, 4, 0]} maxBarSize={22}>
                <LabelList dataKey="value" position="right" style={{ fill: 'var(--foreground)', fontSize: 12 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </Page>
  );
}

const GRACE_OPTIONS = [3, 5, 7, 10, 14, 21, 30];

function BillingAutomations() {
  const toast = useToast();
  const [graceDays, setGraceDays] = useState(7);
  const [autoSuspend, setAutoSuspend] = useState(true);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get<{ key: string; value: unknown }[]>('/admin/settings')
      .then((data) => {
        if (!active) return;
        const byKey = new Map(data.map((s) => [s.key, s.value]));
        // Same rule as the billing job: only numbers/booleans count. Strings were written by the
        // old page, which never affected billing, so the effective value is still the default.
        const g = byKey.get('grace_period_days');
        if (typeof g === 'number' && Number.isInteger(g) && g >= 1 && g <= 60) setGraceDays(g);
        const a = byKey.get('auto_suspend_enabled');
        if (typeof a === 'boolean') setAutoSuspend(a);
        setLoadState('ready');
      })
      .catch((e: unknown) => {
        if (!active) return;
        setLoadError(e instanceof Error ? e.message : 'Unknown error');
        setLoadState('error');
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleSave = async () => {
    if (loadState !== 'ready') return;
    setSaving(true);
    try {
      await api.put('/admin/settings', [
        { key: 'grace_period_days', value: graceDays },
        { key: 'auto_suspend_enabled', value: autoSuspend },
      ]);
      toast.success('Billing automation saved. Applies from the next billing run.');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Could not save the settings.');
    } finally {
      setSaving(false);
    }
  };

  const selectCls =
    'w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 disabled:opacity-60';

  return (
    <Page title="Billing Automations" requiredPermission="billing.manage">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <p className="text-sm text-muted-foreground max-w-2xl">
          What happens when an invoice stays unpaid. The billing job checks this every cycle.
        </p>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={loadState !== 'ready' || saving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {loadState === 'error' && (
        <div role="alert" className="mb-4 max-w-2xl rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
          <span>Could not load the current settings ({loadError}). Saving is disabled so nothing is overwritten.</span>
          <button
            type="button"
            className="text-xs underline cursor-pointer shrink-0"
            onClick={() => {
              setLoadState('loading');
              setReloadKey((k) => k + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card shadow-xs p-5 sm:p-6 space-y-5 max-w-2xl">
        <div>
          <label htmlFor="auto-suspend" className="block text-sm font-medium mb-2">Suspend services with unpaid invoices</label>
          <select
            id="auto-suspend"
            value={autoSuspend ? 'on' : 'off'}
            disabled={loadState !== 'ready'}
            onChange={(e) => setAutoSuspend(e.target.value === 'on')}
            className={selectCls}
          >
            <option value="on">Enabled</option>
            <option value="off">Disabled (services keep running)</option>
          </select>
        </div>
        <div>
          <label htmlFor="grace-days" className="block text-sm font-medium mb-2">Grace period after the due date</label>
          <select
            id="grace-days"
            value={graceDays}
            disabled={loadState !== 'ready' || !autoSuspend}
            onChange={(e) => setGraceDays(Number(e.target.value))}
            className={selectCls}
          >
            {GRACE_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d} days{d === 7 ? ' (default)' : ''}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground mt-1.5">
            A service is suspended and stopped once one of its invoices is this many days overdue. Paying the invoice lets you reactivate it.
          </p>
        </div>
        <p className="text-xs text-muted-foreground border-t border-border pt-4">
          Suspended services are never deleted automatically. Terminate them from the service page when you are sure.
        </p>
      </div>
    </Page>
  );
}

export default function BillingRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/billing/invoices" replace />} />
      <Route path="/invoices" element={<BillingInvoices />} />
      <Route path="/tax-rates" element={<TaxRates />} />
      <Route path="/insights" element={<BillingInsights />} />
      <Route path="/automations" element={<BillingAutomations />} />
    </Routes>
  );
}
