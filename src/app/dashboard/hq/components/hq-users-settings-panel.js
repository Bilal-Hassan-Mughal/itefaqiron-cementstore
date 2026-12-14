'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  CircularProgress,
  Dialog,
  Switch,
  Tooltip,
} from '@mui/material';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { branchFetch } from '@/lib/branch-client';
import { HQ_ROLES } from '@/lib/branch-roles';
import { HQ_BRAND, HQ_GRADIENTS } from '@/lib/brand-theme';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  role: 'HQ_SUPER_ADMIN',
  status: 'ACTIVE',
};

function generatePassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function formatDate(d) {
  if (!d) return 'Never logged in';
  return new Date(d).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function HqUsersSettingsPanel({ user, onCountChange }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState({ text: '', severity: 'info' });

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Add / Edit modal
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Quick Reset Password modal
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Status toggle state
  const [togglingId, setTogglingId] = useState(null);

  const onCountChangeRef = useRef(onCountChange);
  useEffect(() => {
    onCountChangeRef.current = onCountChange;
  }, [onCountChange]);

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await branchFetch(user, '/api/hq/biometrics');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load HQ users');

        const hqOnly = (Array.isArray(data.users) ? data.users : []).filter(
          (u) => (u.branch_id == null || u.branch_id === '') && HQ_ROLES.has(u.role)
        );
        setUsers(hqOnly);
        onCountChangeRef.current?.(hqOnly.length);
      } catch (err) {
        setMessage({ text: err.message || 'Failed to load HQ users', severity: 'error' });
        setUsers([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    loadUsers(false);
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchQ =
        !q ||
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q);
      const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchStatus = statusFilter === 'ALL' || u.status === statusFilter;
      return matchQ && matchRole && matchStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const activeCount = users.filter((u) => u.status === 'ACTIVE').length;
  const inactiveCount = users.length - activeCount;

  function openAdd() {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setShowPassword(true);
    setFormError('');
    setDialogOpen(true);
  }

  function openEdit(u) {
    setEditingUser(u);
    setForm({
      full_name: u.full_name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'HQ_SUPER_ADMIN',
      status: u.status || 'ACTIVE',
    });
    setShowPassword(false);
    setFormError('');
    setDialogOpen(true);
  }

  function openResetPassword(u) {
    setResetTarget(u);
    setResetPassword(generatePassword(10));
    setShowResetPw(true);
    setResetError('');
  }

  async function handleSave(e) {
    e?.preventDefault();
    if (!user) return;
    setFormError('');

    if (!form.full_name.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (!form.email.trim()) {
      setFormError('Email address is required.');
      return;
    }
    if (!editingUser && form.password.trim().length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (editingUser && form.password.trim() && form.password.trim().length < 6) {
      setFormError('New password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    try {
      const payload = editingUser
        ? {
            user_id: editingUser.user_id,
            full_name: form.full_name.trim(),
            email: form.email.trim().toLowerCase(),
            role: form.role,
            status: form.status,
            ...(form.password.trim() ? { password: form.password.trim() } : {}),
          }
        : {
            full_name: form.full_name.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password.trim(),
            role: form.role,
            status: form.status,
          };

      const res = await branchFetch(user, '/api/hq/biometrics', {
        method: editingUser ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save HQ user');

      setDialogOpen(false);
      setMessage({
        text: editingUser ? 'HQ user updated successfully.' : 'New HQ user created successfully.',
        severity: 'success',
      });
      await loadUsers(true);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPasswordSubmit(e) {
    e?.preventDefault();
    if (!user || !resetTarget) return;
    setResetError('');

    if (resetPassword.trim().length < 6) {
      setResetError('Password must be at least 6 characters.');
      return;
    }

    setResetting(true);
    try {
      const res = await branchFetch(user, '/api/hq/biometrics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: resetTarget.user_id,
          password: resetPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');

      setMessage({
        text: `Password updated for ${resetTarget.full_name}.`,
        severity: 'success',
      });
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetting(false);
    }
  }

  async function handleToggleStatus(u) {
    if (!user) return;
    const nextStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingId(u.user_id);
    try {
      const res = await branchFetch(user, '/api/hq/biometrics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: u.user_id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      setMessage({ text: `${u.full_name} is now ${nextStatus}.`, severity: 'success' });
      await loadUsers(true);
    } catch (err) {
      setMessage({ text: err.message, severity: 'error' });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete() {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      const res = await branchFetch(user, `/api/hq/biometrics?id=${deleteTarget.user_id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete HQ user');
      setMessage({ text: `Deleted HQ user ${deleteTarget.full_name}.`, severity: 'success' });
      setDeleteTarget(null);
      await loadUsers(true);
    } catch (err) {
      setMessage({ text: err.message, severity: 'error' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-5 md:p-6 space-y-5">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0f172a] text-white text-xs font-bold shadow-sm">
              <Users className="w-3.5 h-3.5 text-indigo-300" />
              {users.length} HQ {users.length === 1 ? 'User' : 'Users'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-xs font-bold">
              <UserCheck className="w-3.5 h-3.5" />
              {activeCount} Active
            </span>
            {inactiveCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold">
                {inactiveCount} Inactive
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadUsers(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm hover:brightness-105 transition-all cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add HQ User
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Head Office user by name or email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 transition-all"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by HQ role"
            className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-indigo-400"
          >
            <option value="ALL">All HQ Roles</option>
            <option value="HQ_SUPER_ADMIN">HQ Super Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-indigo-400"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        {message.text && (
          <Alert
            severity={message.severity}
            sx={{ borderRadius: 2.5 }}
            onClose={() => setMessage({ text: '', severity: 'info' })}
          >
            {message.text}
          </Alert>
        )}

        {/* HQ Users Table */}
        <div className="rounded-2xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
                <th className="py-3.5 px-4">HQ User</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Last Sign In</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <CircularProgress size={28} sx={{ color: HQ_BRAND.primary }} />
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm font-semibold text-slate-500">
                    No Head Office users match your filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = Number(user?.user_id) === Number(u.user_id);
                  const isOnly = users.length <= 1;
                  const initial = (u.full_name || u.email || 'H').trim().charAt(0).toUpperCase();

                  return (
                    <tr
                      key={u.user_id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isSelf ? 'bg-indigo-50/25' : 'bg-white'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-extrabold shrink-0 shadow-sm"
                            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
                          >
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-bold text-slate-900 truncate">{u.full_name}</p>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-extrabold">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-[11px] font-extrabold">
                          <Shield className="w-3 h-3" />
                          {u.role?.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <Tooltip title={isSelf ? 'Cannot deactivate your own account' : 'Toggle active status'}>
                            <span>
                              <Switch
                                size="small"
                                checked={u.status === 'ACTIVE'}
                                disabled={isSelf || togglingId === u.user_id}
                                onChange={() => handleToggleStatus(u)}
                                color="success"
                              />
                            </span>
                          </Tooltip>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              u.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {u.status || 'ACTIVE'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="text-xs font-medium text-slate-500">
                          {formatDate(u.last_logged_in)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => openResetPassword(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-xs font-bold text-indigo-700 transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Password
                          </button>

                          <Tooltip
                            title={
                              isSelf
                                ? 'Cannot delete your own account'
                                : isOnly
                                  ? 'Cannot delete the last HQ account'
                                  : 'Delete HQ user'
                            }
                          >
                            <span>
                              <button
                                type="button"
                                disabled={isSelf || isOnly}
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          </Tooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit HQ User Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => !saving && setDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '1.25rem',
            overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(15,23,42,0.18)',
          },
        }}
      >
        <div
          className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4"
          style={{ background: HQ_GRADIENTS.welcome }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              {editingUser ? <Pencil className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight leading-tight">
                {editingUser ? 'Edit Head Office User' : 'Add Head Office User'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {editingUser
                  ? 'Update HQ administrator name, email, role, status, or password.'
                  : 'Create a dedicated Head Office administrator account (no branch assignment).'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => setDialogOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="p-6 space-y-4 bg-white">
            {formError && (
              <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setFormError('')}>
                {formError}
              </Alert>
            )}

            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  placeholder="e.g. Bilal Hassan"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal transition-all"
                />
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="admin@itefaqbuilders.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none pl-10 pr-4 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal transition-all"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                {editingUser ? 'New Password (optional)' : (
                  <>Password <span className="text-rose-500">*</span></>
                )}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!editingUser}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder={editingUser ? 'Leave blank to keep current password' : 'Minimum 6 characters'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none pl-10 pr-20 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal transition-all"
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <Tooltip title="Generate strong password">
                    <button
                      type="button"
                      onClick={() => {
                        setForm((f) => ({ ...f, password: generatePassword(10) }));
                        setShowPassword(true);
                      }}
                      className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                  </Tooltip>
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Role & Status — Clean 2-Column Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  HQ Role
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                  className="w-full h-[42px] rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none px-3.5 text-sm font-semibold text-slate-900 transition-all cursor-pointer"
                >
                  <option value="HQ_SUPER_ADMIN">HQ Super Admin</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Account Status
                </label>
                <select
                  value={form.status}
                  disabled={editingUser && Number(editingUser.user_id) === Number(user?.user_id)}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full h-[42px] rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none px-3.5 text-sm font-semibold text-slate-900 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => setDialogOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-[0_6px_18px_rgba(79,70,229,0.3)] hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
            >
              {saving ? (
                <CircularProgress size={15} color="inherit" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {editingUser ? 'Save Changes' : 'Create HQ User'}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Quick Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '1.25rem',
            overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(15,23,42,0.18)',
          },
        }}
      >
        <div
          className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3"
          style={{ background: HQ_GRADIENTS.welcome }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                Reset HQ Password
              </h3>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {resetTarget?.full_name} · {resetTarget?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={resetting}
            onClick={() => setResetTarget(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleResetPasswordSubmit}>
          <div className="p-6 bg-white space-y-3">
            {resetError && (
              <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setResetError('')}>
                {resetError}
              </Alert>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showResetPw ? 'text' : 'password'}
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none pl-10 pr-20 py-2.5 text-sm font-semibold text-slate-900 transition-all"
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <Tooltip title="Generate password">
                    <button
                      type="button"
                      onClick={() => {
                        setResetPassword(generatePassword(10));
                        setShowResetPw(true);
                      }}
                      className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>
                  </Tooltip>
                  <button
                    type="button"
                    onClick={() => setShowResetPw((s) => !s)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">Minimum 6 characters long</p>
            </div>
          </div>

          <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={resetting}
              onClick={() => setResetTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm hover:brightness-105 cursor-pointer disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
            >
              {resetting ? <CircularProgress size={15} color="inherit" /> : <CheckCircle2 className="w-4 h-4" />}
              {resetting ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '1.25rem',
            overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(15,23,42,0.18)',
          },
        }}
      >
        <div className="p-6 bg-white space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Delete HQ User?</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Remove <strong className="text-slate-800">{deleteTarget?.full_name}</strong> ({deleteTarget?.email}) from Head Office? This action cannot be undone.
            </p>
          </div>
        </div>
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
          >
            {deleting ? <CircularProgress size={15} color="inherit" /> : 'Delete User'}
          </button>
        </div>
      </Dialog>
    </>
  );
}
