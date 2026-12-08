import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, CheckCircle2, AlertTriangle, KeyRound, Plus, ArrowDown, ArrowUp, Search, Clock } from 'lucide-react';
import { Page } from '../components/Layout';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { hasPermission } from '../lib/auth';
import { useToast } from '../components/Toast';
import type { AppliedCost, ProviderOffer, ProviderStatus, ProviderSyncRun } from '../lib/types';
import { useDialog } from '../components/dialogContext';

const eur = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? `€${n.toFixed(2)}` : '—';
};

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : 'never');

function specLine(o: ProviderOffer) {
  const s = o.specs ?? {};
  return [s.cpu, s.ram, s.disk].filter((v): v is string => typeof v === 'string' && v !== '').join(' · ');
}

function PriceChange({ offer }: { offer: ProviderOffer }) {
  if (offer.previous_monthly_net == null || offer.monthly_net == null) return null;
  const prev = Number(offer.previous_monthly_net);
  const now = Number(offer.monthly_net);
  if (!Number.isFinite(prev) || prev === now) return null;
  const up = now > prev;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[10px] ${up ? 'text-red-500' : 'text-green-500'}`}
      title={`Was ${eur(prev)}${offer.price_changed_at ? ` until ${when(offer.price_changed_at)}` : ''}`}
    >
      {up ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />} was {eur(prev)}
    </span>
  );
}

function RunBadge({ run }: { run: ProviderSyncRun | null }) {
  if (!run) return <span className="text-xs text-muted-foreground">Never synced</span>;
  if (!run.finished_at) return <span className="text-xs text-yellow-500">Sync running since {when(run.started_at)}</span>;
  return run.ok ? (
    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
      <CheckCircle2 className="w-3.5 h-3.5 text-green-500" /> Synced {when(run.finished_at)}
      {run.trigger === 'schedule' ? ' (scheduled)' : ''}
    </span>
  ) : (
    <span className="text-xs text-red-500 inline-flex items-start gap-1">
      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> Last sync failed {when(run.finished_at)}: {run.error}
    </span>
  );
}

export default function Providers() {
  const toast = useToast();
  const dialog = useDialog();
  const canManage = hasPermission('products.manage');
  const { data: providers, loading, error, refetch } = useApi<ProviderStatus[]>('/admin/providers');
  const [selected, setSelected] = useState<string>('hetzner_cloud');
  const [syncing, setSyncing] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [dataCenter, setDataCenter] = useState('NL');

  const offersPath = `/admin/providers/${selected}/offers`;
  const { data: offers, loading: offersLoading, refetch: refetchOffers } = useApi<ProviderOffer[]>(offersPath);
  const { data: runs, refetch: refetchRuns } = useApi<ProviderSyncRun[]>(`/admin/providers/${selected}/runs`);

  const current = providers?.find((p) => p.id === selected) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (offers ?? []).filter(
      (o) =>
        (!availableOnly || o.available) &&
        (!kind || o.kind === kind) &&
        (!q || o.offer_id.toLowerCase().includes(q) || o.name.toLowerCase().includes(q) || specLine(o).toLowerCase().includes(q)),
    );
  }, [offers, query, kind, availableOnly]);

  const kinds = useMemo(() => Array.from(new Set((offers ?? []).map((o) => o.kind))), [offers]);
  const rsCenters = useMemo(
    () => Array.from(new Set(['NL', ...(selected === 'reliablesite' ? (offers ?? []).flatMap((o) => o.locations) : [])])).sort(),
    [offers, selected],
  );

  const refreshAll = () => {
    refetch();
    refetchOffers();
    refetchRuns();
  };

  const sync = async (provider: string) => {
    setSyncing(provider);
    try {
      const body = provider === 'reliablesite' ? { data_center: dataCenter } : {};
      const run = await api.post<ProviderSyncRun>(`/admin/providers/${provider}/sync`, body);
      if (run.ok) {
        toast.success(
          `Synced: ${run.offers_seen} offers, ${run.offers_added} new, ${run.offers_removed} gone, ${run.price_changes} price changes`,
        );
      } else {
        toast.error(run.error ?? 'Sync failed');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setSyncing(null);
      refreshAll();
    }
  };

  const applyCosts = async (offer: ProviderOffer) => {
    const ids = offer.linked_products.filter((p) => p.cost_drift).map((p) => p.id);
    if (ids.length === 0) return;
    if (!(await dialog.confirm({ title: `Update cost of ${ids.length} product(s)?`, message: `Sets their cost to ${eur(offer.monthly_net)}. Retail prices stay unchanged.`, confirmLabel: 'Update cost' }))) return;
    setApplying(offer.offer_id);
    try {
      const res = await api.post<AppliedCost[]>(`/admin/providers/${selected}/apply-costs`, { product_ids: ids });
      const losing = res.filter((r) => r.at_or_below_cost);
      toast.success(`Updated cost on ${res.length} product(s)`);
      if (losing.length > 0) {
        toast.error(`Now selling at or below cost: ${losing.map((l) => l.name).join(', ')}. Review their prices.`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update costs');
    } finally {
      setApplying(null);
      refreshAll();
    }
  };

  return (
    <Page title="Providers" requiredPermission="products.view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b border-border pb-5">
        <p className="text-sm text-muted-foreground max-w-3xl">
          What our upstream providers sell right now, and how our products compare. Syncing only reads the provider
          catalog; product costs and prices change only when you apply them.
        </p>
        <button
          onClick={refreshAll}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-foreground/5 transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}
      {loading && !providers && <div className="text-sm text-muted-foreground">Loading providers…</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6" role="tablist" aria-label="Providers">
        {(providers ?? []).map((p) => (
          <div
            key={p.id}
            role="tab"
            tabIndex={0}
            aria-selected={selected === p.id}
            onClick={() => setSelected(p.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(p.id)}
            className={`rounded-2xl border bg-card p-4 shadow-xs cursor-pointer transition-colors flex flex-col gap-3 ${
              selected === p.id ? 'border-foreground/60 ring-2 ring-foreground/10' : 'border-border hover:border-foreground/30'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-foreground">{p.name}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>
              </div>
              {p.configured ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider border border-green-500/30 text-green-500 bg-green-500/10 shrink-0">
                  Connected
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider border border-yellow-500/30 text-yellow-500 bg-yellow-500/10 shrink-0">
                  Not configured
                </span>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-muted-foreground">Available</dt>
                <dd className="font-medium text-foreground">
                  {p.offers_available} / {p.offers_total}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Our products</dt>
                <dd className="font-medium text-foreground">{p.linked_products}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Cost drift</dt>
                <dd className={`font-medium ${p.cost_drift_products ? 'text-yellow-500' : 'text-foreground'}`}>
                  {p.cost_drift_products ?? 'n/a'}
                </dd>
              </div>
            </dl>
            {!p.configured && (
              <p className="text-xs text-muted-foreground">
                <KeyRound className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
                Set{' '}
                {p.credentials.map((c, i) => (
                  <span key={c}>
                    {i > 0 && ' and '}
                    <code className="font-mono text-foreground break-all">{c}</code>
                  </span>
                ))}{' '}
                on the API server.
              </p>
            )}
            <RunBadge run={p.last_run} />
            <div className="flex items-center justify-between gap-2 mt-auto">
              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {p.auto_sync_hours ? `Auto-sync every ${p.auto_sync_hours} h` : 'Manual sync only'}
              </span>
              {canManage && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void sync(p.id);
                  }}
                  disabled={!p.configured || syncing !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-foreground text-background px-3 py-1.5 text-xs font-medium hover:bg-foreground/90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing === p.id ? 'animate-spin' : ''}`} />
                  {syncing === p.id ? 'Syncing…' : 'Sync now'}
                </button>
              )}
            </div>
            {p.id === 'reliablesite' && canManage && (
              <label className="text-[11px] text-muted-foreground flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                Data center
                <select
                  value={dataCenter}
                  onChange={(e) => setDataCenter(e.target.value)}
                  className="rounded-lg bg-background border border-border px-2 py-1 text-xs"
                >
                  {rsCenters.map((dc) => (
                    <option key={dc} value={dc}>
                      {dc}
                    </option>
                  ))}
                </select>
                <span>Syncing also updates linked products.</span>
              </label>
            )}
          </div>
        ))}
      </div>

      <section aria-labelledby="offers-heading">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
          <h2 id="offers-heading" className="text-base font-semibold text-foreground mr-auto">
            {current ? `${current.name} offers` : 'Offers'}
          </h2>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search id, name, CPU…"
              aria-label="Search offers"
              className="w-full sm:w-64 rounded-xl bg-background border border-border pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15"
            />
          </div>
          {kinds.length > 1 && (
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              aria-label="Offer type"
              className="rounded-xl bg-background border border-border px-3 py-2 text-sm"
            >
              <option value="">All types</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {k === 'auction' ? 'Server Auction' : k === 'cloud' ? 'Cloud' : 'Dedicated'}
                </option>
              ))}
            </select>
          )}
          <label className="text-sm text-muted-foreground inline-flex items-center gap-2">
            <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
            Orderable only
          </label>
        </div>

        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-foreground/[0.03] text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left font-medium p-3">Offer</th>
                  <th className="text-left font-medium p-3">Specs</th>
                  <th className="text-left font-medium p-3">Locations</th>
                  <th className="text-right font-medium p-3">Cost / mo (net)</th>
                  <th className="text-right font-medium p-3">Setup</th>
                  <th className="text-right font-medium p-3">Suggested retail</th>
                  <th className="text-left font-medium p-3">Our products</th>
                  <th className="text-right font-medium p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {offersLoading && !offers && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      Loading offers…
                    </td>
                  </tr>
                )}
                {offers && filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      {offers.length === 0
                        ? current?.configured
                          ? 'No offers yet. Run a sync to load the catalog.'
                          : 'Configure this provider on the API server, then sync.'
                        : 'No offers match these filters.'}
                    </td>
                  </tr>
                )}
                {filtered.map((o) => {
                  const drifted = o.linked_products.filter((p) => p.cost_drift);
                  return (
                    <tr key={o.offer_id} className={`align-top ${o.available ? '' : 'opacity-60'}`}>
                      <td className="p-3">
                        <div className="font-medium text-foreground">{o.name}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <code className="font-mono text-xs text-muted-foreground">{o.offer_id}</code>
                          {o.kind === 'auction' && (
                            <span className="px-1.5 rounded border border-border text-[10px] uppercase">Auction</span>
                          )}
                          {o.deprecated && (
                            <span className="px-1.5 rounded border border-red-500/30 text-red-500 text-[10px] uppercase">Deprecated</span>
                          )}
                          {!o.available && !o.deprecated && (
                            <span className="px-1.5 rounded border border-yellow-500/30 text-yellow-500 text-[10px] uppercase">
                              Not orderable
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-xs text-muted-foreground max-w-xs">{specLine(o) || '—'}</td>
                      <td className="p-3 text-xs font-mono text-muted-foreground">{o.locations.join(', ') || '—'}</td>
                      <td className="p-3 text-right">
                        <div className="font-medium text-foreground">{eur(o.monthly_net)}</div>
                        <PriceChange offer={o} />
                      </td>
                      <td className="p-3 text-right text-muted-foreground">{eur(o.setup_net)}</td>
                      <td className="p-3 text-right text-muted-foreground">{eur(o.suggested_price)}</td>
                      <td className="p-3 text-xs">
                        {o.linked_products.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <ul className="space-y-1">
                            {o.linked_products.map((p) => (
                              <li key={p.id}>
                                <span className={p.hidden ? 'text-muted-foreground' : 'text-foreground'}>{p.name}</span>{' '}
                                <span className="text-muted-foreground">
                                  ({eur(p.cost)} → {eur(p.price)})
                                </span>
                                {p.cost_drift && (
                                  <span className="ml-1 text-yellow-500" title="Product cost differs from the provider price">
                                    cost drift
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col items-end gap-1.5">
                          {canManage && o.available && o.kind !== 'auction' && (
                            <Link
                              to={`/products/new?provider=${encodeURIComponent(selected)}&offer=${encodeURIComponent(o.offer_id)}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-border px-2.5 py-1 text-xs hover:bg-foreground/5"
                            >
                              <Plus className="w-3.5 h-3.5" /> Create product
                            </Link>
                          )}
                          {canManage && drifted.length > 0 && selected !== 'reliablesite' && (
                            <button
                              onClick={() => void applyCosts(o)}
                              disabled={applying !== null}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-yellow-500/40 text-yellow-600 dark:text-yellow-400 px-2.5 py-1 text-xs hover:bg-yellow-500/10 disabled:opacity-40 cursor-pointer"
                            >
                              {applying === o.offer_id ? 'Applying…' : `Apply cost to ${drifted.length}`}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-labelledby="runs-heading" className="mt-6">
        <h2 id="runs-heading" className="text-base font-semibold text-foreground mb-3">
          Sync history
        </h2>
        {(runs ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No syncs yet.</p>
        ) : (
          <ul className="rounded-2xl border border-border bg-card divide-y divide-border text-xs">
            {(runs ?? []).map((r) => (
              <li key={r.id} className="p-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className={r.ok ? 'text-green-500' : r.finished_at ? 'text-red-500' : 'text-yellow-500'}>
                  {r.ok ? 'OK' : r.finished_at ? 'Failed' : 'Running'}
                </span>
                <span className="text-muted-foreground">{when(r.started_at)}</span>
                <span className="text-muted-foreground">{r.trigger}</span>
                {r.ok && (
                  <span className="text-foreground">
                    {r.offers_seen} offers · {r.offers_added} new · {r.offers_removed} gone · {r.price_changes} price changes
                  </span>
                )}
                {r.error && <span className="text-red-500 break-all">{r.error}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  );
}
