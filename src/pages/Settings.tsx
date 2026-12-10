import { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Page } from '../components/Layout';
import { Save, Send, Undo2 } from 'lucide-react';
import { SETTINGS_SECTIONS, type SettingsSectionId } from '../lib/settingsSections';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import { HelpTooltip } from '../components/HelpTooltip';
import type { Setting } from '../lib/types';
import { DiscordRolesSettings, type DiscordSettingsValues } from '../components/DiscordRolesSettings';

const SECRET_SETTING_KEYS = [
  'smtpPass',
  'stripe_live_secret_key',
  'stripe_webhook_secret',
  'stripe_sandbox_secret_key',
  'pelican_app_api_key',
  'pelican_client_api_key',
  'cloudflare_api_token',
  'discord_client_secret',
  'discord_bot_token',
] as const;

type SecretSettingKey = (typeof SECRET_SETTING_KEYS)[number];

function isSecretSettingKey(key: string): key is SecretSettingKey {
  return (SECRET_SETTING_KEYS as readonly string[]).includes(key);
}

function isMaskedSecretPlaceholder(value: unknown): boolean {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^[•*]+$/.test(trimmed)) return true;
  if (trimmed.includes('••••') || trimmed === '__CONFIGURED__') return true;
  return false;
}


const inputCls =
  'w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 transition-colors';
const monoInputCls = `${inputCls} font-mono`;
const sectionCls = 'rounded-2xl border border-border bg-card shadow-xs p-5 sm:p-6';

