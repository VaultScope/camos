import { useState, useEffect, useRef } from 'react';
import { Routes, Route, Link, useParams, useNavigate } from 'react-router-dom';
import { Page } from '../components/Layout';
import { ArrowLeft, Send, Plus, Server, ExternalLink, Paperclip, X, Image as ImageIcon } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { api, API_BASE } from '../lib/api';
import { sanitizeTicketAttachmentUrl } from '../lib/url';
import { useToast } from '../components/Toast';
import type { Ticket, TicketMessage, Department, Customer, Staff, Service, TicketAttachment } from '../lib/types';
import { useDialog } from '../components/dialogContext';

const getStaffDisplayName = (staff: Staff) => {
  if (staff.first_name || staff.last_name) {
    return `${staff.first_name} ${staff.last_name}`.trim();
  }
  return staff.username;
};

function TicketsDepartments() {
  const { data: departments, loading, error, refetch } = useApi<Department[]>('/admin/departments');
  const { data: staff } = useApi<Staff[]>('/admin/staff');
  const toast = useToast();
  const dialog = useDialog();
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    mailbox: '',
    default_assignee_id: '',
  });

  const handleOpenModal = (dept?: Department) => {
    if (dept) {
      setEditingId(dept.id);
      setForm({
        name: dept.name,
        mailbox: dept.mailbox,
        default_assignee_id: dept.default_assignee_id || '',
      });
    } else {
      setEditingId(null);
      setForm({ name: '', mailbox: '', default_assignee_id: '' });
    }
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.mailbox.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        mailbox: form.mailbox.trim(),
        default_assignee_id: form.default_assignee_id || null,
      };

      if (editingId) {
        await api.put(`/admin/departments/${editingId}`, payload);
      } else {
        await api.post('/admin/departments', payload);
      }

      setShowModal(false);
      refetch();
    } catch (err) {
      toast.error(`Failed to save department: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await dialog.confirm({ title: `Delete department "${name}"?`, message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/departments/${id}`);
      refetch();
    } catch (err) {
      toast.error(`Failed to delete department: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const getStaffName = (id: string | null) => {
    if (!id) return 'Unassigned';
    const member = (staff || []).find(s => s.id === id);
    return member ? getStaffDisplayName(member) : 'Unknown';
  };

  return (
    <Page title="Support Departments" requiredPermission="tickets.manage">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <p className="text-sm text-muted-foreground">Manage ticket departments and their associated email pipelines.</p>
        <button onClick={() => handleOpenModal()} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background px-4 py-2 text-sm font-medium hover:bg-foreground/90 transition-colors cursor-pointer shrink-0">
          <Plus className="w-4 h-4" /> Add Department
        </button>
      </div>

      {loading && <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Failed to load departments: {error}</div>}

      {!loading && !error && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[640px] divide-y divide-border">
              <div className="p-4 bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider grid grid-cols-5 text-muted-foreground">
                <div className="col-span-2">Department Name</div>
                <div>Mailbox</div>
                <div>Default Assignee</div>
                <div className="text-right">Actions</div>
              </div>
              {(departments || []).map(d => (
                <div key={d.id} className="p-4 text-sm grid grid-cols-5 items-center hover:bg-foreground/[0.025] transition-colors">
                  <div className="col-span-2 font-medium">{d.name}</div>
                  <div className="text-muted-foreground font-mono text-xs truncate pr-2">{d.mailbox}</div>
                  <div className="text-muted-foreground truncate pr-2">{getStaffName(d.default_assignee_id)}</div>
                  <div className="text-right space-x-1.5">
                    <button onClick={() => handleOpenModal(d)} className="text-xs px-2.5 py-1 rounded-lg border border-border hover:bg-foreground/5 cursor-pointer">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(d.id, d.name)} className="text-xs px-2.5 py-1 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10 cursor-pointer">
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {(departments || []).length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">No departments yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <h3 className="text-lg font-medium mb-4">{editingId ? 'Edit Department' : 'New Department'}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm({...form, name: e.target.value})}
                  className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                  placeholder="e.g. General Support"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Mailbox *</label>
                <input
                  type="email"
                  value={form.mailbox}
                  onChange={e => setForm({...form, mailbox: e.target.value})}
                  className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                  placeholder="e.g. support@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Default Assignee</label>
                <select
                  value={form.default_assignee_id}
                  onChange={e => setForm({...form, default_assignee_id: e.target.value})}
                  className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                >
                  <option value="">Unassigned</option>
                  {(staff || []).map(s => (
                    <option key={s.id} value={s.id}>{getStaffDisplayName(s)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-foreground/5 cursor-pointer">
                Cancel
              </button>
              <button onClick={handleSave} disabled={!form.name.trim() || !form.mailbox.trim() || saving} className="px-4 py-2 rounded-xl bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

function TicketsList() {
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const { data: tickets, loading, error } = useApi<Ticket[]>('/admin/tickets');
  const { data: departments } = useApi<Department[]>('/admin/departments');
  const { data: services } = useApi<Service[]>('/admin/services');

  const items = tickets || [];
  const filtered = items.filter(t => {
    const matchesTab = activeTab === 'all' || t.mailbox === activeTab;
    const matchesSearch =
      t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.ticket_number.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || t.status === filterStatus;
    return matchesTab && matchesSearch && matchesStatus;
  });

  const departmentTabs = (departments || []).map(d => ({
    key: d.mailbox,
    label: d.name,
    count: items.filter(t => t.mailbox === d.mailbox).length
  }));

  const tabs = [
    { key: 'all', label: 'All', count: items.length },
    ...departmentTabs
  ];

  return (
    <Page title="Support Tickets" requiredPermission="tickets.view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 bg-card border border-border rounded-2xl p-3 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <input
            type="text"
            placeholder="Search by subject or ticket number..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full sm:flex-1 rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          />
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 sm:w-44 shrink-0 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_customer">Waiting</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <Link to="/tickets/new" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background px-4 py-2 text-sm font-medium hover:bg-foreground/90 transition-colors shrink-0">
          <Plus className="w-4 h-4" /> New Ticket
        </Link>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium uppercase tracking-wider border transition-colors cursor-pointer shrink-0 ${
              activeTab === tab.key ? 'bg-foreground text-background border-foreground' : 'bg-card border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label} <span className="ml-1 opacity-60">{tab.count}</span>
          </button>
        ))}
      </div>

      {loading && <div className="p-8 text-center text-muted-foreground text-sm">Loading tickets...</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Failed to load tickets: {error}</div>}

      {!loading && !error && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[760px] divide-y divide-border">
              <div className="p-4 bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider grid grid-cols-7 text-muted-foreground">
                <div>Number</div>
                <div className="col-span-2">Subject & Service</div>
                <div>Category</div>
                <div>Priority</div>
                <div>Status</div>
                <div className="text-right">Created</div>
              </div>
              {filtered.map(t => (
                <Link key={t.id} to={`/tickets/${t.id}`} className="p-4 text-sm grid grid-cols-7 items-center hover:bg-foreground/[0.025] transition-colors">
                  <div className="font-mono text-xs">{t.ticket_number}</div>
                  <div className="col-span-2 flex flex-col pr-2 min-w-0">
                    <span className="font-medium truncate">{t.subject}</span>
                    {t.related_service_id && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-400 mt-0.5 truncate">
                        <Server className="w-3 h-3 shrink-0" />
                        {services?.find(s => s.id === t.related_service_id)?.name || 'Linked Service'}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full border uppercase ${
                      t.category === 'abuse' ? 'border-red-500/30 bg-red-500/10 text-red-500' :
                      t.category === 'dmca' ? 'border-purple-500/30 bg-purple-500/10 text-purple-500' :
                      'border-border bg-foreground/5 text-muted-foreground'
                    }`}>
                      {t.category}
                    </span>
                  </div>
                  <div>
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full border uppercase ${
                      t.priority === 'critical' ? 'border-red-500/30 bg-red-500/10 text-red-500' :
                      t.priority === 'high' ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-500' :
                      'border-border bg-foreground/5 text-muted-foreground'
                    }`}>
                      {t.priority}
                    </span>
                  </div>
                  <div>
                    <span className={`text-[10px] px-2.5 py-0.5 rounded-full border uppercase ${
                      t.status === 'open' ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-500' :
                      t.status === 'in_progress' ? 'border-blue-500/30 bg-blue-500/10 text-blue-500' :
                      t.status === 'closed' ? 'border-border bg-foreground/5 text-muted-foreground' :
                      'border-orange-500/30 bg-orange-500/10 text-orange-500'
                    }`}>
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-right text-xs font-mono text-muted-foreground">{t.created_at?.split('T')[0]}</div>
                </Link>
              ))}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  {items.length === 0 ? 'No tickets yet.' : 'No tickets match your filters.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

const ALLOWED_ATTACHMENT_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

function TicketDetail() {
  const { id } = useParams();
  const encodedId = id ? encodeURIComponent(id) : '';
  const { data: ticket, loading, error, refetch } = useApi<Ticket>(encodedId ? `/admin/tickets/${encodedId}` : '');
  const { data: messages, refetch: refetchMessages } = useApi<TicketMessage[]>(encodedId ? `/admin/tickets/${encodedId}/messages` : '');
  const { data: customerServices } = useApi<Service[]>(ticket?.customer_id ? `/admin/services?customer_id=${encodeURIComponent(ticket.customer_id)}` : null);
  const toast = useToast();
  const [replyText, setReplyText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [liveMessages, setLiveMessages] = useState<TicketMessage[]>([]);
  const [isLive, setIsLive] = useState(false);
  const [attachments, setAttachments] = useState<TicketAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refetchRef = useRef(refetch);
  const refetchMessagesRef = useRef(refetchMessages);

  useEffect(() => {
    refetchRef.current = refetch;
    refetchMessagesRef.current = refetchMessages;
  }, [refetch, refetchMessages]);

  // Synchronize initial messages from API
  useEffect(() => {
    if (messages) {
      setLiveMessages(prev => {
        if (prev.length === messages.length && prev.every((m, idx) => m.id === messages[idx]?.id)) {
          return prev;
        }
        return messages;
      });
    }
  }, [messages]);

  // Connect to SSE using short-lived single-use ticket (never pass Bearer JWT in query string)
  useEffect(() => {
    if (!id || typeof window === 'undefined' || typeof window.EventSource === 'undefined') return;

    let cancelled = false;
    let es: EventSource | null = null;

    const connectSse = async () => {
      try {
        const res = await api.post<{ ticket: string }>('/auth/sse-ticket', {});
        const ticket = res?.ticket;
        if (cancelled || !ticket) return;

        const eventSourceUrl = `${API_BASE}/admin/tickets/${encodeURIComponent(id)}/events?ticket=${encodeURIComponent(ticket)}`;
        es = new window.EventSource(eventSourceUrl, { withCredentials: true });

        es.onopen = () => {
          if (!cancelled) setIsLive(true);
        };

        es.addEventListener('message', (event) => {
          try {
            const newMsg: TicketMessage = JSON.parse(event.data);
            setLiveMessages(prev => {
              if (prev.some(m => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });
            refetchRef.current();
          } catch (err) {
            console.error('Failed to parse admin SSE message:', err);
            refetchMessagesRef.current();
          }
        });

        es.onerror = () => {
          if (!cancelled) setIsLive(false);
        };
      } catch (e) {
        console.warn('Failed to initialize Admin EventSource:', e);
        if (!cancelled) setIsLive(false);
      }
    };

    connectSse();

    // Polling fallback every 3s to guarantee seamless live updates across all network conditions
    const pollInterval = setInterval(() => {
      refetchMessagesRef.current();
    }, 3000);

    return () => {
      cancelled = true;
      es?.close();
      clearInterval(pollInterval);
    };
  }, [id]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !id) return;
    setUploadError(null);

    const validFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      // 1. Strict MIME allowlist (excludes SVG and arbitrary image/* types)
      if (!ALLOWED_ATTACHMENT_MIME_TYPES.includes(file.type as (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number])) {
        setUploadError(`"${file.name}" is not a permitted image. Only PNG, JPEG, and WebP images are permitted.`);
        continue;
      }
      // 2. 10MB size limit
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 10MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      for (const file of validFiles) {
        const formData = new FormData();
        formData.append('file', file);
        const uploaded = await api.post<TicketAttachment>(`/admin/tickets/${encodeURIComponent(id)}/attachments`, formData);
        setAttachments(prev => [...prev, uploaded]);
      }
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload image');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (attachId: string) => {
    setAttachments(prev => prev.filter(a => a.id !== attachId));
  };

  const handleSendReply = async () => {
    if ((!replyText.trim() && attachments.length === 0) || sending || uploading) return;
    setSending(true);
    try {
      const newMsg = await api.post<TicketMessage>(`/admin/tickets/${encodeURIComponent(id!)}/messages`, {
        content: replyText.trim() || 'Attached image(s)',
        internal: isInternal,
        attachments: attachments,
      });
      setReplyText('');
      setAttachments([]);
      setIsInternal(false);
      setLiveMessages(prev => {
        if (prev.some(m => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
      refetch();
    } catch (err) {
      toast.error(`Failed to send reply: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <Page title="Ticket" requiredPermission="tickets.view"><div className="p-8 text-center text-muted-foreground text-sm">Loading...</div></Page>;
  }

  if (error || !ticket) {
    return (
      <Page title="Ticket Not Found" requiredPermission="tickets.view">
        <p className="text-sm text-muted-foreground">{error || 'Ticket not found.'}</p>
        <Link to="/tickets" className="text-sm text-foreground hover:underline mt-2 inline-block">Back to tickets</Link>
      </Page>
    );
  }

  const thread = liveMessages.length > 0 ? liveMessages : (messages || []);
  const linkedSvc = customerServices?.find(s => s.id === ticket.related_service_id);

  return (
    <Page title="Ticket Detail" requiredPermission="tickets.view">
      <Link to="/tickets" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="w-4 h-4" /> All Tickets
      </Link>

      <div className="rounded-2xl border border-border bg-card shadow-xs divide-y divide-border overflow-hidden">
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <h2 className="text-lg sm:text-xl font-medium">{ticket.subject}</h2>
                <span className={`text-[10px] px-2.5 py-0.5 rounded-full border uppercase ${ticket.status === 'open' ? 'border-green-500/30 bg-green-500/10 text-green-500' : ticket.status === 'in_progress' ? 'border-blue-500/30 bg-blue-500/10 text-blue-500' : ticket.status === 'waiting_customer' ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-500' : 'border-muted-foreground/30 text-muted-foreground'}`}>
                  {ticket.status.replace('_', ' ')}
                </span>
                <span className={`text-[10px] px-2.5 py-0.5 rounded-full border uppercase ${ticket.priority === 'critical' ? 'border-red-500/30 bg-red-500/10 text-red-500' : ticket.priority === 'high' ? 'border-orange-500/30 bg-orange-500/10 text-orange-500' : 'border-muted-foreground/30 text-muted-foreground'}`}>
                  {ticket.priority}
                </span>
                {isLive && (
                  <span className="text-green-500 flex items-center gap-1.5 font-mono text-[10px] rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" /> LIVE
                  </span>
                )}
              </div>
              <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>#{ticket.ticket_number}</span>
                <span>•</span>
                <span className="capitalize">{ticket.category}</span>
                <span>•</span>
                <span>{ticket.created_at.replace('T', ' ').slice(0, 16)}</span>
              </div>
            </div>
          </div>

          {/* Quick Management Controls */}
          <div className="flex items-center gap-3 sm:gap-4 mt-4 pt-4 border-t border-border flex-wrap text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span>Status:</span>
              <select
                value={ticket.status}
                onChange={async (e) => {
                  await api.put(`/admin/tickets/${ticket.id}`, { status: e.target.value });
                  toast.success('Status updated');
                  refetch();
                }}
                className="rounded-xl bg-background border border-border px-2.5 py-1.5 text-xs focus:outline-none focus:border-foreground"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_customer">Waiting Customer</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span>Priority:</span>
              <select
                value={ticket.priority}
                onChange={async (e) => {
                  await api.put(`/admin/tickets/${ticket.id}`, { priority: e.target.value });
                  toast.success('Priority updated');
                  refetch();
                }}
                className="rounded-xl bg-background border border-border px-2.5 py-1.5 text-xs focus:outline-none focus:border-foreground"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            {customerServices && customerServices.length > 0 && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span>Linked Service:</span>
                <select
                  value={ticket.related_service_id || ''}
                  onChange={async (e) => {
                    const val = e.target.value || null;
                    await api.put(`/admin/tickets/${ticket.id}`, { related_service_id: val });
                    toast.success('Linked service updated');
                    refetch();
                  }}
                  className="rounded-xl bg-background border border-border px-2.5 py-1.5 text-xs focus:outline-none focus:border-foreground max-w-xs"
                >
                  <option value="">None / Unlinked</option>
                  {customerServices.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.hostname || s.ip || s.id.slice(0, 8)})</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Linked Service Banner */}
        {ticket.related_service_id && (
          <div className="p-4 sm:px-6 bg-foreground/[0.025] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-xl border border-border bg-background shrink-0">
                <Server className="w-5 h-5 text-blue-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider">Linked Customer Service</div>
                <div className="text-sm font-medium flex flex-wrap items-center gap-2">
                  <span>{linkedSvc?.name || 'Service #' + ticket.related_service_id.slice(0, 8)}</span>
                  {linkedSvc && (
                    <>
                      <span className="text-xs font-mono text-muted-foreground">({linkedSvc.hostname || linkedSvc.ip || linkedSvc.provider_resource_id})</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-border uppercase font-mono text-green-500">{linkedSvc.status}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/services/${ticket.related_service_id}`}
                className="px-3 py-1.5 rounded-xl border border-border text-xs hover:bg-foreground/5 inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" /> View Service
              </Link>
              <button
                onClick={async () => {
                  await api.put(`/admin/tickets/${ticket.id}`, { related_service_id: null });
                  toast.success('Service unlinked');
                  refetch();
                }}
                className="px-2.5 py-1.5 rounded-xl border border-border text-xs text-muted-foreground hover:text-red-500 cursor-pointer"
                title="Unlink service"
              >
                Unlink
              </button>
            </div>
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-4">
          {thread.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-8">No messages yet.</div>
          )}
          {thread.map(msg => (
            <div key={msg.id} className={`p-4 rounded-2xl border ${msg.internal ? 'bg-yellow-500/5 border-yellow-500/30' : 'border-border bg-background'}`}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-medium capitalize">{msg.author_type}</span>
                {msg.internal && <span className="text-[10px] px-2 py-0.5 rounded-full border border-yellow-500/30 text-yellow-500 uppercase">Internal</span>}
                <span className="text-xs text-muted-foreground ml-auto font-mono">{msg.created_at.replace('T', ' ').slice(0, 16)}</span>
              </div>
              <div className="text-sm whitespace-pre-wrap break-words">{msg.content}</div>

              {/* Inline Attachments */}
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {msg.attachments.map(att => {
                    const safeUrl = sanitizeTicketAttachmentUrl(att.url);
                    if (!safeUrl) {
                      return (
                        <div
                          key={att.id}
                          className="flex items-center gap-2 border border-border bg-foreground/[0.03] rounded px-2.5 py-2 text-xs text-muted-foreground opacity-60 cursor-not-allowed"
                          title="Blocked unsafe attachment URL"
                        >
                          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="max-w-[140px] truncate">{att.filename}</span>
                          <span className="text-[10px] font-mono uppercase">(Blocked)</span>
                        </div>
                      );
                    }
                    return (
                      <a
                        key={att.id}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative block overflow-hidden border border-border bg-foreground/[0.03] rounded hover:border-foreground/40 transition-colors"
                        title={`${att.filename} (${(att.size / 1024).toFixed(0)} KB)`}
                      >
                        <img
                          src={safeUrl}
                          alt={att.filename}
                          className="h-28 w-28 object-cover rounded transition-transform group-hover:scale-105"
                          loading="lazy"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-background/80 backdrop-blur-xs px-1.5 py-0.5 text-[10px] truncate text-muted-foreground group-hover:text-foreground">
                          {att.filename}
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-6">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />

          {uploadError && (
            <div className="mb-3 text-xs text-red-500 bg-red-500/10 border border-red-500/20 p-2.5 rounded flex items-center justify-between">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="text-red-500 hover:text-red-400 text-xs ml-2 font-mono"
              >
                ×
              </button>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {attachments.map(att => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 border border-border bg-foreground/[0.03] px-2.5 py-1 text-xs rounded"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                  <span className="max-w-[150px] truncate">{att.filename}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    ({(att.size / 1024).toFixed(0)} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    className="text-muted-foreground hover:text-red-500 ml-1 p-0.5"
                    title="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input type="checkbox" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} className="accent-foreground" />
              Internal Note
            </label>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
            >
              <Paperclip className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'Attach Image (Max 10MB)'}
            </button>
          </div>
          <div className="flex gap-2">
            <textarea
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              rows={3}
              className="flex-1 rounded-xl border border-border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 resize-none"
              placeholder={isInternal ? 'Add internal note (not visible to customer)...' : 'Type your reply...'}
            />
            <button
              onClick={handleSendReply}
              disabled={(!replyText.trim() && attachments.length === 0) || sending || uploading}
              className="px-4 self-end rounded-xl border border-border bg-foreground text-background text-sm py-2.5 hover:bg-foreground/90 disabled:opacity-50 cursor-pointer transition-colors"
            >
              {sending ? '...' : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}

function TicketsNew() {
  const navigate = useNavigate();
  const { data: customers } = useApi<Customer[]>('/admin/customers');
  const { data: staff } = useApi<Staff[]>('/admin/staff');
  const { data: departments } = useApi<Department[]>('/admin/departments');
  const [form, setForm] = useState({
    customer_id: '',
    category: 'support' as 'support' | 'abuse' | 'dmca',
    subject: '',
    priority: 'normal' as 'low' | 'normal' | 'high' | 'critical',
    assignee_id: '',
    mailbox: 'support@example.com',
    related_service_id: '',
    ip: '',
  });
  const { data: customerServices } = useApi<Service[]>(form.customer_id ? `/admin/services?customer_id=${form.customer_id}` : null);
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [firstMessage, setFirstMessage] = useState('');

  const handleDepartmentChange = (deptId: string) => {
    setDepartmentId(deptId);
    const dept = departments?.find(d => d.id === deptId);
    if (dept) {
      setForm(f => ({
        ...f,
        mailbox: dept.mailbox,
        assignee_id: dept.default_assignee_id || f.assignee_id,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customer_id || !form.subject.trim() || creating) return;

    setCreating(true);
    try {
      const payload = {
        customer_id: form.customer_id,
        category: form.category,
        subject: form.subject.trim(),
        priority: form.priority,
        assignee_id: form.assignee_id || null,
        mailbox: form.mailbox,
        related_service_id: form.related_service_id || null,
        ip: form.ip || undefined,
      };
      const ticket = await api.post<Ticket>('/admin/tickets', payload);

      if (firstMessage.trim()) {
        await api.post(`/admin/tickets/${ticket.id}/messages`, {
          content: firstMessage.trim(),
          internal: false,
        });
      }

      navigate(`/tickets/${ticket.id}`);
    } catch (err) {
      toast.error(`Failed to create ticket: ${err instanceof Error ? err.message : 'Unknown error'}`);
      setCreating(false);
    }
  };

  return (
    <Page title="Create Ticket" requiredPermission="tickets.reply">
      <Link to="/tickets" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="w-4 h-4" /> All Tickets
      </Link>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card shadow-xs p-5 sm:p-6 max-w-2xl space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Customer *</label>
          <select
            value={form.customer_id}
            onChange={e => setForm({...form, customer_id: e.target.value})}
            required
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          >
            <option value="">Select customer...</option>
            {(customers || []).map(c => (
              <option key={c.id} value={c.id}>{c.name} ({c.email})</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Related Service (Optional)</label>
          <select
            value={form.related_service_id}
            onChange={e => setForm({...form, related_service_id: e.target.value})}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          >
            <option value="">None / General Inquiry</option>
            {(customerServices || []).map(s => (
              <option key={s.id} value={s.id}>{s.name} ({s.hostname || s.ip || s.id.slice(0, 8)})</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Department</label>
          <select
            value={departmentId}
            onChange={e => handleDepartmentChange(e.target.value)}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          >
            <option value="">Select department...</option>
            {(departments || []).map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Category</label>
            <select
              value={form.category}
              onChange={e => setForm({...form, category: e.target.value as typeof form.category})}
              className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
            >
              <option value="support">Support</option>
              <option value="abuse">Abuse</option>
              <option value="dmca">DMCA</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Priority</label>
            <select
              value={form.priority}
              onChange={e => setForm({...form, priority: e.target.value as typeof form.priority})}
              className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Subject *</label>
          <input
            type="text"
            value={form.subject}
            onChange={e => setForm({...form, subject: e.target.value})}
            required
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
            placeholder="Brief description of the issue..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">First Message</label>
          <textarea
            value={firstMessage}
            onChange={e => setFirstMessage(e.target.value)}
            rows={4}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
            placeholder="Type the first message..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Assign To</label>
          <select
            value={form.assignee_id}
            onChange={e => setForm({...form, assignee_id: e.target.value})}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          >
            <option value="">Unassigned</option>
            {(staff || []).map(s => (
              <option key={s.id} value={s.id}>{getStaffDisplayName(s)}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Mailbox</label>
          <input
            type="email"
            value={form.mailbox}
            onChange={e => setForm({...form, mailbox: e.target.value})}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={!form.customer_id || !form.subject.trim() || creating} className="px-4 py-2 rounded-xl bg-foreground text-background text-sm font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">
            {creating ? 'Creating...' : 'Create Ticket'}
          </button>
          <Link to="/tickets" className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-foreground/5">
            Cancel
          </Link>
        </div>
      </form>
    </Page>
  );
}

export default function TicketsRouter() {
  return (
    <Routes>
      <Route path="/" element={<TicketsList />} />
      <Route path="new" element={<TicketsNew />} />
      <Route path="departments" element={<TicketsDepartments />} />
      <Route path=":id" element={<TicketDetail />} />
    </Routes>
  );
}
