import { useState, useRef } from 'react';
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { Page } from '../components/Layout';
import { HelpTooltip } from '../components/HelpTooltip';
import { Shield, Users, Plus, Edit2, Camera, Key, Mail, CheckCircle2, Trash2 } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { getStoredClaims, hasPermission, syncStoredPermissions } from '../lib/auth';
import { isSafeContentUrl } from '../lib/url';
import { useToast } from '../components/Toast';
import type { Staff, Role, Customer } from '../lib/types';
import { useDialog } from '../components/dialogContext';

interface StaffWithRole extends Staff {
  role_name: string;
  permissions?: string[];
}

function StaffTabs() {
  const location = useLocation();
  const path = location.pathname;

  return (
    <div className="flex gap-2 mb-6 border-b border-border pb-2 overflow-x-auto">
      <Link
        to="/staff/account"
        className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${path.endsWith('/account') ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground hover:bg-foreground/5'}`}
      >
        My Account
      </Link>
      <Link
        to="/staff/members"
        className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${path.endsWith('/members') ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground hover:bg-foreground/5'}`}
      >
        Staff Members
      </Link>
      <Link
        to="/staff/rbac"
        className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shrink-0 ${path.endsWith('/rbac') ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground hover:bg-foreground/5'}`}
      >
        Roles & Permissions
      </Link>
    </div>
  );
}

function StaffAccount() {
  const { data: profile, loading, error, refetch } = useApi<StaffWithRole>('/admin/staff/me');
  const toast = useToast();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ first_name: '', last_name: '', username: '', email: '' });
  const [saving, setSaving] = useState(false);

  // Initialize form data when profile loads
  if (profile && !isEditing && formData.first_name === '' && formData.username === '') {
    setFormData({
      first_name: profile.first_name,
      last_name: profile.last_name,
      username: profile.username,
      email: profile.email
    });
  }

  if (profile && Array.isArray(profile.permissions)) {
    syncStoredPermissions(profile.role_name, profile.permissions);
  }

  const handleMyAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      await api.post(`/admin/staff/${profile.id}/avatar`, fd);
      toast.success('Avatar updated successfully');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put('/admin/staff/me', formData);
      toast.success('Profile updated successfully');
      setIsEditing(false);
      refetch();
    } catch (err) {
      toast.error(`Failed to update profile: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Page title="Identity, Staff & RBAC"><StaffTabs /><div className="p-8 text-center text-muted-foreground text-sm">Loading profile...</div></Page>;
  if (error) return <Page title="Identity, Staff & RBAC"><StaffTabs /><div className="p-8 text-center text-red-500 text-sm">Failed to load profile: {error}</div></Page>;
  if (!profile) return null;

  return (
    <Page title="Identity, Staff & RBAC">
      <StaffTabs />
      <div className="max-w-3xl">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-border bg-card shadow-xs p-6 flex flex-col items-center text-center">
            <div className="relative mb-4">
              <div className="w-24 h-24 rounded-full border-2 border-border bg-foreground/5 flex items-center justify-center overflow-hidden">
                {profile.avatar_url && isSafeContentUrl(profile.avatar_url) ? (
                  <img src={profile.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl font-light text-muted-foreground">
                    {profile.first_name.charAt(0)}{profile.last_name.charAt(0) || profile.username.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept=".png,.webp,.jpg,.jpeg"
                onChange={handleMyAvatarUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="Change Avatar"
                className="absolute -bottom-1 -right-1 p-1.5 rounded-full border border-border bg-background hover:bg-foreground/5 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            </div>
            <div className="text-sm font-medium">{profile.first_name} {profile.last_name || profile.username}</div>
            <div className="text-xs text-muted-foreground mt-0.5">@{profile.username}</div>
            <div className="mt-3 px-3 py-1 rounded-full border border-border bg-foreground/5 text-[10px] uppercase tracking-wider font-medium">
              {profile.role_name}
            </div>
            <div className="mt-4 pt-4 border-t border-border w-full text-left space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Staff ID</span>
                <span className="font-mono">{profile.id.slice(0, 8)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Last Login</span>
                <span>{profile.last_login?.split('T')[0] || '—'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">IP</span>
                <span className="font-mono">{profile.last_login_ip || '—'}</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 space-y-6">
            <section className="rounded-2xl border border-border bg-card shadow-xs p-5">
              <div className="flex justify-between items-center border-b border-border pb-2.5 mb-4">
                <h3 className="text-sm font-medium">Profile Information</h3>
                {!isEditing ? (
                  <button onClick={() => setIsEditing(true)} className="text-xs flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer">
                    <Edit2 className="w-3 h-3" /> Edit
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => { setIsEditing(false); setFormData({ first_name: profile.first_name, last_name: profile.last_name, username: profile.username, email: profile.email }); }} className="text-xs px-2.5 py-1 rounded-lg border border-border hover:bg-foreground/5 cursor-pointer">Cancel</button>
                    <button onClick={handleSave} disabled={saving} className="text-xs px-2.5 py-1 rounded-lg bg-foreground text-background font-medium hover:bg-foreground/90 disabled:opacity-50 cursor-pointer">{saving ? 'Saving...' : 'Save'}</button>
                  </div>
                )}
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">First Name</label>
                    <input type="text" value={formData.first_name} onChange={e => setFormData({...formData, first_name: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" readOnly={!isEditing} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Last Name</label>
                    <input type="text" value={formData.last_name} onChange={e => setFormData({...formData, last_name: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" readOnly={!isEditing} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Username</label>
                  <input type="text" value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 font-mono" readOnly={!isEditing} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Email</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="flex-1 rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" readOnly={!isEditing} />
                    {profile.email_verified ? (
                      <span className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-green-500/30 bg-green-500/10 text-green-500 text-xs shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-yellow-500/30 bg-yellow-500/10 text-yellow-500 text-xs shrink-0">
                        <Mail className="w-3.5 h-3.5" /> Unverified
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card shadow-xs p-5">
              <h3 className="text-sm font-medium border-b border-border pb-2.5 mb-4">Security</h3>
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border bg-foreground/[0.02]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">Assigned Role</div>
                      <div className="text-xs text-muted-foreground mt-0.5">Managed via CAMOS RBAC — contact a Owner to change.</div>
                    </div>
                    <span className="px-3 py-1 rounded-full border border-border bg-background text-xs font-medium">{profile.role_name}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-border bg-foreground/[0.02]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Shield className="w-5 h-5 text-muted-foreground shrink-0" />
                      <div>
                        <div className="text-sm font-medium">Two-Factor Authentication (2FA)</div>
                        <div className="text-xs text-muted-foreground">
                          {profile.mfa_enabled
                            ? 'Active — shared with your linked VaultScope account.'
                            : 'Not enabled — enable 2FA in your VaultScope account to protect both portals.'}
                        </div>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full border text-xs font-medium ${profile.mfa_enabled ? 'border-green-500/30 bg-green-500/10 text-green-500' : 'border-yellow-500/30 bg-yellow-500/10 text-yellow-500'}`}>
                      {profile.mfa_enabled ? '2FA Enabled' : '2FA Disabled'}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-border bg-foreground/[0.02]">
                  <div className="flex items-center gap-3">
                    <Key className="w-5 h-5 text-muted-foreground shrink-0" />
                    <div>
                      <div className="text-sm font-medium">Password Management</div>
                      <div className="text-xs text-muted-foreground">Credentials and 2FA are shared with your VaultScope account if enrolled as a CAMOS user.</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </Page>
  );
}

