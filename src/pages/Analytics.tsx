import { useMemo, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList,
} from 'recharts';
import { Page } from '../components/Layout';
import { useApi } from '../lib/hooks';

// Money arrives as decimal strings ("12.30"); charts need numbers.
type Num = number | string | null | undefined;
const toNum = (v: Num) => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const int = new Intl.NumberFormat('de-DE');
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '—');

interface Report {
  from: string;
  to: string;
  traffic: {
    visits: number;
    daily: { day: string; visits: number }[];
    sources: { source: string; medium: string; visits: number }[];
    campaigns: { campaign: string; source: string; visits: number }[];
    landings: { landing: string; visits: number }[];
  };
  conversions: {
    signups: number;
    orders: number;
    paid_orders: number;
    attributed_signups: number;
    attributed_orders: number;
    by_source: { source: string; medium: string; visits: number; signups: number; orders: number; revenue_net: Num }[];
  };
  products: {
    id: string; name: string; category: string; orders: number; trials: number; active: number; revenue_net: Num;
    top_sources: { source: string; orders: number }[];
  }[];
  customers: {
    new: number;
    daily: { day: string; customers: number }[];
    total: number;
    with_services: number;
    paying: number;
    avg_days_to_first_order: number | null;
  };
  partners: {
    id: string; slug: string; name: string; active: boolean; clicks: number; conversions_total: number;
    product: string; orders: number; active_services: number; revenue_net: Num;
  }[];
}

const TABS = ['Traffic', 'Conversions', 'Products', 'Customers', 'Partners'] as const;
type Tab = (typeof TABS)[number];

const PRESETS: { label: string; days: number }[] = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '12 months', days: 365 },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);
function presetRange(days: number, now = new Date()) {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  return { from: iso(from), to: iso(to) };
}
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

const axisTick = { fontSize: 12, fill: 'var(--muted-foreground)' };
const series = 'var(--viz-series-1)';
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

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border p-4 bg-card shadow-xs">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border p-5 bg-card shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-medium">{title}</h3>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

interface Col<T> {
  label: string;
  render: (row: T) => React.ReactNode;
  right?: boolean;
}

