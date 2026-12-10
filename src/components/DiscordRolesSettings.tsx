import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, RefreshCw, Stethoscope, Upload, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from './Toast';

export interface DiscordSettingsValues {
  discord_enabled: boolean;
  discord_client_id: string;
  discord_client_secret: string;
  discord_bot_token: string;
  discord_guild_id: string;
  discord_partner_role_id: string;
  discord_verified_customer_role_id: string;
}

export interface DiscordStatus {
  enabled: boolean;
  oauth_ready: boolean;
  bot_ready: boolean;
  client_id_set: boolean;
  client_secret_set: boolean;
  bot_token_set: boolean;
  guild_id_valid: boolean;
  partner_role_id_valid: boolean;
  verified_customer_role_id_valid: boolean;
  metadata_registered_at: string | null;
  redirect_uri: string;
  verification_url: string;
  linked_customers: number;
  failing_links: number;
  fields: { key: string; name: string; description: string }[];
}

export interface SetupCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface Props {
  values: DiscordSettingsValues;
  configuredSecrets: Record<string, boolean>;
  onChange: (key: keyof DiscordSettingsValues, value: string | boolean) => void;
  /** Changes after every settings save, so the status is read again. */
  refreshKey?: number;
}

const inputCls =
  'w-full rounded-xl border border-border bg-background p-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 transition-colors';
