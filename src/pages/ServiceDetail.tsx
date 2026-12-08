import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Page } from '../components/Layout';
import { ArrowLeft, Terminal, ShieldAlert, Power, RefreshCw, HardDrive, Wifi, X, ExternalLink, Copy, Check, Eye, EyeOff } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { hasPermission } from '../lib/auth';
import { isSafeHttpUrl } from '../lib/url';
import type { Service } from '../lib/types';

const ORDER_STATE_OPTIONS = [
  { value: 'payment_received', label: 'Payment Received / Order Queued' },
  { value: 'provisioning', label: 'Hardware Provisioning (up to 7 business days)' },
  { value: 'hardware_setup', label: 'Hardware Setup & OS Installation' },
  { value: 'active', label: 'Active / Ready' },
  { value: 'action_required', label: 'Action Required / Customer Info Needed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const osImages = [
  { id: 'ubuntu-24.04', name: 'Ubuntu 24.04 LTS', icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/ubuntu/ubuntu-original.svg' },
  { id: 'debian-12', name: 'Debian 12', icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/debian/debian-original.svg' },
  { id: 'almalinux-9', name: 'AlmaLinux 9', icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/almalinux/almalinux-original.svg' },
  { id: 'rocky-9', name: 'Rocky Linux 9', icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/rockylinux/rockylinux-original.svg' },
];

export default function ServiceDetail() {
  const { id } = useParams<{ id: string }>();
  const encodedId = id ? encodeURIComponent(id) : '';
  const { data: service, loading, error, refetch } = useApi<Service>(encodedId ? `/admin/services/${encodedId}` : '');
  const [showReinstall, setShowReinstall] = useState(false);
  const [selectedOs, setSelectedOs] = useState('ubuntu-24.04');
  const [authMethod, setAuthMethod] = useState<'password' | 'ssh'>('password');
  const [actionLoading, setActionLoading] = useState(false);

  // IPMI Modal State
  const [showIpmiModal, setShowIpmiModal] = useState(false);
  const [ipmiData, setIpmiData] = useState<any | null>(null);
  const [ipmiLoading, setIpmiLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [orderStateInput, setOrderStateInput] = useState('active');
  const [orderNoteInput, setOrderNoteInput] = useState('');
  const [orderIpInput, setOrderIpInput] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [savingOrderState, setSavingOrderState] = useState(false);
  const [orderStateMsg, setOrderStateMsg] = useState('');
  const canManageServices = hasPermission('services.manage');
  const canSuspendServices = hasPermission('services.suspend');
  const canTerminateServices = hasPermission('services.terminate');
  const canPowerServices = hasPermission('services.power');

  useEffect(() => {
    if (service) {
      setOrderStateInput(service.order_state || 'active');
      setOrderNoteInput(service.order_state_note || '');
      setOrderIpInput(service.ip || '');
    }
  }, [service?.id, service?.order_state, service?.order_state_note, service?.ip]);

  const handleSaveOrderState = async () => {
    if (!id || !canManageServices) return;
    setSavingOrderState(true);
    setOrderStateMsg('');
    try {
      await api.patch(`/admin/services/${encodedId}/order-state`, {
        order_state: orderStateInput,
        order_state_note: orderNoteInput,
        ip: orderIpInput.trim() || undefined,
        notify_customer: notifyCustomer,
      });
      setOrderStateMsg('Order state updated');
      refetch();
    } catch (e: any) {
      setOrderStateMsg(e.message || 'Failed to update order state');
    } finally {
      setSavingOrderState(false);
    }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const closeIpmiModal = () => {
    setShowIpmiModal(false);
    setIpmiData(null);
    setShowPassword(false);
  };

  const handleOpenIpmi = async () => {
    if (!id) return;
    setIpmiData(null);
    setShowPassword(false);
    setShowIpmiModal(true);
    setIpmiLoading(true);
    try {
      const data = await api.post<any>(`/admin/services/${encodedId}/ipmi`, {});
      setIpmiData(data);
    } catch (e: any) {
      alert(e.message || 'Failed to request IPMI session');
    } finally {
      setIpmiLoading(false);
    }
  };

  const handleAction = async (action: 'suspend' | 'reactivate' | 'terminate') => {
    if (!id) return;
    if (action === 'terminate' && !window.confirm('Are you sure you want to permanently terminate this service?')) {
      return;
    }
    if (action === 'suspend' && !window.confirm('Are you sure you want to suspend this service?')) {
      return;
    }
    setActionLoading(true);
    try {
      await api.post(`/admin/services/${encodedId}/${action}`, {});
      refetch();
    } catch (e: any) {
      alert(e.message || `Failed to ${action}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <Page title="Instance Management" requiredPermission="services.view"><div className="p-8 text-center text-muted-foreground text-sm">Loading service...</div></Page>;
  if (error || !service) return <Page title="Instance Management" requiredPermission="services.view"><div className="p-8 text-center text-red-500 text-sm">Failed to load service: {error}</div></Page>;

  const statusColor = service.status === 'running' ? 'text-green-500' :
    service.status === 'suspended' ? 'text-yellow-500' :
    service.status === 'pending' ? 'text-blue-500' : 'text-red-500';

  return (
    <Page title="Instance Management" requiredPermission="services.view">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link to="/services" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Services
        </Link>
        <div className="flex flex-wrap gap-2">
          {canSuspendServices && service.status === 'running' && (
            <button
              onClick={() => handleAction('suspend')}
              disabled={actionLoading}
              className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-yellow-500/10 transition-colors text-yellow-500 font-medium disabled:opacity-50 cursor-pointer"
            >
              <Power className="w-4 h-4" /> Suspend
            </button>
          )}
          {canSuspendServices && service.status === 'suspended' && (
            <button
              onClick={() => handleAction('reactivate')}
              disabled={actionLoading}
              className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-green-500/10 transition-colors text-green-500 font-medium disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Reactivate
            </button>
          )}
          {canTerminateServices && service.status !== 'terminated' && (
            <button
              onClick={() => handleAction('terminate')}
              disabled={actionLoading}
              className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-red-500/10 transition-colors text-red-500 font-medium disabled:opacity-50 cursor-pointer"
            >
              <Power className="w-4 h-4" /> Terminate
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 rounded-2xl border border-border divide-y divide-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 sm:px-5 bg-foreground/[0.03] font-medium flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <span>{service.name}</span>
              {service.is_trial && (
                <span className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/30 px-2.5 py-0.5 rounded-full font-mono">
                  Active Trial
                </span>
              )}
            </div>
            <span className={`flex items-center gap-2 text-xs px-2.5 py-0.5 rounded-full border border-border bg-background ${statusColor}`}>
              <div className={`w-2 h-2 rounded-full ${statusColor.replace('text-', 'bg-')}`} />
              {service.status}
            </span>
          </div>
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Service ID</div>
              <div className="font-mono text-sm">{service.id.slice(0, 8)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Hostname</div>
              <div className="font-medium break-all">{service.hostname || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Price</div>
              <div className="font-medium tabular-nums">€{parseFloat(service.price || '0').toFixed(2)} / mo</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Created</div>
              <div className="text-sm">{new Date(service.created_at).toLocaleDateString()}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                {service.is_trial ? 'Trial Ends / First Due' : 'Next Due'}
              </div>
              <div className="text-sm font-medium">
                {service.next_due?.split('T')[0] || '—'}
                {service.is_trial && (
                  <span className="text-xs text-blue-400 ml-2">(Trial Period)</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Provider Resource</div>
              <div className="font-mono text-sm break-all">{service.provider_resource_id || '—'}</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border divide-y divide-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 sm:px-5 bg-foreground/[0.03] font-medium flex items-center gap-2">
            <Wifi className="w-4 h-4" /> Network
          </div>
          <div className="p-5 space-y-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Primary IP</div>
              <div className="font-mono text-sm">{service.ip || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Customer ID</div>
              <div className="font-mono text-sm">{service.customer_id.slice(0, 8)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Product ID</div>
              <div className="font-mono text-sm">{service.product_id.slice(0, 8)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border p-5 sm:p-6 bg-card shadow-xs mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-medium">Order &amp; Provisioning State</h3>
            <p className="text-xs text-muted-foreground">
              Visible to the client in their dashboard Orders tracker (requires <code className="font-mono">services.manage</code>).
            </p>
          </div>
          <span className="text-xs font-mono uppercase px-2.5 py-0.5 rounded-full border border-border bg-foreground/5">
            {(service.order_state || 'active').replace(/_/g, ' ')}
          </span>
        </div>

        {canManageServices ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                  Order State
                </label>
                <select
                  aria-label="Order State"
                  value={orderStateInput}
                  onChange={e => setOrderStateInput(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                >
                  {ORDER_STATE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                  Assigned IP (optional)
                </label>
                <input
                  type="text"
                  value={orderIpInput}
                  onChange={e => setOrderIpInput(e.target.value)}
                  placeholder="e.g. 185.x.x.x"
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                Customer-Visible Note
              </label>
              <input
                type="text"
                value={orderNoteInput}
                onChange={e => setOrderNoteInput(e.target.value)}
                placeholder="e.g. Hardware allocation queued (up to 7 business days after payment)"
                className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyCustomer}
                  onChange={e => setNotifyCustomer(e.target.checked)}
                  className="w-4 h-4 accent-foreground cursor-pointer rounded"
                />
                Notify customer via email about this order update
              </label>
              <div className="flex items-center gap-3">
                {orderStateMsg && (
                  <span className="text-xs font-mono text-muted-foreground">{orderStateMsg}</span>
                )}
                <button
                  type="button"
                  onClick={handleSaveOrderState}
                  disabled={savingOrderState}
                  className="px-4 py-2 rounded-xl bg-foreground text-background text-xs font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {savingOrderState ? 'Saving...' : 'Update Order State'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-muted-foreground space-y-1">
            <div>
              Current State: <strong className="font-mono text-foreground">{service.order_state || 'active'}</strong>
            </div>
            {service.order_state_note && <div>Note: {service.order_state_note}</div>}
            <div className="text-[11px] italic">Read-only (requires services.manage permission to modify).</div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2 rounded-2xl border border-border p-5 sm:p-6 bg-card shadow-xs">
          <h3 className="text-sm font-medium mb-4">Configuration</h3>
          <pre className="text-xs font-mono bg-foreground/5 p-4 rounded-xl border border-border overflow-auto max-h-56">
            {JSON.stringify(service.config, null, 2)}
          </pre>
        </div>

        <div className="rounded-2xl border border-border p-5 sm:p-6 bg-card shadow-xs flex flex-col gap-3">
          <h3 className="text-sm font-medium">Destructive Actions</h3>
          <p className="text-xs text-muted-foreground mb-1">These actions interface directly with the upstream provider and will cause downtime or data loss.</p>

          <button className="flex items-center justify-between rounded-xl border border-border p-3.5 hover:bg-foreground/5 transition-colors group cursor-pointer">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-yellow-500 shrink-0" />
              <div className="text-left">
                <div className="text-sm font-medium group-hover:text-yellow-500 transition-colors">Boot Rescue System</div>
                <div className="text-xs text-muted-foreground">Reboots into Linux Live ISO</div>
              </div>
            </div>
          </button>

          {canPowerServices && (
            <button onClick={handleOpenIpmi} className="flex items-center justify-between rounded-xl border border-border p-3.5 hover:bg-blue-500/10 transition-colors group cursor-pointer">
              <div className="flex items-center gap-3">
                <Terminal className="w-5 h-5 text-blue-500 shrink-0" />
                <div className="text-left">
                  <div className="text-sm font-medium group-hover:text-blue-500 transition-colors">Out-of-Band IPMI / KVM</div>
                  <div className="text-xs text-muted-foreground">Supermicro / ReliableSite BMC Console</div>
                </div>
              </div>
            </button>
          )}

          <button onClick={() => setShowReinstall(true)} className="flex items-center justify-between rounded-xl border border-border p-3.5 hover:bg-red-500/10 transition-colors group cursor-pointer">
            <div className="flex items-center gap-3">
              <HardDrive className="w-5 h-5 text-red-500 shrink-0" />
              <div className="text-left">
                <div className="text-sm font-medium group-hover:text-red-500 transition-colors">Reinstall OS</div>
                <div className="text-xs text-muted-foreground">Wipes all customer data</div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {showReinstall && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-light text-red-500 flex items-center gap-2"><HardDrive className="w-5 h-5" /> OS Reinstallation</h2>
              <button onClick={() => setShowReinstall(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <p className="text-sm text-muted-foreground mb-5">Select a clean image to deploy. All existing data on the disk will be permanently erased.</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
              {osImages.map(os => (
                <button
                  key={os.id}
                  onClick={() => setSelectedOs(os.id)}
                  className={`rounded-xl border p-4 flex flex-col items-center gap-3 transition-colors cursor-pointer ${selectedOs === os.id ? 'border-foreground bg-foreground/5' : 'border-border hover:border-muted-foreground'}`}
                >
                  <img src={os.icon} alt={os.name} className="w-10 h-10" loading="lazy" />
                  <span className="text-xs font-medium text-center">{os.name}</span>
                </button>
              ))}
            </div>

            <div className="mb-6 space-y-4 rounded-xl border border-border p-4">
              <h3 className="text-sm font-medium">Authentication Method</h3>
              <div className="flex flex-wrap gap-4 sm:gap-6">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" checked={authMethod === 'password'} onChange={() => setAuthMethod('password')} className="accent-foreground" />
                  Generate Root Password
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" checked={authMethod === 'ssh'} onChange={() => setAuthMethod('ssh')} className="accent-foreground" />
                  Inject SSH Key
                </label>
              </div>
              {authMethod === 'ssh' && (
                <select className="w-full rounded-xl bg-background border border-border p-2.5 text-sm outline-none">
                  <option>Customer Key: vaultscope-admin-key</option>
                  <option>Staff Key: admin-override-key</option>
                </select>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowReinstall(false)} className="px-4 py-2 rounded-xl text-sm border border-border hover:bg-foreground/5 cursor-pointer">Cancel</button>
              <button className="px-4 py-2 rounded-xl text-sm bg-red-500 text-white font-medium hover:bg-red-600 transition-colors cursor-pointer">Confirm Reinstall</button>
            </div>
          </div>
        </div>
      )}

      {showIpmiModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 max-w-xl w-full max-h-[90dvh] overflow-y-auto relative animate-ui-scale">
            <button
              onClick={closeIpmiModal}
              aria-label="Close IPMI modal"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-6 pr-8">
              <div className="p-2.5 bg-blue-500/10 border border-blue-500/30 text-blue-500 rounded-xl shrink-0">
                <Terminal className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-light">Out-of-Band IPMI / KVM Session</h2>
                <p className="text-xs text-muted-foreground">Supermicro BMC Hardware Console</p>
              </div>
            </div>

            {ipmiLoading ? (
              <div className="py-12 text-center text-muted-foreground space-y-3">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-blue-500" />
                <p className="text-sm">Requesting IPMI session & credentials...</p>
              </div>
            ) : ipmiData ? (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-foreground/5 border border-border text-xs flex items-center justify-between">
                  <span className="text-muted-foreground">Session Status</span>
                  <span className="text-green-500 font-medium flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-green-500 rounded-full" /> Staff Session Active
                  </span>
                </div>

                <div className="rounded-xl border border-border divide-y divide-border text-sm overflow-hidden">
                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">IPMI Host</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs truncate">{ipmiData.ipmi_host}</span>
                      <button onClick={() => copyToClipboard(ipmiData.ipmi_host, 'ipmi_host')} className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer">
                        {copiedField === 'ipmi_host' ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Port</span>
                    <span className="font-mono text-xs">{ipmiData.ipmi_port} (HTTPS)</span>
                  </div>

                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Username</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">{ipmiData.ipmi_username}</span>
                      <button onClick={() => copyToClipboard(ipmiData.ipmi_username, 'ipmi_username')} className="text-muted-foreground hover:text-foreground cursor-pointer">
                        {copiedField === 'ipmi_username' ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">Session Password</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs">
                        {showPassword ? ipmiData.ipmi_password : '••••••••••••••••'}
                      </span>
                      <button onClick={() => setShowPassword(!showPassword)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => copyToClipboard(ipmiData.ipmi_password, 'ipmi_password')} className="text-muted-foreground hover:text-foreground cursor-pointer">
                        {copiedField === 'ipmi_password' ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3 mt-6">
                  <button onClick={closeIpmiModal} className="px-4 py-2 rounded-xl text-sm border border-border hover:bg-foreground/5 cursor-pointer">Close</button>
                  <button
                    disabled={!isSafeHttpUrl(ipmiData.web_url)}
                    onClick={() => {
                      if (isSafeHttpUrl(ipmiData.web_url)) {
                        window.open(ipmiData.web_url, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" /> Open Web IPMI
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-red-500 text-sm">Failed to generate IPMI session.</div>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}