function DataTable<T>({ rows, cols, empty = 'No data in this range.' }: { rows: T[]; cols: Col<T>[]; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground py-6 text-center">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground text-left">
            {cols.map((c) => (
              <th key={c.label} className={`py-1.5 pr-3 font-medium ${c.right ? 'text-right' : ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c.label} className={`py-1.5 pr-3 ${c.right ? 'text-right tabular-nums' : ''}`}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One-series area chart over days, with a table view for exact numbers. */
function DailyChart({ data, label }: { data: { day: string; value: number }[]; label: string }) {
  const [asTable, setAsTable] = useState(false);
  const all = data.every((d) => d.value === 0);
  return (
    <div>
      <div className="flex justify-end -mt-9 mb-3">
        {!all && (
          <button type="button" onClick={() => setAsTable((v) => !v)} className="text-xs text-muted-foreground hover:text-foreground cursor-pointer">
            {asTable ? 'Chart' : 'Table'}
          </button>
        )}
      </div>
      {all ? (
        <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">No data in this range</div>
      ) : asTable ? (
        <div className="h-56 overflow-y-auto">
          <DataTable rows={data} cols={[{ label: 'Day', render: (r) => r.day }, { label, render: (r) => int.format(r.value), right: true }]} />
        </div>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.map((d) => ({ ...d, label: dayLabel(d.day) }))} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--viz-grid)" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={24} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <Tooltip {...tooltipProps} cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }} formatter={(v) => [int.format(Number(v)), label]} />
              <Area type="monotoneX" dataKey="value" stroke={series} strokeWidth={2} fill={series} fillOpacity={0.15} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars for the top entries of a ranking. */
function TopBars({ data, label, money = false }: { data: { name: string; value: number }[]; label: string; money?: boolean }) {
  const top = data.filter((d) => d.value > 0).slice(0, 10);
  if (top.length === 0) return <div className="h-40 flex items-center justify-center text-sm text-muted-foreground">No data in this range</div>;
  const fmt = (v: number) => (money ? eur.format(v) : int.format(v));
  return (
    <div style={{ height: Math.max(120, top.length * 32) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart layout="vertical" data={top} margin={{ top: 0, right: 80, left: 0, bottom: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={axisTick} tickLine={false} axisLine={false} width={170} />
          <Tooltip {...tooltipProps} formatter={(v) => [fmt(Number(v)), label]} />
          <Bar dataKey="value" fill={series} radius={[0, 4, 4, 0]} maxBarSize={20}>
            <LabelList dataKey="value" position="right" formatter={(v) => fmt(Number(v))} style={{ fill: 'var(--foreground)', fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const sourceLabel = (s: string, m?: string) => (m && m !== '(none)' ? `${s} / ${m}` : s);

export default function AnalyticsPage() {
  const [tab, setTab] = useState<Tab>('Traffic');
  const [range, setRange] = useState(() => presetRange(30));
  const [preset, setPreset] = useState<number | null>(30);
  const { data, loading, error } = useApi<Report>(`/admin/analytics?from=${range.from}&to=${range.to}`);
  const r = data && typeof data === 'object' && 'traffic' in data ? data : null;

  const choosePreset = (days: number) => {
    setPreset(days);
    setRange(presetRange(days));
  };
  const setDate = (key: 'from' | 'to', value: string) => {
    if (!value) return;
    setPreset(null);
    setRange((cur) => ({ ...cur, [key]: value }));
  };

  const conversionRows = useMemo(() => r?.conversions.by_source ?? [], [r]);

  return (
    <Page title="Analytics" requiredPermission="analytics.view">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div role="tablist" aria-label="Analytics sections" className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-sm cursor-pointer transition-colors ${tab === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.days}
              onClick={() => choosePreset(p.days)}
              aria-pressed={preset === p.days}
              className={`px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer ${preset === p.days ? 'border-foreground text-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              {p.label}
            </button>
          ))}
          <label className="sr-only" htmlFor="an-from">From</label>
          <input id="an-from" type="date" value={range.from} max={range.to} onChange={(e) => setDate('from', e.target.value)} className="rounded-lg bg-background border border-border px-2 py-1 text-xs" />
          <span className="text-xs text-muted-foreground">to</span>
          <label className="sr-only" htmlFor="an-to">To</label>
          <input id="an-to" type="date" value={range.to} min={range.from} onChange={(e) => setDate('to', e.target.value)} className="rounded-lg bg-background border border-border px-2 py-1 text-xs" />
        </div>
      </div>

      {loading && !r && <div className="p-8 text-center text-muted-foreground text-sm">Loading…</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Could not load analytics: {error}</div>}

      {r && tab === 'Traffic' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Visits" value={int.format(r.traffic.visits)} hint="Counted once per visit, without cookies" />
            <Stat label="Top source" value={r.traffic.sources[0] ? sourceLabel(r.traffic.sources[0].source, r.traffic.sources[0].medium) : '—'} />
            <Stat
              label="From campaigns"
              value={pct(r.traffic.campaigns.reduce((a, c) => a + c.visits, 0), r.traffic.visits)}
              hint="Visits with a utm_campaign"
            />
            <Stat label="Sources" value={int.format(r.traffic.sources.length)} />
          </div>
          <Card title="Visits per day">
            <DailyChart data={r.traffic.daily.map((d) => ({ day: d.day, value: d.visits }))} label="Visits" />
          </Card>
          <div className="grid lg:grid-cols-2 gap-4">
            <Card title="Sources" subtitle="utm_source / utm_medium, otherwise the referring site">
              <DataTable
                rows={r.traffic.sources}
                cols={[
                  { label: 'Source', render: (x) => x.source },
                  { label: 'Medium', render: (x) => x.medium },
                  { label: 'Visits', render: (x) => int.format(x.visits), right: true },
                  { label: 'Share', render: (x) => pct(x.visits, r.traffic.visits), right: true },
                ]}
              />
            </Card>
            <Card title="Campaigns" subtitle="utm_campaign">
              <DataTable
                rows={r.traffic.campaigns}
                empty="No campaign visits yet. Add ?utm_source=…&utm_campaign=… to your links."
                cols={[
                  { label: 'Campaign', render: (x) => x.campaign },
                  { label: 'Source', render: (x) => x.source },
                  { label: 'Visits', render: (x) => int.format(x.visits), right: true },
                ]}
              />
            </Card>
          </div>
          <Card title="Landing pages">
            <DataTable
              rows={r.traffic.landings}
              cols={[
                { label: 'Page', render: (x) => <code className="text-xs">{x.landing}</code> },
                { label: 'Visits', render: (x) => int.format(x.visits), right: true },
              ]}
            />
          </Card>
        </div>
      )}

      {r && tab === 'Conversions' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Sign-ups" value={int.format(r.conversions.signups)} hint={`${int.format(r.conversions.attributed_signups)} with a known source`} />
            <Stat label="Orders" value={int.format(r.conversions.orders)} hint={`${int.format(r.conversions.paid_orders)} paid · ${int.format(r.conversions.attributed_orders)} with a known source`} />
            <Stat label="Visit → sign-up" value={pct(r.conversions.signups, r.traffic.visits)} />
            <Stat label="Sign-up → order" value={pct(r.conversions.orders, r.conversions.signups)} hint="Orders in range per new account" />
          </div>
          <p className="text-xs text-muted-foreground">
            Sources are linked to sign-ups and orders only for visitors who allowed analytics in the cookie banner, so per-source numbers cover part of all conversions.
          </p>
          <Card title="Orders by source">
            <TopBars data={conversionRows.map((c) => ({ name: sourceLabel(c.source, c.medium), value: c.orders }))} label="Orders" />
          </Card>
          <Card title="By source">
            <DataTable
              rows={conversionRows}
              cols={[
                { label: 'Source', render: (x) => sourceLabel(x.source, x.medium) },
                { label: 'Visits', render: (x) => int.format(x.visits), right: true },
                { label: 'Sign-ups', render: (x) => int.format(x.signups), right: true },
                { label: 'Orders', render: (x) => int.format(x.orders), right: true },
                { label: 'Orders / visits', render: (x) => pct(x.orders, x.visits), right: true },
                { label: 'Revenue (net)', render: (x) => eur.format(toNum(x.revenue_net)), right: true },
              ]}
            />
          </Card>
        </div>
      )}

      {r && tab === 'Products' && (
        <div className="space-y-4">
          <Card title="Revenue by product" subtitle="Paid invoices in the range, net, after discounts">
            <TopBars data={r.products.map((p) => ({ name: p.name, value: toNum(p.revenue_net) }))} label="Revenue" money />
          </Card>
          <Card title="Products">
            <DataTable
              rows={r.products}
              cols={[
                { label: 'Product', render: (x) => x.name },
                { label: 'Type', render: (x) => x.category },
                { label: 'Orders', render: (x) => int.format(x.orders), right: true },
                { label: 'Trials', render: (x) => int.format(x.trials), right: true },
                { label: 'Running now', render: (x) => int.format(x.active), right: true },
                { label: 'Revenue (net)', render: (x) => eur.format(toNum(x.revenue_net)), right: true },
                { label: 'Top sources', render: (x) => x.top_sources.map((s) => `${s.source} (${s.orders})`).join(', ') || '—' },
              ]}
            />
          </Card>
        </div>
      )}

      {r && tab === 'Customers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Stat label="New accounts" value={int.format(r.customers.new)} />
            <Stat label="Accounts" value={int.format(r.customers.total)} hint="Active accounts, all time" />
            <Stat label="With a running service" value={int.format(r.customers.with_services)} />
            <Stat label="Paying" value={int.format(r.customers.paying)} hint="Running paid service" />
            <Stat
              label="Days to first order"
              value={r.customers.avg_days_to_first_order == null ? '—' : String(r.customers.avg_days_to_first_order)}
              hint="Average, accounts created in range"
            />
          </div>
          <Card title="New accounts per day">
            <DailyChart data={r.customers.daily.map((d) => ({ day: d.day, value: d.customers }))} label="New accounts" />
          </Card>
        </div>
      )}

      {r && tab === 'Partners' && (
        <div className="space-y-4">
          <Card title="Orders by partner" subtitle="Orders placed through a partner link in the range">
            <TopBars data={r.partners.map((p) => ({ name: p.name || p.slug, value: p.orders }))} label="Orders" />
          </Card>
          <Card title="Partners">
            <DataTable
              rows={r.partners}
              empty="No partners yet."
              cols={[
                { label: 'Partner', render: (x) => <span>{x.name || x.slug}{!x.active && <span className="text-xs text-muted-foreground"> (inactive)</span>}</span> },
                { label: 'Link', render: (x) => <code className="text-xs">/partners/{x.slug}</code> },
                { label: 'Product', render: (x) => x.product || '—' },
                { label: 'Clicks (all time)', render: (x) => int.format(x.clicks), right: true },
                { label: 'Orders', render: (x) => int.format(x.orders), right: true },
                { label: 'Running', render: (x) => int.format(x.active_services), right: true },
                { label: 'Revenue (net)', render: (x) => eur.format(toNum(x.revenue_net)), right: true },
              ]}
            />
          </Card>
        </div>
      )}
    </Page>
  );
}