function StaffMembers() {
  const [searchStaff, setSearchStaff] = useState('');
  const { data: staffList, loading, error, refetch } = useApi<StaffWithRole[]>('/admin/staff');
  const { data: roles } = useApi<Role[]>('/admin/staff/roles');
  const { data: customers } = useApi<Customer[]>('/admin/customers');
  const toast = useToast();
  const dialog = useDialog();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [editStaff, setEditStaff] = useState({ id: '', first_name: '', last_name: '', username: '', email: '', role_id: '', password: '' });
  const [saving, setSaving] = useState(false);

  const items = staffList || [];
  const claims = getStoredClaims();
  const rootStaffId = items[0]?.id;
  const isRootUser = (staffId: string) => Boolean(rootStaffId && staffId === rootStaffId);
  const isEditingRoot = modalMode === 'edit' && isRootUser(editStaff.id);
  const isEditingSelf = modalMode === 'edit' && Boolean(claims?.sub && claims.sub === editStaff.id);
  const filtered = items.filter(s =>
    s.first_name.toLowerCase().includes(searchStaff.toLowerCase()) ||
    s.last_name.toLowerCase().includes(searchStaff.toLowerCase()) ||
    s.email.toLowerCase().includes(searchStaff.toLowerCase()) ||
    s.role_name.toLowerCase().includes(searchStaff.toLowerCase())
  );

  const openCreateModal = () => {
    setSelectedCustomerId('');
    setEditStaff({ id: '', first_name: '', last_name: '', username: '', email: '', role_id: roles?.[0]?.id || '', password: '' });
    setModalMode('create');
    setIsModalOpen(true);
  };

  const openEditModal = (s: StaffWithRole) => {
    if (isRootUser(s.id) && claims?.sub !== s.id) {
      toast.error('The root user account can only be edited by the root user.');
      return;
    }
    setSelectedCustomerId('');
    setEditStaff({ id: s.id, first_name: s.first_name, last_name: s.last_name, username: s.username, email: s.email, role_id: s.role_id || roles?.[0]?.id || '', password: '' });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleSelectCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    if (!customerId) return;
    const c = customers?.find(item => item.id === customerId);
    if (c) {
      const parts = c.name.trim().split(' ');
      const firstName = parts[0] || '';
      const lastName = parts.slice(1).join(' ') || '';
      const username = c.email.split('@')[0].replace(/[^a-zA-Z0-9_-]/g, '');
      setEditStaff(prev => ({
        ...prev,
        first_name: firstName,
        last_name: lastName,
        username,
        email: c.email,
      }));
    }
  };

  const handleSave = async () => {
    if (!editStaff.username.trim() || !editStaff.email.trim() || !editStaff.role_id || saving) return;
    const trimmedPassword = editStaff.password.trim();
    const isPromotingCustomer = modalMode === 'create' && Boolean(selectedCustomerId);
    if (modalMode === 'create' && !isPromotingCustomer && trimmedPassword.length < 8) {
      toast.error('Please enter a dedicated staff password of at least 8 characters.');
      return;
    }
    if (modalMode === 'edit' && editStaff.password.length > 0 && trimmedPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    try {
      if (isPromotingCustomer) {
        await api.post(`/admin/customers/${selectedCustomerId}/promote`, {
          role_id: editStaff.role_id,
          username: editStaff.username.trim() || undefined,
        });
        toast.success('Customer promoted to staff successfully using shared VaultScope credentials');
      } else if (modalMode === 'create') {
        await api.post('/admin/staff', {
          first_name: editStaff.first_name,
          last_name: editStaff.last_name,
          username: editStaff.username,
          email: editStaff.email,
          role_id: editStaff.role_id,
          password: editStaff.password,
        });
        toast.success('Staff member created successfully');
      } else {
        const updatePayload: Record<string, unknown> = {
          first_name: editStaff.first_name,
          last_name: editStaff.last_name,
          username: editStaff.username,
          password: trimmedPassword ? editStaff.password : undefined,
        };
        if (!isEditingRoot) {
          updatePayload.email = editStaff.email;
        }
        if (!isEditingRoot && !isEditingSelf) {
          updatePayload.role_id = editStaff.role_id;
        }
        await api.put(`/admin/staff/${editStaff.id}`, updatePayload);
        toast.success('Staff member updated successfully');
      }
      setIsModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(`Failed to save staff: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || modalMode !== 'edit') return;
    const formData = new FormData();
    formData.append('avatar', file);
    try {
      await api.post(`/admin/staff/${editStaff.id}/avatar`, formData);
      toast.success('Avatar uploaded successfully');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed');
    }
  };

  const handleDelete = async (id: string, name: string, isFirst: boolean) => {
    if (isFirst) {
      toast.error("Cannot delete the root user.");
      return;
    }
    if (!(await dialog.confirm({ title: `Delete staff user "${name}"?`, message: 'They lose access to CAMOS immediately.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/staff/${id}`);
      refetch();
    } catch (err) {
      toast.error(`Failed to delete user: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  return (
    <Page title="Identity, Staff & RBAC" requiredPermission="staff.view">
      <StaffTabs />
      <div className="flex flex-col sm:flex-row gap-3 mb-5 bg-card border border-border rounded-2xl p-3 shadow-xs">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search staff by Name, Email, or Role..."
            value={searchStaff}
            onChange={e => setSearchStaff(e.target.value)}
            className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          />
        </div>
        {hasPermission('staff.manage') && (
          <button onClick={openCreateModal} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background px-4 py-2 text-sm font-medium hover:bg-foreground/90 transition-colors cursor-pointer whitespace-nowrap shrink-0">
            <Plus className="w-4 h-4" /> Add User
          </button>
        )}
      </div>

      {loading && <div className="p-8 text-center text-muted-foreground text-sm">Loading staff...</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Failed to load staff: {error}</div>}

      {!loading && !error && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[660px] divide-y divide-border">
              <div className="p-4 bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider grid grid-cols-5 text-muted-foreground">
                <div className="col-span-2">Staff Member</div>
                <div>Assigned Role</div>
                <div className="text-right">Last Login</div>
                <div className="text-right">Actions</div>
              </div>
              {filtered.map((s) => {
                const isRoot = isRootUser(s.id);
                const disableDelete = isRoot || claims?.sub === s.id;
                const disableEdit = isRoot && claims?.sub !== s.id;
                return (
                  <div key={s.id} className="p-4 text-sm grid grid-cols-5 items-center hover:bg-foreground/[0.025] transition-colors">
                    <div className="col-span-2 flex items-center gap-3 min-w-0 pr-2">
                      <Users className="w-4 h-4 text-muted-foreground shrink-0" />
                      <div className="flex flex-col min-w-0">
                        <span className="font-medium truncate">{s.first_name} {s.last_name}</span>
                        <span className="text-xs text-muted-foreground truncate">{s.email}</span>
                      </div>
                    </div>
                    <div><span className="px-2.5 py-0.5 rounded-full border border-border bg-foreground/5 text-xs">{s.role_name}</span></div>
                    <div className="text-right text-muted-foreground font-mono text-xs">{s.last_login?.split('T')[0] || 'Never'}</div>
                    <div className="text-right flex justify-end gap-1.5">
                      <button
                        onClick={() => openEditModal(s)}
                        disabled={disableEdit}
                        className={`text-xs rounded-xl border border-border p-1.5 transition-colors ${disableEdit ? 'opacity-50 cursor-not-allowed text-muted-foreground' : 'hover:bg-foreground/5 cursor-pointer'}`}
                        title={disableEdit ? 'Root user cannot be edited by other accounts' : 'Edit'}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(s.id, s.username, disableDelete)} className={`text-xs rounded-xl border p-1.5 transition-colors ${disableDelete ? 'opacity-50 cursor-not-allowed border-border text-muted-foreground' : 'border-red-500/30 text-red-500 hover:bg-red-500/10 cursor-pointer'}`} title="Delete" disabled={disableDelete}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  {items.length === 0 ? 'No staff members registered.' : 'No staff match your filters.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-medium flex items-center gap-2">
                <Users className="w-5 h-5 text-muted-foreground" /> {modalMode === 'create' ? 'Add User' : 'Edit User'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="space-y-4">
              {modalMode === 'create' && (
                <div className="p-3.5 rounded-xl border border-border bg-foreground/[0.025]">
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">
                    Import from Existing Customer (Optional)
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={e => handleSelectCustomer(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                  >
                    <option value="">-- Create Fresh Staff Member --</option>
                    {customers?.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.email})
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-muted-foreground mt-1 block">
                    Select an existing customer to promote them and link their account.
                  </span>
                </div>
              )}
              {modalMode === 'edit' && (
                <div className="mb-4">
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Upload Avatar</label>
                  <input type="file" accept=".png, .webp, .jpg, .jpeg" onChange={handleAvatarUpload} className="text-sm" />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">First Name</label>
                  <input type="text" value={editStaff.first_name} onChange={e => setEditStaff({...editStaff, first_name: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Last Name</label>
                  <input type="text" value={editStaff.last_name} onChange={e => setEditStaff({...editStaff, last_name: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Username</label>
                <input type="text" value={editStaff.username} onChange={e => setEditStaff({...editStaff, username: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Email</label>
                <input
                  type="email"
                  value={editStaff.email}
                  disabled={isEditingRoot}
                  onChange={e => setEditStaff({...editStaff, email: e.target.value})}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {isEditingRoot && (
                  <p className="text-[11px] text-muted-foreground mt-1">Root user email cannot be changed here.</p>
                )}
              </div>
              {!(modalMode === 'create' && selectedCustomerId) ? (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">
                    {modalMode === 'edit' ? 'Password (Leave empty to keep unchanged)' : 'Staff Password * (min 8 chars)'}
                  </label>
                  <input
                    type="password"
                    required={modalMode === 'create' && !selectedCustomerId}
                    minLength={8}
                    autoComplete="new-password"
                    value={editStaff.password}
                    onChange={e => setEditStaff({...editStaff, password: e.target.value})}
                    placeholder={modalMode === 'edit' ? '••••••••' : 'Minimum 8 characters'}
                    className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-foreground/[0.03] p-3 text-xs text-muted-foreground">
                  This user will authenticate using their existing VaultScope account password and 2FA settings.
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1">Role</label>
                <select
                  value={editStaff.role_id}
                  disabled={isEditingRoot || isEditingSelf}
                  onChange={e => setEditStaff({...editStaff, role_id: e.target.value})}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="" disabled>Select Role...</option>
                  {roles?.map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                {(isEditingRoot || isEditingSelf) && (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {isEditingRoot ? 'Root user role cannot be modified.' : 'You cannot change your own role.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6 border-t border-border pt-4">
              <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">Cancel</button>
              <button
                onClick={handleSave}
                disabled={
                  !editStaff.username.trim() ||
                  !editStaff.email.trim() ||
                  !editStaff.role_id ||
                  (modalMode === 'create' && !selectedCustomerId && editStaff.password.trim().length < 8) ||
                  (modalMode === 'edit' && editStaff.password.length > 0 && editStaff.password.trim().length < 8) ||
                  saving
                }
                className="px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : modalMode === 'create' ? 'Add User' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

function StaffRbac() {
  const [searchRole, setSearchRole] = useState('');
  const { data: roles, loading, error, refetch } = useApi<Role[]>('/admin/staff/roles');
  const toast = useToast();
  const dialog = useDialog();

  const items = roles || [];
  const claims = getStoredClaims();
  const callerRole = items.find(r => r.name === claims?.role);
  const canGrantWildcard =
    claims?.role === 'Owner' ||
    Boolean(claims?.permissions?.includes('*')) ||
    Boolean(callerRole?.permissions.includes('*'));
  const filtered = items.filter(r =>
    r.name.toLowerCase().includes(searchRole.toLowerCase()) ||
    r.mapped_group.toLowerCase().includes(searchRole.toLowerCase()) ||
    r.permissions.some(p => p.toLowerCase().includes(searchRole.toLowerCase()))
  );

  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editRole, setEditRole] = useState({ id: '', name: '', mapped_group: '', permissions: [] as string[] });
  const [saving, setSaving] = useState(false);

  const permissionGroups: Record<string, string[]> = {
    Root: ['*'],
    Customers: ['customers.view', 'customers.manage', 'customers.create', 'customers.edit', 'customers.impersonate', 'customers.delete'],
    Billing: ['billing.view', 'billing.manage', 'invoices.view', 'invoices.manage', 'invoices.create', 'invoices.edit', 'invoices.delete', 'tax.manage', 'coupons.manage'],
    Services: ['services.view', 'services.manage', 'services.power', 'services.reinstall', 'services.suspend', 'services.terminate', 'ocd.panel_admin'],
    Jobs: ['jobs.view', 'jobs.manage'],
    Staff: ['staff.view', 'staff.manage', 'staff.delete', 'accounts.delete', 'rbac.manage'],
    Products: ['products.view', 'products.manage', 'products.create', 'products.edit', 'products.delete', 'forms.manage'],
    Tickets: ['tickets.view', 'tickets.manage', 'tickets.create', 'tickets.reply', 'departments.manage'],
    Blog: ['blog.view', 'blog.manage', 'blog.create', 'blog.edit', 'blog.delete'],
    System: ['settings.manage', 'templates.manage', 'mail.manage', 'email_logs.view', 'email_logs.manage', 'activity.view', 'reports.view', 'analytics.view', 'notifications.view', 'notifications.manage', 'internal_tools.view', 'internal_tools.manage', 'webhooks.view', 'webhooks.manage']
  };

  const ROLE_TEMPLATES: Record<string, string[]> = {
    Support: ['tickets.view', 'tickets.manage', 'tickets.create', 'tickets.reply', 'customers.view', 'customers.impersonate', 'services.view', 'invoices.view', 'notifications.view'],
    Billing: ['billing.view', 'billing.manage', 'invoices.view', 'invoices.manage', 'invoices.create', 'invoices.edit', 'invoices.delete', 'tax.manage', 'coupons.manage', 'customers.view', 'customers.edit', 'reports.view', 'notifications.view'],
    Technical: ['tickets.view', 'tickets.manage', 'tickets.reply', 'services.view', 'services.manage', 'services.power', 'services.reinstall', 'services.suspend', 'jobs.view', 'jobs.manage', 'customers.view', 'notifications.view'],
    'Infrastructure Admin': ['services.view', 'services.manage', 'services.power', 'services.reinstall', 'services.suspend', 'services.terminate', 'ocd.panel_admin', 'jobs.view', 'jobs.manage', 'products.view', 'products.manage', 'products.create', 'products.edit', 'products.delete', 'forms.manage', 'internal_tools.view', 'notifications.view'],
    'Account Manager': ['customers.view', 'customers.manage', 'customers.create', 'customers.edit', 'customers.impersonate', 'customers.delete', 'staff.view', 'staff.manage', 'staff.delete', 'accounts.delete', 'invoices.view', 'services.view', 'tickets.view', 'activity.view', 'notifications.view'],
    'Content & Editorial': ['blog.view', 'blog.manage', 'blog.create', 'blog.edit', 'blog.delete', 'templates.manage', 'notifications.view'],
    'Read-Only Auditor': ['customers.view', 'billing.view', 'invoices.view', 'services.view', 'products.view', 'tickets.view', 'jobs.view', 'staff.view', 'email_logs.view', 'activity.view', 'reports.view', 'notifications.view', 'blog.view'],
    Root: ['*'],
  };

  const handleTogglePerm = (perm: string) => {
    if (perm === '*' && !canGrantWildcard && !editRole.permissions.includes('*')) {
      toast.error('Only Owner / wildcard administrators can grant wildcard (*) permissions.');
      return;
    }
    if (editRole.permissions.includes(perm)) {
      setEditRole({ ...editRole, permissions: editRole.permissions.filter(p => p !== perm) });
    } else {
      setEditRole({ ...editRole, permissions: [...editRole.permissions, perm] });
    }
  };

  const handleToggleGroup = (groupPerms: string[]) => {
    const allowedPerms = groupPerms.filter(p => p !== '*' || canGrantWildcard);
    const allSelected = allowedPerms.every(p => editRole.permissions.includes(p));
    if (allSelected) {
      setEditRole({
        ...editRole,
        permissions: editRole.permissions.filter(p => !allowedPerms.includes(p)),
      });
    } else {
      const merged = Array.from(new Set([...editRole.permissions, ...allowedPerms]));
      setEditRole({ ...editRole, permissions: merged });
    }
  };

  const openCreateModal = () => {
    setEditRole({ id: '', name: '', mapped_group: '', permissions: [] });
    setModalMode('create');
    setIsRoleModalOpen(true);
  };

  const openEditModal = (role: Role) => {
    setEditRole({ id: role.id, name: role.name, mapped_group: role.mapped_group, permissions: [...role.permissions] });
    setModalMode('edit');
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async () => {
    const trimmedName = editRole.name.trim();
    if (!trimmedName) return;
    const autoGroup =
      editRole.mapped_group.trim() ||
      `vs_${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'role'}`;
    if (editRole.permissions.includes('*') && !canGrantWildcard) {
      toast.error('Only Owner / wildcard administrators can assign wildcard (*) permissions.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        mapped_group: autoGroup,
        permissions: editRole.permissions,
      };

      if (modalMode === 'create') {
        await api.post('/admin/staff/roles', payload);
      } else {
        await api.put(`/admin/staff/roles/${editRole.id}`, payload);
      }
      setIsRoleModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(`Failed to save role: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async (id: string) => {
    if (!(await dialog.confirm({ title: 'Delete this role?', message: 'Staff with this role lose its permissions.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/staff/roles/${id}`);
      refetch();
    } catch (err) {
      toast.error('Failed to delete role');
    }
  };

  return (
    <Page title="Identity, Staff & RBAC" requiredPermission="rbac.manage">
      <StaffTabs />
      <div className="flex flex-col sm:flex-row justify-between gap-3 mb-5 bg-card border border-border rounded-2xl p-3 shadow-xs">
        <div className="flex-1 max-w-lg">
          <input type="text" placeholder="Search roles by Name or Permission..." value={searchRole} onChange={e => setSearchRole(e.target.value)} className="w-full rounded-xl bg-background border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" />
        </div>
        <button onClick={openCreateModal} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background px-4 py-2 text-sm font-medium hover:bg-foreground/90 transition-colors cursor-pointer whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4" /> Create Role
        </button>
      </div>

      {loading && <div className="p-8 text-center text-muted-foreground text-sm">Loading roles...</div>}
      {error && <div className="p-8 text-center text-red-500 text-sm">Failed to load roles: {error}</div>}

      {!loading && !error && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[700px] divide-y divide-border">
              <div className="p-4 bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider grid grid-cols-5 text-muted-foreground">
                <div className="col-span-2 flex items-center gap-1.5">
                  <span>Role Name</span>
                  <HelpTooltip
                    title="CAMOS RBAC Role"
                    badge="RBAC"
                    content="Defines the exact permissions granted to assigned staff members. Domain .manage permissions automatically inherit read/create/edit capabilities within that domain."
                  />
                </div>
                <div className="col-span-2">Assigned Permissions</div>
                <div className="text-right">Actions</div>
              </div>
              {filtered.map((r) => (
                <div key={r.id} className="p-4 text-sm grid grid-cols-5 items-start hover:bg-foreground/[0.025] transition-colors">
                  <div className="col-span-2 flex items-start gap-3 pr-2">
                    <Shield className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="font-medium truncate">{r.name}</span>
                      <span className="text-xs text-muted-foreground mt-1">
                        {r.permissions.includes('*') ? 'Full Super-Admin Access (*)' : `${r.permissions.length} permission${r.permissions.length === 1 ? '' : 's'}`}
                      </span>
                    </div>
                  </div>
                  <div className="col-span-2 flex flex-wrap gap-1.5 pr-2">
                    {r.permissions.map(p => (
                      <span key={p} className="text-[10px] px-2 py-0.5 rounded-full border border-border bg-foreground/5 text-muted-foreground font-mono">
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="text-right flex justify-end gap-1.5">
                    <button onClick={() => openEditModal(r)} className="text-xs rounded-xl border border-border p-1.5 hover:bg-foreground/5 transition-colors cursor-pointer" title="Edit">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDeleteRole(r.id)} className="text-xs rounded-xl border border-red-500/30 text-red-500 p-1.5 hover:bg-red-500/10 transition-colors cursor-pointer" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  {items.length === 0 ? 'No roles configured.' : 'No roles match your filters.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isRoleModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 w-full max-w-4xl max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-medium flex items-center gap-2">
                <Shield className="w-5 h-5 text-muted-foreground" /> {modalMode === 'create' ? 'Create Role' : 'Edit Role'}
              </h2>
              <button onClick={() => setIsRoleModalOpen(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase mb-1.5">Role Name</label>
                <input type="text" value={editRole.name} onChange={e => setEditRole({...editRole, name: e.target.value})} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50" placeholder="e.g. Billing Operations" />
              </div>

              {editRole.permissions.includes('*') && (
                <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-400 text-xs">
                  <strong>High-Privilege Warning:</strong> Wildcard (<code>*</code>) grants unrestricted super-admin access to all CAMOS & API resources, including RBAC, staff, and billing secrets.
                </div>
              )}

              <div className="pt-4 border-t border-border">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-medium text-muted-foreground uppercase">Permissions ({editRole.permissions.length} selected)</label>
                    <HelpTooltip
                      title="Permission Inheritance"
                      content="Granting <domain>.manage automatically grants .view, .create, .edit, and operational sub-actions for that domain. Destructive actions like staff.delete, accounts.delete, and services.terminate must be explicitly checked."
                    />
                  </div>
                  <select
                    className="rounded-xl border border-border bg-background text-xs px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
                    onChange={(e) => {
                      const template = e.target.value;
                      const perms = ROLE_TEMPLATES[template];
                      if (perms) {
                        setEditRole({
                          ...editRole,
                          name: editRole.name.trim() ? editRole.name : template,
                          permissions: [...perms],
                        });
                      }
                    }}
                    defaultValue=""
                  >
                    <option value="" disabled>Apply Template...</option>
                    <option value="Support">Support</option>
                    <option value="Billing">Billing</option>
                    <option value="Technical">Technical</option>
                    <option value="Infrastructure Admin">Infrastructure Admin</option>
                    <option value="Account Manager">Account Manager</option>
                    <option value="Content & Editorial">Content &amp; Editorial</option>
                    <option value="Read-Only Auditor">Read-Only Auditor</option>
                    {canGrantWildcard && <option value="Root">Root</option>}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {Object.entries(permissionGroups).map(([group, perms]) => (
                    <div key={group} className="space-y-2 rounded-xl border border-border/60 p-3 bg-foreground/[0.015]">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">{group}</h4>
                        {group !== 'Root' && (
                          <button
                            type="button"
                            onClick={() => handleToggleGroup(perms)}
                            className="text-[10px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                          >
                            {perms.every(p => editRole.permissions.includes(p)) ? 'Clear' : 'All'}
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {perms.map(perm => {
                          const isWildcardDisabled = perm === '*' && !canGrantWildcard && !editRole.permissions.includes('*');
                          return (
                            <label key={perm} className={`flex items-center gap-2 text-sm px-2 py-1 rounded-lg border border-transparent ${isWildcardDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-foreground/[0.04] hover:border-border'}`}>
                              <input
                                type="checkbox"
                                checked={editRole.permissions.includes(perm)}
                                disabled={isWildcardDisabled}
                                onChange={() => handleTogglePerm(perm)}
                                className="accent-foreground w-4 h-4 rounded"
                              />
                              <span className="font-mono text-xs">{perm}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8 border-t border-border pt-4">
              <button onClick={() => setIsRoleModalOpen(false)} className="px-4 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">Cancel</button>
              <button
                onClick={handleSaveRole}
                disabled={!editRole.name.trim() || saving}
                className="px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : modalMode === 'create' ? 'Save Role' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

export default function StaffRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="members" replace />} />
      <Route path="members" element={<StaffMembers />} />
      <Route path="rbac" element={<StaffRbac />} />
      <Route path="account" element={<StaffAccount />} />
    </Routes>
  );
}