export default function Settings() {
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [configuredSecrets, setConfiguredSecrets] = useState<Record<string, boolean>>({});
  const [dirtySecrets, setDirtySecrets] = useState<Record<string, boolean>>({});
  const [loadedKeys, setLoadedKeys] = useState<Set<string>>(() => new Set());
  const [baseline, setBaseline] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [saveCount, setSaveCount] = useState(0);
  const { section: sectionParam } = useParams();
  const section: SettingsSectionId = SETTINGS_SECTIONS.some((s) => s.id === sectionParam)
    ? (sectionParam as SettingsSectionId)
    : 'company';
  const toast = useToast();
  const [settings, setSettings] = useState({
    companyName: '',
    legalName: '',
    storefrontUrl: '',
    adminUrl: '',
    addressStreet: '',
    addressCity: '',
    addressState: '',
    addressPostal: '',
    addressCountry: 'DE',
    phone: '',
    vatId: '',
    taxNumber: '',
    registrationNumber: '',
    registrationCourt: '',
    currency: 'EUR',
    currencySymbol: '€',
    timezone: 'Europe/Berlin',
    locale: 'de-DE',
    dateFormat: 'DD.MM.YYYY',
    smtpHost: '',
    smtpPort: 587,
    smtpUser: '',
    smtpPass: '',
    smtpSender: '',
    smtpReplyTo: '',
    smtpFromName: '',
    taxMode: 'small_business',
    defaultTaxRate: 0,
    reverseChargeEnabled: true,
    reliablesite_auto_fx_enabled: true,
    reliablesite_usd_to_eur_rate: 0.91,
    reliablesite_markup_percent: 15,
    invoicePrefix: 'INV',
    invoiceNextNumber: 901,
    invoiceDueDays: 14,
    invoiceFooter: '',
    bankName: '',
    bankIban: '',
    bankBic: '',
    bankAccountHolder: '',
    paymentMethods: '',
    logoUrl: '',
    faviconUrl: '',
    brandColor: '#6366f1',
    supportEmail: '',
    supportPhone: '',
    supportHours: '',
    tosUrl: '',
    privacyUrl: '',
    imprintUrl: '',
    refundUrl: '',
    lowStockThreshold: 3,
    sessionTimeout: 60,
    maxLoginAttempts: 5,
    requireMfaStaff: true,
    stripe_live_public_key: '',
    stripe_live_secret_key: '',
    stripe_webhook_secret: '',
    stripe_sandbox_public_key: '',
    stripe_sandbox_secret_key: '',
    stripe_sandbox_mode: false,
    pelican_url: 'https://ocd.vaultscope.de',
    pelican_app_api_key: '',
    pelican_client_api_key: '',
    pelican_default_egg_id: 1,
    pelican_default_node_id: 1,
    cloudflare_api_token: '',
    cloudflare_zone_id: '',
    cloudflare_target_ip: '176.9.0.167',
    custom_domain: '',
    discord_enabled: false,
    discord_client_id: '',
    discord_client_secret: '',
    discord_bot_token: '',
    discord_guild_id: '',
    discord_partner_role_id: '',
    discord_verified_customer_role_id: '',
  });
  const [pelicanStatus, setPelicanStatus] = useState<any>(null);
  const [testingPelican, setTestingPelican] = useState(false);

  const testPelicanConnection = async () => {
    setTestingPelican(true);
    try {
      const res = await api.get<any>('/admin/ocd/pelican/status');
      setPelicanStatus(res);
      if (res?.connected) {
        toast.success(`Connected to Pelican Panel (${res.pelican_url}) — ${res.nodes_count || 0} node(s), ${res.eggs_count || 0} egg(s)`);
      } else {
        toast.error(res?.error || res?.message || 'Pelican API not connected yet');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to test Pelican connection');
    } finally {
      setTestingPelican(false);
    }
  };

  useEffect(() => {
    api.get<Setting[]>('/admin/settings').then((data) => {
      const mapped: Record<string, any> = {};
      const configured: Record<string, boolean> = {};
      data.forEach((s) => {
        if (s.key.endsWith('_configured')) {
          const baseKey = s.key.slice(0, -'_configured'.length);
          if (isSecretSettingKey(baseKey)) {
            configured[baseKey] = Boolean(s.value);
          }
          return;
        }
        if (isSecretSettingKey(s.key)) {
          if (typeof s.value === 'boolean') {
            configured[s.key] = s.value;
          } else if (s.value && typeof s.value === 'object' && 'configured' in (s.value as Record<string, unknown>)) {
            configured[s.key] = Boolean((s.value as Record<string, unknown>).configured);
          } else if (typeof s.value === 'string' && s.value.trim().length > 0) {
            configured[s.key] = true;
          } else {
            configured[s.key] = false;
          }
          mapped[s.key] = '';
          return;
        }
        mapped[s.key] = s.value;
      });
      setConfiguredSecrets(configured);
      setDirtySecrets({});
      setLoadedKeys(new Set(data.map((s) => s.key)));
      setSettings((prev) => {
        const next = { ...prev, ...mapped };
        setBaseline(next);
        return next;
      });
      setLoading(false);
    }).catch((e: unknown) => {
      setLoadError(e instanceof Error ? e.message : 'Unknown error');
      setLoading(false);
    });
  }, []);

  const changedKeys = useMemo(
    () =>
      Object.keys(settings).filter((key) => {
        if (isSecretSettingKey(key)) return Boolean(dirtySecrets[key]);
        return JSON.stringify((settings as Record<string, unknown>)[key]) !== JSON.stringify(baseline[key]);
      }),
    [settings, baseline, dirtySecrets],
  );
  const unsaved = changedKeys.length;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const discard = () => {
    setSettings((prev) => ({ ...prev, ...(baseline as typeof prev) }));
    setSettings((prev) => {
      const next = { ...prev };
      SECRET_SETTING_KEYS.forEach((k) => {
        if (k in next) (next as Record<string, unknown>)[k] = '';
      });
      return next;
    });
    setDirtySecrets({});
  };

  const handleSave = () => {
    // Never save defaults over real values when the current settings failed to load.
    if (loadError || saving) return;
    const updatedSecretKeys: string[] = [];
    const entries = Object.entries(settings)
      .filter(([key, value]) => {
        if (key.endsWith('_configured')) return false;
        if (isSecretSettingKey(key)) {
          const shouldSend =
            Boolean(dirtySecrets[key]) &&
            typeof value === 'string' &&
            value.trim().length > 0 &&
            !isMaskedSecretPlaceholder(value);
          if (shouldSend) updatedSecretKeys.push(key);
          return shouldSend;
        }
        // Changed values, plus defaults that were never stored.
        return changedKeys.includes(key) || !loadedKeys.has(key);
      })
      .map(([key, value]) => ({ key, value }));

    if (entries.length === 0) {
      toast.success('Nothing to save');
      return;
    }
    setSaving(true);
    api.put('/admin/settings', entries)
      .then(() => {
        setSaved(true);
        setSaveCount((n) => n + 1);
        setLoadedKeys((prev) => new Set([...prev, ...entries.map((e) => e.key)]));
        const nextBaseline: Record<string, unknown> = { ...settings };
        if (updatedSecretKeys.length > 0) {
          setConfiguredSecrets((prev) => {
            const next = { ...prev };
            updatedSecretKeys.forEach((k) => { next[k] = true; });
            return next;
          });
          updatedSecretKeys.forEach((k) => { nextBaseline[k] = ''; });
          setSettings((prev) => {
            const next = { ...prev };
            updatedSecretKeys.forEach((k) => {
              (next as Record<string, unknown>)[k] = '';
            });
            return next;
          });
        }
        setBaseline(nextBaseline);
        setDirtySecrets({});
        toast.success(`Saved ${entries.length} setting${entries.length === 1 ? '' : 's'}`);
        setTimeout(() => setSaved(false), 2000);
      })
      .catch((err: any) => {
        toast.error(err?.message || 'Failed to save settings');
      })
      .finally(() => setSaving(false));
  };

  const update = (key: string, value: any) => {
    setSettings({ ...settings, [key]: value });
    if (isSecretSettingKey(key)) {
      setDirtySecrets((prev) => ({
        ...prev,
        [key]: typeof value === 'string' && value.trim().length > 0 && !isMaskedSecretPlaceholder(value),
      }));
    }
  };

  if (loading) {
    return (
      <Page title="Global Settings" requiredPermission="settings.manage">
        <div className="p-8 text-center text-muted-foreground text-sm">Loading settings...</div>
      </Page>
    );
  }

  return (
    <Page title="Global Settings" requiredPermission="settings.manage">
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6 max-w-6xl">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-4 self-start">
          <ul className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 -mx-1 px-1">
            {SETTINGS_SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = s.id === section;
              return (
                <li key={s.id} className="shrink-0">
                  <Link
                    to={`/settings/${s.id}`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-start gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                      active ? 'bg-foreground/[0.07] text-foreground font-medium' : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
                    }`}
                  >
                    <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap">{s.label}</span>
                      <span className="hidden lg:block text-[11px] font-normal text-muted-foreground leading-snug">{s.description}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">
        {loadError && (
          <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
            <span>Could not load the current settings ({loadError}). Saving is disabled so defaults never overwrite real values.</span>
            <button type="button" className="text-xs underline cursor-pointer shrink-0" onClick={() => window.location.reload()}>Reload</button>
          </div>
        )}

        <div className="space-y-6">
          {section === 'company' && (
          <>
          {/* Company */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Company</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Display Name</label>
                  <input type="text" value={settings.companyName} onChange={e => update('companyName', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Legal Name</label>
                  <input type="text" value={settings.legalName} onChange={e => update('legalName', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Storefront URL</label>
                  <input type="url" value={settings.storefrontUrl} onChange={e => update('storefrontUrl', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Admin Panel URL</label>
                  <input type="url" value={settings.adminUrl} onChange={e => update('adminUrl', e.target.value)} className={monoInputCls} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Phone</label>
                <input type="tel" value={settings.phone} onChange={e => update('phone', e.target.value)} className={inputCls} />
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'company' && (
          <>
          {/* Address */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-2">Address</h3>
            <p className="text-xs text-muted-foreground mb-4">Used on invoices, legal correspondence, and imprint.</p>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Street</label>
                <input type="text" value={settings.addressStreet} onChange={e => update('addressStreet', e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Postal Code</label>
                  <input type="text" value={settings.addressPostal} onChange={e => update('addressPostal', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">City</label>
                  <input type="text" value={settings.addressCity} onChange={e => update('addressCity', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">State / Region</label>
                  <input type="text" value={settings.addressState} onChange={e => update('addressState', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Country (EU)</label>
                <select value={settings.addressCountry} onChange={e => update('addressCountry', e.target.value)} className={inputCls}>
                  <option value="AT">Austria</option>
                  <option value="BE">Belgium</option>
                  <option value="BG">Bulgaria</option>
                  <option value="HR">Croatia</option>
                  <option value="CY">Cyprus</option>
                  <option value="CZ">Czechia</option>
                  <option value="DK">Denmark</option>
                  <option value="EE">Estonia</option>
                  <option value="FI">Finland</option>
                  <option value="FR">France</option>
                  <option value="DE">Germany</option>
                  <option value="GR">Greece</option>
                  <option value="HU">Hungary</option>
                  <option value="IE">Ireland</option>
                  <option value="IT">Italy</option>
                  <option value="LV">Latvia</option>
                  <option value="LT">Lithuania</option>
                  <option value="LU">Luxembourg</option>
                  <option value="MT">Malta</option>
                  <option value="NL">Netherlands</option>
                  <option value="PL">Poland</option>
                  <option value="PT">Portugal</option>
                  <option value="RO">Romania</option>
                  <option value="SK">Slovakia</option>
                  <option value="SI">Slovenia</option>
                  <option value="ES">Spain</option>
                  <option value="SE">Sweden</option>
                </select>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'company' && (
          <>
          {/* Legal & Registration */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Legal & Registration</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">VAT ID</label>
                  <input type="text" value={settings.vatId} onChange={e => update('vatId', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Tax Number</label>
                  <input type="text" value={settings.taxNumber} onChange={e => update('taxNumber', e.target.value)} className={monoInputCls} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Registration Number</label>
                  <input type="text" value={settings.registrationNumber} onChange={e => update('registrationNumber', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Court of Registration</label>
                  <input type="text" value={settings.registrationCourt} onChange={e => update('registrationCourt', e.target.value)} className={inputCls} />
                </div>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'storefront' && (
          <>
          {/* Localization */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Localization</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Currency</label>
                <select value={settings.currency} onChange={e => update('currency', e.target.value)} className={inputCls}>
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Timezone</label>
                <select value={settings.timezone} onChange={e => update('timezone', e.target.value)} className={inputCls}>
                  <option value="Europe/Berlin">Europe/Berlin (CET)</option>
                  <option value="Europe/London">Europe/London (GMT)</option>
                  <option value="America/New_York">America/New_York (EST)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
                  <option value="UTC">UTC</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Locale</label>
                <select value={settings.locale} onChange={e => update('locale', e.target.value)} className={inputCls}>
                  <option value="de-DE">German (de-DE)</option>
                  <option value="en-US">English (en-US)</option>
                  <option value="en-GB">English (en-GB)</option>
                  <option value="fr-FR">French (fr-FR)</option>
                  <option value="nl-NL">Dutch (nl-NL)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Date Format</label>
                <select value={settings.dateFormat} onChange={e => update('dateFormat', e.target.value)} className={inputCls}>
                  <option value="DD.MM.YYYY">DD.MM.YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                </select>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'email' && (
          <>
          {/* Email */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4 flex items-center gap-2">
              Email & Transactional
              <HelpTooltip content="SMTP settings used for verification emails, password resets, invoice notifications, and ticket updates." />
            </h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">SMTP Host</label>
                  <input type="text" value={settings.smtpHost} onChange={e => update('smtpHost', e.target.value)} className={monoInputCls} placeholder="smtp.example.com" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">SMTP Port</label>
                  <input type="number" value={settings.smtpPort} onChange={e => update('smtpPort', Number(e.target.value))} className={monoInputCls} placeholder="587" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">SMTP User</label>
                  <input type="text" value={settings.smtpUser} onChange={e => update('smtpUser', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">SMTP Password</label>
                  <input
                    type="password"
                    value={settings.smtpPass}
                    onChange={e => update('smtpPass', e.target.value)}
                    placeholder={configuredSecrets.smtpPass ? 'Configured — enter new password to replace' : 'Enter SMTP password'}
                    autoComplete="new-password"
                    className={monoInputCls}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">From Name</label>
                  <input type="text" value={settings.smtpFromName} onChange={e => update('smtpFromName', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Sender Address</label>
                  <input type="email" value={settings.smtpSender} onChange={e => update('smtpSender', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Reply-To</label>
                  <input type="email" value={settings.smtpReplyTo} onChange={e => update('smtpReplyTo', e.target.value)} className={monoInputCls} />
                </div>
              </div>
              <button className="inline-flex items-center gap-2 text-xs rounded-xl border border-border px-3.5 py-2 hover:bg-foreground/5 transition-colors cursor-pointer">
                <Send className="w-3 h-3" /> Send Test Email
              </button>
            </div>
          </section>
          </>
          )}

          {section === 'billing' && (
          <>
          {/* Billing */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Billing & Tax</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Tax Mode</label>
                  <select value={settings.taxMode} onChange={e => update('taxMode', e.target.value)} className={inputCls}>
                    <option value="small_business">Kleinunternehmer (§ 19 UStG — 0% VAT)</option>
                    <option value="exclusive">Tax Exclusive (19% added on top)</option>
                    <option value="inclusive">Tax Inclusive (included in price)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Default Tax Rate</label>
                  <div className="relative">
                    <input type="number" value={settings.defaultTaxRate} onChange={e => update('defaultTaxRate', parseFloat(e.target.value) || 0)} className={`${inputCls} pr-8`} />
                    <span className="absolute right-3 top-2.5 text-muted-foreground text-sm">%</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 md:pt-5">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={settings.reverseChargeEnabled} onChange={e => update('reverseChargeEnabled', e.target.checked)} className="w-4 h-4 accent-foreground cursor-pointer rounded" />
                    Reverse Charge (B2B EU)
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div className="pb-2">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.reliablesite_auto_fx_enabled)}
                      onChange={e => update('reliablesite_auto_fx_enabled', e.target.checked)}
                      className="w-4 h-4 accent-foreground cursor-pointer rounded"
                    />
                    Live ECB USD → EUR Exchange Rate (auto-refresh)
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    {settings.reliablesite_auto_fx_enabled
                      ? 'Fallback USD → EUR Rate'
                      : 'Fixed USD → EUR Rate'}
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={settings.reliablesite_usd_to_eur_rate}
                    onChange={e => update('reliablesite_usd_to_eur_rate', parseFloat(e.target.value) || 0)}
                    className={monoInputCls}
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">Used when live ECB FX feed is disabled or unreachable.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">ReliableSite Retail Markup (%)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      value={settings.reliablesite_markup_percent}
                      onChange={e => update('reliablesite_markup_percent', parseFloat(e.target.value) || 0)}
                      className={`${monoInputCls} pr-8`}
                    />
                    <span className="absolute right-3 top-2.5 text-muted-foreground text-sm">%</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Applied on top of the current USD → EUR rate.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Invoice Prefix</label>
                  <div className="flex gap-2">
                    <input type="text" value={settings.invoicePrefix} onChange={e => update('invoicePrefix', e.target.value)} className="w-20 rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 font-mono" />
                    <input type="number" value={settings.invoiceNextNumber} onChange={e => update('invoiceNextNumber', parseInt(e.target.value) || 0)} className="flex-1 rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 font-mono" />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Next: {settings.invoicePrefix}-2026-0{settings.invoiceNextNumber}</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Payment Due (Days)</label>
                  <input type="number" value={settings.invoiceDueDays} onChange={e => update('invoiceDueDays', parseInt(e.target.value) || 0)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Payment Methods</label>
                  <input type="text" value={settings.paymentMethods} onChange={e => update('paymentMethods', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Invoice Footer Text</label>
                <textarea value={settings.invoiceFooter} onChange={e => update('invoiceFooter', e.target.value)} rows={2} className={`${inputCls} resize-none`} />
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'billing' && (
          <>
          {/* Bank Details */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-2">Bank Details</h3>
            <p className="text-xs text-muted-foreground mb-4">Displayed on invoices for wire transfer payments.</p>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Account Holder</label>
                  <input type="text" value={settings.bankAccountHolder} onChange={e => update('bankAccountHolder', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Bank Name</label>
                  <input type="text" value={settings.bankName} onChange={e => update('bankName', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">IBAN</label>
                  <input type="text" value={settings.bankIban} onChange={e => update('bankIban', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">BIC / SWIFT</label>
                  <input type="text" value={settings.bankBic} onChange={e => update('bankBic', e.target.value)} className={monoInputCls} />
                </div>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'storefront' && (
          <>
          {/* Branding */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Branding</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Logo URL</label>
                <input type="text" value={settings.logoUrl} onChange={e => update('logoUrl', e.target.value)} className={monoInputCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Favicon URL</label>
                <input type="text" value={settings.faviconUrl} onChange={e => update('faviconUrl', e.target.value)} className={monoInputCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Brand Color</label>
                <div className="flex gap-2">
                  <input type="color" value={settings.brandColor} onChange={e => update('brandColor', e.target.value)} className="w-10 h-10 rounded-xl border border-border bg-transparent cursor-pointer p-0.5 shrink-0" />
                  <input type="text" value={settings.brandColor} onChange={e => update('brandColor', e.target.value)} className={monoInputCls} />
                </div>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'storefront' && (
          <>
          {/* Support & Legal */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Support & Legal</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Support Email</label>
                  <input type="email" value={settings.supportEmail} onChange={e => update('supportEmail', e.target.value)} className={monoInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Support Phone</label>
                  <input type="tel" value={settings.supportPhone} onChange={e => update('supportPhone', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Support Hours</label>
                  <input type="text" value={settings.supportHours} onChange={e => update('supportHours', e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Terms of Service URL</label>
                  <input type="url" value={settings.tosUrl} onChange={e => update('tosUrl', e.target.value)} className={monoInputCls} placeholder="https://example.com/tos" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Privacy Policy URL</label>
                  <input type="url" value={settings.privacyUrl} onChange={e => update('privacyUrl', e.target.value)} className={monoInputCls} placeholder="https://example.com/privacy" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Refund Policy URL</label>
                  <input type="url" value={settings.refundUrl} onChange={e => update('refundUrl', e.target.value)} className={monoInputCls} placeholder="https://example.com/refund" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Imprint URL</label>
                  <input type="url" value={settings.imprintUrl} onChange={e => update('imprintUrl', e.target.value)} className={monoInputCls} placeholder="https://example.com/imprint" />
                </div>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'security' && (
          <>
          {/* Automation */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Automation & Thresholds</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-3 text-xs text-muted-foreground">
                Grace period and auto-suspend for unpaid invoices live in{' '}
                <Link to="/billing/automations" className="text-foreground underline underline-offset-2">Billing → Automations</Link>.
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Low Stock Alert Threshold</label>
                <input type="number" value={settings.lowStockThreshold} onChange={e => update('lowStockThreshold', parseInt(e.target.value) || 0)} className={inputCls} />
                <p className="text-[10px] text-muted-foreground mt-1">Notify when product stock falls below</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Session Timeout (min)</label>
                <input type="number" value={settings.sessionTimeout} onChange={e => update('sessionTimeout', parseInt(e.target.value) || 0)} className={inputCls} />
                <p className="text-[10px] text-muted-foreground mt-1">Admin session inactivity timeout</p>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'security' && (
          <>
          {/* Security */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Security</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Max Login Attempts</label>
                <input type="number" value={settings.maxLoginAttempts} onChange={e => update('maxLoginAttempts', parseInt(e.target.value) || 0)} className={inputCls} />
                <p className="text-[10px] text-muted-foreground mt-1">Before account lockout</p>
              </div>
              <div className="flex items-center gap-3 sm:pt-5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={settings.requireMfaStaff} onChange={e => update('requireMfaStaff', e.target.checked)} className="w-4 h-4 accent-foreground cursor-pointer rounded" />
                  Require MFA for all staff accounts
                </label>
              </div>
            </div>
          </section>
          </>
          )}

          {section === 'ocd' && (
          <>
          {/* Pelican Panel (OCD Container Engine) */}
          <section className={sectionCls}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-2.5 mb-3">
              <div>
                <h3 className="text-sm font-semibold">Pelican Panel</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Application API &amp; Client API credentials for automated container provisioning, database creation, and lifecycle control on <code>https://ocd.vaultscope.de</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={testPelicanConnection}
                disabled={testingPelican}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-border bg-background hover:bg-muted transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {testingPelican ? 'Testing API...' : 'Test Pelican API'}
              </button>
            </div>

            {pelicanStatus && (
              <div className={`mb-4 p-3 rounded-xl border text-xs font-mono ${pelicanStatus.connected ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/30 bg-amber-500/10 text-amber-400'}`}>
                {pelicanStatus.connected ? (
                  <div>
                    Connected to <strong>{pelicanStatus.pelican_url}</strong> · Nodes: {pelicanStatus.nodes_count} · Eggs: {pelicanStatus.eggs_count} · DB Hosts: {pelicanStatus.database_hosts_count} · Active Servers: {pelicanStatus.servers_count}
                  </div>
                ) : (
                  <div>
                    {pelicanStatus.error || pelicanStatus.message || 'Not connected'} (Save your Bearer token first, then click Test Pelican API)
                  </div>
                )}
              </div>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    Pelican Panel Base URL
                  </label>
                  <input
                    type="url"
                    value={settings.pelican_url}
                    onChange={(e) => update('pelican_url', e.target.value)}
                    placeholder="https://ocd.vaultscope.de"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    Default Egg ID
                  </label>
                  <input
                    type="number"
                    value={settings.pelican_default_egg_id}
                    onChange={(e) => update('pelican_default_egg_id', parseInt(e.target.value) || 1)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    Default Node ID
                  </label>
                  <input
                    type="number"
                    value={settings.pelican_default_node_id}
                    onChange={(e) => update('pelican_default_node_id', parseInt(e.target.value) || 1)}
                    className={monoInputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-muted-foreground uppercase">
                      Application API Bearer Token (<code>/api/application</code>)
                    </label>
                    {configuredSecrets.pelican_app_api_key && (
                      <span className="text-[10px] font-mono text-emerald-500">Configured</span>
                    )}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={settings.pelican_app_api_key}
                    onChange={(e) => update('pelican_app_api_key', e.target.value)}
                    placeholder={
                      configuredSecrets.pelican_app_api_key
                        ? '•••••••••••••••••••••••• (leave blank to keep)'
                        : 'peli_... or Bearer token'
                    }
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-muted-foreground uppercase">
                      Client API Bearer Token (<code>/api/client</code>, Optional)
                    </label>
                    {configuredSecrets.pelican_client_api_key && (
                      <span className="text-[10px] font-mono text-emerald-500">Configured</span>
                    )}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={settings.pelican_client_api_key}
                    onChange={(e) => update('pelican_client_api_key', e.target.value)}
                    placeholder={
                      configuredSecrets.pelican_client_api_key
                        ? '•••••••••••••••••••••••• (leave blank to keep)'
                        : 'pelc_... (for container power signals)'
                    }
                    className={monoInputCls}
                  />
                </div>
              </div>
              {/* Cloudflare Auto-DNS for OCD Subdomains (*.vaultscope.dev) */}
              <div className="pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-muted-foreground uppercase">
                      Cloudflare API Token (Zone DNS Edit)
                    </label>
                    {configuredSecrets.cloudflare_api_token && (
                      <span className="text-[10px] font-mono text-emerald-500">Configured</span>
                    )}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={settings.cloudflare_api_token}
                    onChange={(e) => update('cloudflare_api_token', e.target.value)}
                    placeholder={
                      configuredSecrets.cloudflare_api_token
                        ? '•••••••••••••••••••••••• (leave blank to keep)'
                        : 'Cloudflare API Bearer Token'
                    }
                    className={monoInputCls}
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Auto-creates &amp; deletes <code>*.vaultscope.dev</code> records in Cloudflare DNS.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    Cloudflare Zone ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={settings.cloudflare_zone_id}
                    onChange={(e) => update('cloudflare_zone_id', e.target.value)}
                    placeholder="Auto-detected for vaultscope.dev"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    OCD Target IP (Cloudflare A Record)
                  </label>
                  <input
                    type="text"
                    value={settings.cloudflare_target_ip}
                    onChange={(e) => update('cloudflare_target_ip', e.target.value)}
                    placeholder="176.9.0.167"
                    className={monoInputCls}
                  />
                </div>
              </div>
            </div>
          </section>
          </>
          )}
          {section === 'discord' && (
          <>
          {/* Discord */}
          <DiscordRolesSettings
            values={settings as unknown as DiscordSettingsValues}
            configuredSecrets={configuredSecrets}
            onChange={(key, value) => update(key, value)}
            refreshKey={saveCount}
          />
          </>
          )}
          {section === 'storefront' && (
          <>
          {/* Domain */}
          <section className={sectionCls}>
            <h3 className="text-sm font-semibold border-b border-border pb-2.5 mb-4">Storefront Domain</h3>
            <div>
              <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Custom Storefront Domain</label>
              <input type="text" value={settings.custom_domain} onChange={e => update('custom_domain', e.target.value)} className={monoInputCls} placeholder="vaultscope.de" />
            </div>
          </section>
          </>
          )}
        </div>

        <div className="sticky bottom-4 z-10 mt-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 backdrop-blur px-4 py-3 shadow-lg">
            <span className={`text-sm ${unsaved ? 'text-foreground' : 'text-muted-foreground'}`} aria-live="polite">
              {unsaved ? `${unsaved} unsaved change${unsaved === 1 ? '' : 's'}` : saved ? 'All changes saved' : 'No unsaved changes'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={discard}
                disabled={!unsaved || saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm border border-border hover:bg-muted transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Undo2 className="w-4 h-4" /> Discard
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={Boolean(loadError) || saving}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
        </div>
      </div>
    </Page>
  );
}