const labelCls = 'block text-xs font-medium text-muted-foreground uppercase mb-1.5';
const btnCls =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-border bg-background hover:bg-muted transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const isSnowflake = (v: string) => v === '' || /^\d{15,21}$/.test(v.trim());

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <XCircle className="w-3.5 h-3.5 text-muted-foreground" />}
      <span className={ok ? '' : 'text-muted-foreground'}>{label}</span>
    </li>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div className="flex gap-2">
        <input readOnly value={value} className={inputCls} aria-label={label} />
        <button
          type="button"
          className={btnCls}
          aria-label={`Copy ${label}`}
          onClick={() => {
            void navigator.clipboard?.writeText(value);
            toast.success('Copied');
          }}
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DiscordRolesSettings({ values, configuredSecrets, onChange, refreshKey = 0 }: Props) {
  const toast = useToast();
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  const [busy, setBusy] = useState<'' | 'register' | 'sync' | 'check'>('');
  const [checks, setChecks] = useState<SetupCheck[] | null>(null);

  const load = useCallback(() => {
    api
      .get<DiscordStatus>('/admin/discord')
      .then((s) => setStatus(s && Array.isArray(s.fields) && typeof s.redirect_uri === 'string' ? s : null))
      .catch(() => setStatus(null));
  }, []);
  useEffect(() => {
    load();
    if (refreshKey === 0) return;
    // The server registers the linked-role fields right after a save; read the result.
    const t = window.setTimeout(load, 2500);
    return () => window.clearTimeout(t);
  }, [load, refreshKey]);

  const runCheck = async () => {
    setBusy('check');
    try {
      const res = await api.post<{ ok: boolean; checks: SetupCheck[] }>('/admin/discord/check', {});
      setChecks(Array.isArray(res?.checks) ? res.checks : []);
      if (res?.ok) toast.success('Discord setup looks good');
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not check the setup');
    } finally {
      setBusy('');
    }
  };

  const register = async () => {
    setBusy('register');
    try {
      await api.post('/admin/discord/register-metadata', {});
      toast.success('Linked-role fields registered on Discord');
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Discord rejected the request');
    } finally {
      setBusy('');
    }
  };

  const syncAll = async () => {
    setBusy('sync');
    try {
      const s = await api.post<{ linked: number; synced: number; failed: number; revoked: number }>('/admin/discord/sync', {});
      toast.success(`Resynced ${s.synced} of ${s.linked} linked accounts${s.failed ? `, ${s.failed} failed` : ''}`);
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Resync failed');
    } finally {
      setBusy('');
    }
  };

  const idField = (key: keyof DiscordSettingsValues, label: string, hint: string) => {
    const v = String(values[key] ?? '');
    const bad = !isSnowflake(v);
    return (
      <div>
        <label className={labelCls} htmlFor={key}>{label}</label>
        <input
          id={key}
          inputMode="numeric"
          value={v}
          onChange={(e) => onChange(key, e.target.value.trim())}
          placeholder="e.g. 1234567890123456789"
          className={`${inputCls} ${bad ? 'border-destructive' : ''}`}
          aria-invalid={bad}
        />
        <p className={`text-[11px] mt-1 ${bad ? 'text-destructive' : 'text-muted-foreground'}`}>
          {bad ? 'Discord IDs are 17-20 digits.' : hint}
        </p>
      </div>
    );
  };

  const secretField = (key: 'discord_client_secret' | 'discord_bot_token', label: string) => (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-xs font-medium text-muted-foreground uppercase" htmlFor={key}>{label}</label>
        {configuredSecrets[key] && <span className="text-[10px] font-mono text-emerald-500">Configured</span>}
      </div>
      <input
        id={key}
        type="password"
        autoComplete="new-password"
        value={values[key]}
        onChange={(e) => onChange(key, e.target.value)}
        placeholder={configuredSecrets[key] ? '•••••••••••••••• (leave blank to keep)' : ''}
        className={inputCls}
      />
    </div>
  );

  return (
    <section className="rounded-2xl border border-border bg-card shadow-xs p-5 sm:p-6" aria-labelledby="discord-roles-heading">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-border pb-2.5 mb-4">
        <div>
          <h3 id="discord-roles-heading" className="text-sm font-semibold">Discord Roles</h3>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl">
            Customers link their Discord account in the dashboard. The bot gives the <strong>Verified Customer</strong> role
            (active account, verified email) and the <strong>Partner</strong> role (switch on the customer page). Service counts per
            category are sent as linked-role values: create roles for them in Discord → Server Settings → Roles → Links.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(values.discord_enabled)}
            onChange={(e) => onChange('discord_enabled', e.target.checked)}
            className="h-4 w-4 accent-foreground"
          />
          Enabled
        </label>
      </div>

      <div className="space-y-5">
        <div>
          <h4 className="text-xs font-semibold mb-2">1. Discord application</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {idField('discord_client_id', 'Application (Client) ID', 'Developer Portal → General Information.')}
            {secretField('discord_client_secret', 'Client Secret')}
          </div>
          {status && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              <CopyField label="OAuth2 Redirect (add in Portal → OAuth2)" value={status.redirect_uri} />
              <CopyField label="Linked Roles Verification URL (Portal → General)" value={status.verification_url} />
            </div>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold mb-2">2. Bot and server</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {secretField('discord_bot_token', 'Bot Token')}
            {idField('discord_guild_id', 'Server (Guild) ID', 'Right-click the server → Copy Server ID.')}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Invite the bot with the <strong>Manage Roles</strong> permission and drag its role above the roles below.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold mb-2">3. Roles given by the bot</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {idField('discord_verified_customer_role_id', 'Verified Customer Role ID', 'Linked account, active, verified email.')}
            {idField('discord_partner_role_id', 'Partner Role ID', 'Customers marked as Partner in CAMOS.')}
          </div>
        </div>

        <div>
          <h4 className="text-xs font-semibold mb-2">4. Linked-role values (counts of running services)</h4>
          {status && (
            <ul className="text-xs text-muted-foreground grid grid-cols-1 sm:grid-cols-2 gap-1 mb-3">
              {status.fields.map((f) => (
                <li key={f.key}>
                  <code className="text-foreground">{f.key}</code> — {f.name}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnCls} onClick={register} disabled={busy !== ''}>
              <Upload className="w-3.5 h-3.5" />
              {busy === 'register' ? 'Registering…' : status?.metadata_registered_at ? 'Register again' : 'Register on Discord'}
            </button>
            <button type="button" className={btnCls} onClick={syncAll} disabled={busy !== '' || !status?.oauth_ready}>
              <RefreshCw className="w-3.5 h-3.5" />
              {busy === 'sync' ? 'Resyncing…' : 'Resync all linked accounts'}
            </button>
            <span className="text-[11px] text-muted-foreground">Fields are registered automatically after saving. Accounts resync every 10 minutes.</span>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h4 className="text-xs font-semibold">5. Check with Discord</h4>
            <button type="button" className={btnCls} onClick={runCheck} disabled={busy !== ''}>
              <Stethoscope className="w-3.5 h-3.5" />
              {busy === 'check' ? 'Checking…' : 'Check setup'}
            </button>
          </div>
          {checks && (
            <ul className="rounded-xl border border-border bg-background divide-y divide-border text-xs" aria-label="Setup checks">
              {checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2 px-3 py-2">
                  {c.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-500" aria-label="OK" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-destructive" aria-label="Needs attention" />
                  )}
                  <span className="min-w-0">
                    <span className="font-medium">{c.label}</span>
                    {!c.ok && c.detail && <span className="block text-muted-foreground mt-0.5 break-words">{c.detail}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!checks && (
            <p className="text-[11px] text-muted-foreground">
              Asks Discord whether the bot token, secret, URLs, linked-role fields, bot permissions and role order are right.
            </p>
          )}
        </div>

        {status && (
          <div className="rounded-xl border border-border bg-background p-3 text-xs">
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              <Check ok={status.oauth_ready} label="Customers can link (enabled, ID, secret)" />
              <Check ok={status.bot_ready} label="Bot can give roles (token, server ID)" />
              <Check ok={status.verified_customer_role_id_valid} label="Verified Customer role set" />
              <Check ok={status.partner_role_id_valid} label="Partner role set" />
              <Check
                ok={Boolean(status.metadata_registered_at)}
                label={status.metadata_registered_at ? `Fields registered ${new Date(status.metadata_registered_at).toLocaleString()}` : 'Fields not registered yet'}
              />
              <li className="text-muted-foreground">
                {status.linked_customers} linked account{status.linked_customers === 1 ? '' : 's'}
                {status.failing_links > 0 && <span className="text-amber-500"> · {status.failing_links} with errors</span>}
              </li>
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

export default DiscordRolesSettings;
