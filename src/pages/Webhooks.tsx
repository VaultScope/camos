import { useMemo, useState } from 'react';
import { Plus, Send, Pencil, Trash2, History, CheckCircle2, AlertTriangle, Copy, Check } from 'lucide-react';
import { Page } from '../components/Layout';
import { Modal } from '../components/Modal';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { hasPermission } from '../lib/auth';
import { useToast } from '../components/Toast';

export interface WebhookEventDef {
  id: string;
  group: string;
  label: string;
  description: string;
}

export interface WebhookItem {
  id: string;
  name: string;
  kind: 'discord' | 'json';
  url_hint: string;
  events: string[];
  enabled: boolean;
  signed: boolean;
  created_at: string;
  updated_at: string;
  last_delivery_at: string | null;
  last_status: 'ok' | 'error' | null;
  last_error: string | null;
  sent_24h: number;
  failed_24h: number;
  pending: number;
}

interface Delivery {
  id: string;
  event: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  attempts: number;
  response_status: number | null;
  error: string | null;
  is_test: boolean;
  payload: { title?: string };
  created_at: string;
  delivered_at: string | null;
  next_attempt_at: string;
}

interface TestResult {
  ok: boolean;
  status: number | null;
  error: string | null;
  event: string;
}

interface FormState {
  id: string | null;
  name: string;
  kind: 'discord' | 'json';
  url: string;
  events: string[];
  enabled: boolean;
}

const EMPTY_FORM: FormState = { id: null, name: '', kind: 'discord', url: '', events: [], enabled: true };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'never');

const btn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-foreground/5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50';
const input =
  'w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50';

function StatusBadge({ w }: { w: WebhookItem }) {
  if (!w.enabled) return <span className="text-xs text-muted-foreground">Paused</span>;
  if (w.last_status === 'error')
    return (
      <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
        <AlertTriangle className="w-3.5 h-3.5" /> Last delivery failed
      </span>
    );
  if (w.last_status === 'ok')
    return (
      <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" /> Delivering
      </span>
    );
  return <span className="text-xs text-muted-foreground">No deliveries yet</span>;
}

export default function Webhooks() {
  const { data: hooks, loading, error, refetch } = useApi<WebhookItem[]>('/admin/webhooks');
  const { data: events } = useApi<WebhookEventDef[]>('/admin/webhooks/events');
  const toast = useToast();
  const canManage = hasPermission('webhooks.manage');

  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState<WebhookItem | null>(null);
  const [testEvent, setTestEvent] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [historyFor, setHistoryFor] = useState<WebhookItem | null>(null);
  const [deleting, setDeleting] = useState<WebhookItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const history = useApi<Delivery[]>(historyFor ? `/admin/webhooks/${historyFor.id}/deliveries` : null);

  const grouped = useMemo(() => {
    const map = new Map<string, WebhookEventDef[]>();
    for (const e of events ?? []) map.set(e.group, [...(map.get(e.group) ?? []), e]);
    return [...map.entries()];
  }, [events]);
  const label = (id: string) => events?.find((e) => e.id === id)?.label ?? id;

  const openCreate = () => {
    setFormError('');
    setForm({ ...EMPTY_FORM });
  };
  const openEdit = (w: WebhookItem) => {
    setFormError('');
    setForm({ id: w.id, name: w.name, kind: w.kind, url: '', events: [...w.events], enabled: w.enabled });
  };

  const toggleEvent = (id: string) =>
    setForm((f) => f && { ...f, events: f.events.includes(id) ? f.events.filter((e) => e !== id) : [...f.events, id] });
  const toggleGroup = (ids: string[]) =>
    setForm((f) => {
      if (!f) return f;
      const all = ids.every((id) => f.events.includes(id));
      return { ...f, events: all ? f.events.filter((e) => !ids.includes(e)) : [...new Set([...f.events, ...ids])] };
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.name.trim()) return setFormError('Give the webhook a name.');
    if (!form.id && !form.url.trim()) return setFormError('Paste the webhook URL.');
    if (form.events.length === 0) return setFormError('Select at least one event.');
    setSaving(true);
    setFormError('');
    try {
      if (form.id) {
        await api.put(`/admin/webhooks/${form.id}`, {
          name: form.name,
          events: form.events,
          enabled: form.enabled,
          ...(form.url.trim() ? { url: form.url.trim() } : {}),
        });
        toast.success('Webhook saved.');
      } else {
        const created = await api.post<WebhookItem & { secret: string | null }>('/admin/webhooks', {
          name: form.name,
          kind: form.kind,
          url: form.url.trim(),
          events: form.events,
          enabled: form.enabled,
        });
        toast.success('Webhook created. Use "Test" to check it.');
        if (created.secret) {
          setCopied(false);
          setSecret(created.secret);
        }
      }
      setForm(null);
      refetch();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not save the webhook.');
    } finally {
      setSaving(false);
    }
  };

  const setEnabled = async (w: WebhookItem, enabled: boolean) => {
    setBusyId(w.id);
    try {
      await api.put(`/admin/webhooks/${w.id}`, { enabled });
      refetch();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not update the webhook.');
    } finally {
      setBusyId(null);
    }
  };

  const runTest = async () => {
    if (!testing) return;
    setTestBusy(true);
    setTestResult(null);
    try {
      const res = await api.post<TestResult>(`/admin/webhooks/${testing.id}/test`, { event: testEvent || undefined });
      setTestResult(res);
      refetch();
    } catch (err: unknown) {
      setTestResult({ ok: false, status: null, error: err instanceof Error ? err.message : 'Test failed', event: testEvent });
    } finally {
      setTestBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      await api.delete(`/admin/webhooks/${deleting.id}`);
      toast.success('Webhook deleted.');
      setDeleting(null);
      refetch();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the webhook.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Page title="Webhooks" requiredPermission="webhooks.view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Send events to Discord channels or your own HTTPS endpoints. Each webhook gets only the events you pick.
        </p>
        {canManage && (
          <button type="button" onClick={openCreate} className={`${btnPrimary} shrink-0`}>
            <Plus className="w-4 h-4" /> New webhook
          </button>
        )}
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 mb-4">{error}</div>}

      {loading && !hooks ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div>
      ) : (hooks ?? []).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <p className="text-sm font-medium">No webhooks yet</p>
          <p className="text-xs text-muted-foreground">
            In Discord: Channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL.
          </p>
          {canManage && (
            <button type="button" onClick={openCreate} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Add your first webhook
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {(hooks ?? []).map((w) => (
            <div key={w.id} className="rounded-2xl border border-border bg-card shadow-xs p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold">{w.name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full border border-border text-muted-foreground">
                      {w.kind === 'discord' ? 'Discord' : w.signed ? 'JSON · signed' : 'JSON'}
                    </span>
                    <StatusBadge w={w} />
                  </div>
                  <div className="text-xs text-muted-foreground font-mono truncate">{w.url_hint}</div>
                  <div className="flex flex-wrap gap-1.5" aria-label="Events">
                    {w.events.map((e) => (
                      <span key={e} className="text-[11px] px-2 py-0.5 rounded-md bg-foreground/5 text-foreground/80" title={e}>
                        {label(e)}
                      </span>
                    ))}
                  </div>
                  <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                    <span>Last delivery: {when(w.last_delivery_at)}</span>
                    <span>24h: {w.sent_24h} sent · {w.failed_24h} failed</span>
                    {w.pending > 0 && <span>{w.pending} queued</span>}
                  </div>
                  {w.last_status === 'error' && w.last_error && (
                    <div className="text-[11px] text-red-600 dark:text-red-400 break-words">{w.last_error}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canManage && (
                    <label className="inline-flex items-center gap-2 text-xs mr-1 cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-foreground"
                        checked={w.enabled}
                        disabled={busyId === w.id}
                        onChange={(e) => void setEnabled(w, e.target.checked)}
                        aria-label={`Enable ${w.name}`}
                      />
                      Enabled
                    </label>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => {
                        setTesting(w);
                        setTestEvent(w.events[0] ?? '');
                        setTestResult(null);
                      }}
                    >
                      <Send className="w-3.5 h-3.5" /> Test
                    </button>
                  )}
                  <button type="button" className={btn} onClick={() => setHistoryFor(w)}>
                    <History className="w-3.5 h-3.5" /> History
                  </button>
                  {canManage && (
                    <button type="button" className={btn} onClick={() => openEdit(w)} aria-label={`Edit ${w.name}`}>
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className={`${btn} text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/10`}
                      onClick={() => setDeleting(w)}
                      aria-label={`Delete ${w.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / edit */}
      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        busy={saving}
        size="lg"
        title={form?.id ? 'Edit webhook' : 'New webhook'}
        description="Discord messages use the new component layout with a link back to CAMOS. Mentions are never sent."
        footer={
          <>
            <button type="button" className={btn} onClick={() => setForm(null)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="webhook-form" className={btnPrimary} disabled={saving}>
              {saving ? 'Saving...' : form?.id ? 'Save' : 'Create webhook'}
            </button>
          </>
        }
      >
        {form && (
          <form id="webhook-form" onSubmit={save} className="space-y-5" noValidate>
            {formError && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="wh-name" className="block text-sm font-medium mb-1.5">Name</label>
                <input
                  id="wh-name"
                  data-autofocus
                  className={input}
                  maxLength={80}
                  value={form.name}
                  placeholder="e.g. #orders channel"
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="wh-kind" className="block text-sm font-medium mb-1.5">Type</label>
                <select
                  id="wh-kind"
                  className={input}
                  value={form.kind}
                  disabled={Boolean(form.id)}
                  onChange={(e) => setForm({ ...form, kind: e.target.value as FormState['kind'] })}
                >
                  <option value="discord">Discord</option>
                  <option value="json">JSON (any HTTPS endpoint)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="wh-url" className="block text-sm font-medium mb-1.5">Webhook URL</label>
              <input
                id="wh-url"
                className={`${input} font-mono text-xs`}
                value={form.url}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  form.id
                    ? 'Leave empty to keep the current URL'
                    : form.kind === 'discord'
                      ? 'https://discord.com/api/webhooks/…'
                      : 'https://example.com/hooks/vaultscope'
                }
                onChange={(e) => setForm({ ...form, url: e.target.value })}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                {form.kind === 'discord'
                  ? 'Channel settings → Integrations → Webhooks → Copy Webhook URL. Stored encrypted and never shown again.'
                  : 'Receives a signed POST (X-VaultScope-Signature: sha256=HMAC of "timestamp.body"). The secret is shown once after creating.'}
              </p>
            </div>

            <fieldset>
              <legend className="block text-sm font-medium mb-2">Events</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {grouped.map(([group, defs]) => {
                  const ids = defs.map((d) => d.id);
                  const all = ids.every((id) => form.events.includes(id));
                  return (
                    <div key={group} className="rounded-xl border border-border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</span>
                        <button type="button" className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer" onClick={() => toggleGroup(ids)}>
                          {all ? 'None' : 'All'}
                        </button>
                      </div>
                      {defs.map((d) => (
                        <label key={d.id} className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 accent-foreground"
                            checked={form.events.includes(d.id)}
                            onChange={() => toggleEvent(d.id)}
                          />
                          <span>
                            <span className="block text-sm">{d.label}</span>
                            <span className="block text-[11px] text-muted-foreground">{d.description}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-foreground"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              Enabled
            </label>
          </form>
        )}
      </Modal>

      {/* One-time signing secret */}
      <Modal
        open={secret !== null}
        onClose={() => setSecret(null)}
        size="md"
        title="Signing secret"
        description="Copy it into your receiver now. It is stored encrypted and cannot be shown again."
        footer={
          <button type="button" className={btnPrimary} onClick={() => setSecret(null)}>
            I saved the secret
          </button>
        }
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <code className="flex-1 px-3 py-2 rounded-xl bg-background border border-border font-mono text-xs break-all select-all">{secret}</code>
          <button
            type="button"
            className={btn}
            onClick={() => {
              if (secret) void navigator.clipboard?.writeText(secret).then(() => setCopied(true)).catch(() => {});
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </Modal>

      {/* Test */}
      <Modal
        open={testing !== null}
        onClose={() => setTesting(null)}
        busy={testBusy}
        size="sm"
        title={`Test "${testing?.name ?? ''}"`}
        description="Sends a realistic example marked [Test]. Nothing in your data changes."
        footer={
          <>
            <button type="button" className={btn} onClick={() => setTesting(null)} disabled={testBusy}>
              Close
            </button>
            <button type="button" className={btnPrimary} onClick={() => void runTest()} disabled={testBusy}>
              <Send className="w-4 h-4" /> {testBusy ? 'Sending...' : 'Send test'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="wh-test-event" className="block text-sm font-medium mb-1.5">Event</label>
            <select id="wh-test-event" className={input} value={testEvent} onChange={(e) => setTestEvent(e.target.value)}>
              {(testing?.events ?? []).map((e) => (
                <option key={e} value={e}>
                  {label(e)}
                </option>
              ))}
            </select>
          </div>
          {testResult && (
            <div
              role="status"
              className={`rounded-xl border px-3 py-2 text-sm ${
                testResult.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
              }`}
            >
              {testResult.ok
                ? `Delivered (HTTP ${testResult.status ?? 200}). Check the channel.`
                : `Failed: ${testResult.error ?? 'unknown error'}`}
            </div>
          )}
        </div>
      </Modal>

      {/* History */}
      <Modal
        open={historyFor !== null}
        onClose={() => setHistoryFor(null)}
        size="lg"
        title={`Deliveries · ${historyFor?.name ?? ''}`}
        description="Last 30 deliveries. Failed ones are retried up to 5 times with growing delays."
      >
        {history.loading && !history.data ? (
          <div className="text-sm text-muted-foreground">Loading...</div>
        ) : (history.data ?? []).length === 0 ? (
          <div className="text-sm text-muted-foreground">Nothing sent yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground text-left">
                <th className="py-1.5 font-medium">When</th>
                <th className="py-1.5 font-medium">Event</th>
                <th className="py-1.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(history.data ?? []).map((d) => (
                <tr key={d.id} className="align-top">
                  <td className="py-2 pr-3 whitespace-nowrap text-xs text-muted-foreground">{when(d.created_at)}</td>
                  <td className="py-2 pr-3">
                    <div className="text-sm">{d.payload?.title || label(d.event)}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {label(d.event)}
                      {d.is_test ? ' · test' : ''}
                    </div>
                  </td>
                  <td className="py-2 text-xs">
                    <span
                      className={
                        d.status === 'sent'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : d.status === 'failed'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-muted-foreground'
                      }
                    >
                      {d.status === 'pending' && d.attempts > 0 ? `retrying (${d.attempts}/5)` : d.status}
                    </span>
                    {d.response_status != null && <span className="text-muted-foreground"> · {d.response_status}</span>}
                    {d.error && <div className="text-[11px] text-muted-foreground break-words max-w-xs">{d.error}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>

      {/* Delete */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        busy={busyId === deleting?.id}
        size="sm"
        title="Delete webhook?"
        footer={
          <>
            <button type="button" className={btn} onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              type="button"
              data-autofocus
              className={`${btnPrimary} bg-red-600 hover:bg-red-700 text-white`}
              onClick={() => void confirmDelete()}
              disabled={busyId === deleting?.id}
            >
              Delete
            </button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{deleting?.name}</strong> stops receiving events and its delivery history is removed.
        </p>
      </Modal>
    </Page>
  );
}
