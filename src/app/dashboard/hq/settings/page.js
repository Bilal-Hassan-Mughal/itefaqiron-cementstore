'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
} from '@mui/material';
import {
  AtSign,
  Building2,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  Globe,
  Key,
  Layers,
  Lock,
  Mail,
  Settings,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useHqSession } from '../components/use-hq-session';
import { branchFetch } from '@/lib/branch-client';
import { HQ_ROLES } from '@/lib/branch-roles';
import { HQ_BRAND, HQ_GRADIENTS, HQ_UI } from '@/lib/brand-theme';
import HqBiometricPanel from '@/components/HqBiometricPanel';
import HqDataDownloadPanel from '../components/hq-data-download-panel';
import HqUsersSettingsPanel from '../components/hq-users-settings-panel';

const TABS = [
  { id: 'profile', label: 'Account Profile', icon: ShieldCheck },
  { id: 'users', label: 'HQ Users', icon: Users, badgeKey: 'hqUsers' },
  { id: 'password', label: 'Update Password', icon: Key },
  { id: 'isolation', label: 'System Isolation', icon: Layers },
  { id: 'download', label: 'Data Download', icon: Database, badgeKey: 'tables' },
  { id: 'biometrics', label: 'Biometric & PIN', icon: Fingerprint, badgeKey: 'hqUsers' },
];

export default function HqSettingsPage() {
  return (
    <Suspense
      fallback={
        <Box sx={{ py: 10, textAlign: 'center' }}>
          <CircularProgress sx={{ color: HQ_BRAND.primary }} />
        </Box>
      }
    >
      <HqSettingsContent />
    </Suspense>
  );
}

function HqSettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, ready } = useHqSession();

  const initialTab = TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'profile';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Live tab badge counts & real branches for System Isolation
  const [badgeCounts, setBadgeCounts] = useState({ tables: null, hqUsers: null });
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(true);

  const handleHqUserCountChange = useCallback((count) => {
    setBadgeCounts((prev) => (prev.hqUsers === count ? prev : { ...prev, hqUsers: count }));
  }, []);

  // Copy states
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Password update form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  // Formatted session date
  const [sessionDate, setSessionDate] = useState('');

  useEffect(() => {
    setSessionDate(
      new Date().toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    );
  }, []);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param && TABS.some((t) => t.id === param)) {
      setActiveTab(param);
    }
  }, [searchParams]);

  // Fetch live badge counts (HQ users, DB tables) and real branches
  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;

    (async () => {
      setBranchesLoading(true);
      try {
        const [bioRes, exportRes, branchesRes] = await Promise.all([
          branchFetch(user, '/api/hq/biometrics').catch(() => null),
          branchFetch(user, '/api/hq/data-export?preview=true&format=sql').catch(() => null),
          branchFetch(user, '/api/branches/stats').catch(() => null),
        ]);

        let hqCount = null;
        if (bioRes?.ok) {
          const bioData = await bioRes.json();
          const hqOnly = (Array.isArray(bioData.users) ? bioData.users : []).filter(
            (u) => (u.branch_id == null || u.branch_id === '') && HQ_ROLES.has(u.role)
          );
          hqCount = hqOnly.length;
        }

        let tableCount = null;
        if (exportRes?.ok) {
          const expData = await exportRes.json();
          if (typeof expData.tableCount === 'number') tableCount = expData.tableCount;
        }

        let loadedBranches = [];
        if (branchesRes?.ok) {
          const bData = await branchesRes.json();
          loadedBranches = Array.isArray(bData.branches) ? bData.branches : [];
        }

        if (!cancelled) {
          setBadgeCounts({ tables: tableCount, hqUsers: hqCount });
          setBranches(loadedBranches);
        }
      } catch {
        /* ignore fetch errors */
      } finally {
        if (!cancelled) setBranchesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    router.replace(
      tabId === 'profile' ? '/dashboard/hq/settings' : `/dashboard/hq/settings?tab=${tabId}`,
      { scroll: false }
    );
  };

  const handleCopyEmail = () => {
    if (!user?.email || typeof navigator === 'undefined') return;
    navigator.clipboard.writeText(user.email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2500);
  };

  const branchPortalUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '/';

  const handleCopyBranchPortalUrl = () => {
    if (typeof navigator === 'undefined') return;
    navigator.clipboard.writeText(branchPortalUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!user) return;

    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword.trim()) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (!newPassword.trim()) {
      setPasswordError('Please enter a new password.');
      return;
    }
    if (newPassword.trim().length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setPasswordError('New password and confirm password do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await branchFetch(user, '/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword.trim(),
          new_password: newPassword.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password');

      setPasswordSuccess('HQ Administrator password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  // Password strength calculation (real-time)
  const pwChecks = {
    minLen: newPassword.length >= 6,
    mixedCase: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    numOrSym: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword),
    matches: newPassword.length > 0 && newPassword === confirmPassword,
  };
  const pwPassedCount = Object.values(pwChecks).filter(Boolean).length;
  const pwScore = newPassword.length === 0 ? 0 : Math.round((pwPassedCount / 4) * 100);
  const pwStrengthMeta =
    newPassword.length === 0
      ? { label: 'Not entered', color: '#94a3b8', barColor: '#cbd5e1', ringColor: '#6366f1' }
      : pwPassedCount <= 1
        ? { label: 'Weak', color: '#ef4444', barColor: '#ef4444', ringColor: '#ef4444' }
        : pwPassedCount === 2
          ? { label: 'Fair', color: '#f59e0b', barColor: '#f59e0b', ringColor: '#f59e0b' }
          : pwPassedCount === 3
            ? { label: 'Good', color: '#6366f1', barColor: '#6366f1', ringColor: '#818cf8' }
            : { label: 'Strong', color: '#10b981', barColor: '#10b981', ringColor: '#34d399' };

  if (!ready || !user) return null;

  const displayName = user.full_name || 'HQ Super Admin';
  const roleLabel = (user.role || 'HQ_SUPER_ADMIN').replace(/_/g, ' ');
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'H';

  return (
    <div className={`${HQ_UI.pageWrap} space-y-5`}>
      {/* Top Unified Header + Pill Tabs Card */}
      <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.05)] p-5 md:p-6 space-y-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg md:text-xl font-extrabold text-slate-900 tracking-tight leading-tight">
                HQ Settings &amp; Security
              </h1>
              <p className="text-xs md:text-sm text-slate-500 mt-0.5">
                Manage Head Office security credentials, multi-tenant access, backups, and biometric controls
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Active HQ Session
          </div>
        </div>

        {/* Segmented Pill Tabs */}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60"
          role="tablist"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = tab.badgeKey ? badgeCounts[tab.badgeKey] : null;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectTab(tab.id)}
                className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs md:text-[13px] font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white text-indigo-700 shadow-[0_2px_8px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-500'}`}
                  strokeWidth={2}
                />
                <span className="truncate">{tab.label}</span>
                {count != null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Account Profile */}
      {activeTab === 'profile' && (
        <div className="space-y-5">
          {/* Hero Profile Banner */}
          <div
            className="rounded-[1.25rem] border border-indigo-200/70 shadow-[0_4px_24px_rgba(79,70,229,0.08)] p-5 md:p-6 flex flex-wrap items-center justify-between gap-4"
            style={{
              background:
                'linear-gradient(120deg, #e0e7ff 0%, #ede9fe 48%, #f3e8ff 78%, #eef2ff 100%)',
            }}
          >
            <div className="flex items-center gap-4 min-w-0">
              {/* Avatar with green online dot */}
              <div className="relative shrink-0">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white text-2xl font-extrabold shadow-lg ring-[3px] ring-white"
                  style={{
                    background: 'linear-gradient(135deg, #6366f1 0%, #7c3aed 100%)',
                  }}
                >
                  {avatarInitial}
                </div>
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                    {displayName}
                  </h2>
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide text-white shadow-sm"
                    style={{
                      background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                    }}
                  >
                    <Crown className="w-3 h-3" strokeWidth={2.5} />
                    {roleLabel}
                  </span>
                </div>
                <p className="inline-flex items-center gap-1.5 text-sm text-slate-600 font-medium mt-1">
                  <Mail className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 border border-emerald-200/80 shadow-sm text-emerald-700 text-xs font-bold shrink-0">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Verified Active HQ Session
            </div>
          </div>

          {/* Two-Column Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-stretch">
            {/* Left: Identity & Session Credentials */}
            <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-5 md:p-6 flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                    Identity &amp; Session Credentials
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Verified Head Office authority details for the current session
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 text-[11px] font-bold border border-indigo-100">
                  Read-Only Session
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                {/* Administrator Name */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col justify-between hover:border-indigo-200 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Administrator Name
                    </p>
                    <p className="text-base font-extrabold text-slate-900 mt-1">
                      {displayName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Primary Head Office Controller
                    </p>
                  </div>
                </div>

                {/* Email Address */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col justify-between hover:border-indigo-200 transition-colors">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                      <AtSign className="w-4 h-4" />
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-xs font-bold text-slate-700 hover:text-indigo-700 transition-colors cursor-pointer"
                    >
                      {copiedEmail ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Email Address
                    </p>
                    <p className="text-base font-extrabold text-slate-900 mt-1 break-all">
                      {user.email}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Verified HQ Login Identity
                    </p>
                  </div>
                </div>

                {/* System Role */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col justify-between hover:border-indigo-200 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                    <Crown className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Authority Level
                    </p>
                    <p className="text-base font-extrabold text-slate-900 mt-1">
                      {roleLabel}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Head Office Administrative Access
                    </p>
                  </div>
                </div>

                {/* Security Status */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col justify-between hover:border-emerald-200 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Security Status
                    </p>
                    <p className="text-base font-extrabold text-emerald-700 mt-1">
                      Verified Active
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Authenticated HQ Session Token
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Quick Security Actions (Dark Executive Card) */}
            <div
              className="rounded-[1.25rem] p-5 md:p-6 text-white shadow-[0_10px_30px_rgba(30,27,75,0.25)] flex flex-col justify-between"
              style={{
                background:
                  'linear-gradient(155deg, #1e1b4b 0%, #2d256e 52%, #1e1b4b 100%)',
              }}
            >
              <div>
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-white leading-tight">
                      Quick Security Actions
                    </h3>
                    <p className="text-xs text-indigo-200/80 mt-0.5">
                      Direct Head Office shortcuts
                    </p>
                  </div>
                </div>

                {/* Session Summary Box */}
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 space-y-3 mb-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-indigo-200/75 font-medium">Portal</span>
                    <span className="font-bold text-white">Head Office Portal</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-indigo-200/75 font-medium">Session Date</span>
                    <span className="font-bold text-white">{sessionDate || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-indigo-200/75 font-medium">Access Scope</span>
                    <span className="font-bold text-amber-400">
                      {branchesLoading
                        ? 'Multi-Branch Scope'
                        : `${branches.filter((b) => b.status === 'ACTIVE').length} Active / ${branches.length} Branches`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                {[
                  { id: 'users', label: 'Manage HQ Users', icon: Users },
                  { id: 'password', label: 'Change HQ Password', icon: Key },
                  { id: 'biometrics', label: 'Manage Biometrics & PIN', icon: Fingerprint },
                  { id: 'download', label: 'Download Database Backup', icon: Database },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-xs font-bold text-white transition-all cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-indigo-300" />
                        {item.label}
                      </span>
                      <ChevronRight className="w-4 h-4 text-indigo-300" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HQ Users Management (Head Office users only) */}
      {activeTab === 'users' && (
        <HqUsersSettingsPanel user={user} onCountChange={handleHqUserCountChange} />
      )}

      {/* TAB 3: Update Password */}
      {activeTab === 'password' && (
        <div className="max-w-5xl mx-auto bg-white rounded-[1.5rem] border border-slate-200/80 shadow-[0_8px_32px_rgba(15,23,42,0.06)] overflow-hidden grid grid-cols-1 lg:grid-cols-[1.25fr_1fr]">
          {/* Left: Update HQ Password Form */}
          <div className="p-6 md:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5 pb-5 mb-6 border-b border-slate-100">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                    Update HQ Password
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Change your Head Office administrator account password
                  </p>
                </div>
              </div>

              {passwordError && (
                <Alert
                  severity="error"
                  sx={{ mb: 2.5, borderRadius: 2 }}
                  onClose={() => setPasswordError('')}
                >
                  {passwordError}
                </Alert>
              )}
              {passwordSuccess && (
                <Alert
                  severity="success"
                  sx={{ mb: 2.5, borderRadius: 2 }}
                  onClose={() => setPasswordSuccess('')}
                >
                  {passwordSuccess}
                </Alert>
              )}

              <form onSubmit={handleUpdatePassword} className="space-y-5">
                {/* Current Password */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Current Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrent ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter your current HQ password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none px-4 py-3 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle current password visibility"
                    >
                      {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* New Password + Strength Meter */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    New Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNew ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Create a strong new password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none px-4 py-3 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle new password visibility"
                    >
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* 4-bar Strength Meter */}
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
                      <span className="text-slate-500">Strength meter</span>
                      <span style={{ color: pwStrengthMeta.color }}>{pwStrengthMeta.label}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className="h-1.5 rounded-full transition-all duration-300"
                          style={{
                            backgroundColor:
                              newPassword.length > 0 && pwPassedCount >= step
                                ? pwStrengthMeta.barColor
                                : '#e2e8f0',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Confirm New Password */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Confirm New Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none px-4 py-3 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl text-sm font-bold text-white shadow-[0_8px_22px_rgba(79,70,229,0.32)] hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                  }}
                >
                  {savingPassword ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Update Password Now
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Right: Security Posture Dark Panel */}
          <div
            className="p-6 md:p-8 text-white flex flex-col justify-between gap-6"
            style={{
              background: 'linear-gradient(160deg, #1b1749 0%, #2b226b 55%, #1e1b52 100%)',
            }}
          >
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-indigo-300">
                Security Posture
              </p>
              <h3 className="text-lg font-extrabold text-white mt-1">
                Real-Time Strength Score
              </h3>

              {/* Radial Score Ring + Copy */}
              <div className="flex items-center gap-4 my-6">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center shrink-0 p-[5px] transition-all duration-300"
                  style={{
                    background: `conic-gradient(${pwStrengthMeta.ringColor} ${pwScore * 3.6}deg, rgba(255,255,255,0.12) 0deg)`,
                  }}
                >
                  <div className="w-full h-full rounded-full bg-[#221c58] flex flex-col items-center justify-center">
                    <span className="text-lg font-extrabold leading-none tabular-nums">
                      {pwScore}%
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300 mt-0.5">
                      Score
                    </span>
                  </div>
                </div>
                <p className="text-xs text-indigo-200/85 leading-relaxed">
                  Type a new password to evaluate entropy and verify compliance with Head Office security standards.
                </p>
              </div>

              {/* 4 Live Checklist Pills */}
              <div className="space-y-2.5">
                {[
                  {
                    ok: pwChecks.minLen,
                    label: 'Minimum 6 characters long',
                    required: true,
                  },
                  {
                    ok: pwChecks.mixedCase,
                    label: 'Uppercase & lowercase letters',
                  },
                  {
                    ok: pwChecks.numOrSym,
                    label: 'Includes a number or symbol',
                  },
                  {
                    ok: pwChecks.matches,
                    label: 'Confirmation password matches',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      item.ok
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                        : 'bg-white/[0.06] border-white/10 text-indigo-100/85'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-indigo-300/50 shrink-0" />
                    )}
                    <span>
                      {item.label}{' '}
                      {item.required && !item.ok && (
                        <span className="text-amber-400 font-bold">(required)</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Security Note */}
            <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-indigo-200/85 leading-relaxed">
                Rotate Head Office Super Admin credentials every 90 days and avoid reusing branch staff passwords.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: System Isolation */}
      {activeTab === 'isolation' && (
        <div className="space-y-5">
          {/* Top Branch Access Endpoint Bar */}
          <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-indigo-600">
                  Branch Access Endpoint
                </p>
                <h2 className="text-base md:text-lg font-extrabold text-slate-900 tracking-tight">
                  Branch Login Portal URL
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0f172a] text-white font-mono text-xs font-semibold shadow-inner">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span>{branchPortalUrl}</span>
              </div>

              <button
                type="button"
                onClick={handleCopyBranchPortalUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm hover:brightness-105 transition-all cursor-pointer"
                style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
              >
                {copiedUrl ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Link
                  </>
                )}
              </button>

              <a
                href={branchPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Portal
              </a>
            </div>
          </div>

          {/* Multi-Tenant Architecture & Data Isolation */}
          <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                  Multi-Tenant Architecture &amp; Data Isolation
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Each store branch maintains distinct data isolation (Logical or Physical tables). Branch staff sign in via the main landing page Branch tab using their Branch Code.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
                Tenant Isolated
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[260px_64px_1fr] items-center gap-4">
              {/* Head Office Core Card */}
              <div
                className="rounded-2xl p-5 text-white shadow-[0_10px_28px_rgba(30,27,75,0.22)] flex flex-col justify-between min-h-[196px]"
                style={{
                  background: 'linear-gradient(155deg, #1b1749 0%, #2d256e 55%, #231d5e 100%)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-amber-400" />
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-amber-400 text-[#1e1b4b] text-[10px] font-extrabold uppercase tracking-wider">
                    HQ Core
                  </span>
                </div>

                <div className="my-4">
                  <h4 className="text-lg font-extrabold text-white leading-tight">Head Office</h4>
                  <p className="text-xs text-indigo-200/80 mt-0.5">HQ Portal &amp; Master Control</p>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {branchesLoading
                      ? 'Cross-Branch Oversight'
                      : `${branches.length} Connected ${branches.length === 1 ? 'Branch' : 'Branches'}`}
                  </span>
                </div>
              </div>

              {/* Horizontal Connector */}
              <div className="hidden xl:flex items-center justify-center">
                <div className="w-full h-[2px] bg-gradient-to-r from-indigo-400 to-emerald-400 relative">
                  <span className="absolute -right-1 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
                </div>
              </div>

              {/* Real Live Branch Isolation Cards */}
              {branchesLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl p-4 border border-slate-200/80 bg-slate-50/50 min-h-[168px] animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {branches.map((b, idx) => {
                    const isActive = b.status === 'ACTIVE';
                    const mode = b.isolation_mode || 'SHARED';
                    const modeSub =
                      mode === 'DEDICATED'
                        ? `Dedicated DB${b.db_name ? ` · ${b.db_name}` : ''}`
                        : mode === 'PREFIXED'
                          ? `Prefixed Tables (${b.table_prefix || b.branch_code?.toLowerCase()}_*)`
                          : 'Shared Isolated Tables';
                    const accent =
                      idx % 2 === 0
                        ? { iconBg: 'bg-indigo-50 text-indigo-600', codeColor: 'text-indigo-600' }
                        : { iconBg: 'bg-violet-50 text-violet-600', codeColor: 'text-violet-600' };

                    return (
                      <button
                        key={b.branch_id}
                        type="button"
                        onClick={() => router.push(`/dashboard/hq/branches/${b.branch_id}`)}
                        className="text-left rounded-2xl p-4 bg-slate-50/40 hover:bg-indigo-50/30 border border-slate-200/80 hover:border-indigo-300 transition-all flex flex-col justify-between min-h-[168px] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className={`w-9 h-9 rounded-xl ${accent.iconBg} flex items-center justify-center`}>
                            <Store className="w-4 h-4" />
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            <Lock className="w-2.5 h-2.5" />
                            {isActive ? 'Isolated' : b.status}
                          </span>
                        </div>

                        <div className="mb-3">
                          <h5 className="text-sm font-extrabold text-slate-900 truncate">
                            {b.branch_name}
                          </h5>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">{modeSub}</p>
                        </div>

                        <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200/80">
                          <span className={`font-mono text-[11px] font-bold ${accent.codeColor}`}>
                            Code: {b.branch_code}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {/* Scalable / Add New Branch Card */}
                  <button
                    type="button"
                    onClick={() => router.push('/dashboard/hq/branches?create=1')}
                    className="text-left rounded-2xl p-4 bg-slate-50/30 hover:bg-sky-50/40 border border-dashed border-slate-300 hover:border-sky-400 transition-all flex flex-col justify-between min-h-[168px] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                        <Layers className="w-4 h-4" />
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold bg-sky-50 text-sky-700 border-sky-200/80">
                        <Lock className="w-2.5 h-2.5" />
                        Scalable
                      </span>
                    </div>

                    <div className="mb-3">
                      <h5 className="text-sm font-extrabold text-slate-900">Add New Branch</h5>
                      <p className="text-xs text-slate-500 mt-0.5">Logical / Physical Tables</p>
                    </div>

                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200/80">
                      <span className="font-mono text-[11px] font-bold text-sky-600">
                        Auto-Provisioned
                      </span>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Bottom 3-Step Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                num: '1',
                badgeBg: 'bg-indigo-600',
                title: 'Visit Portal',
                body: (
                  <>
                    Open <strong className="text-slate-800">{branchPortalUrl}</strong> from any branch workstation.
                  </>
                ),
              },
              {
                num: '2',
                badgeBg: 'bg-violet-600',
                title: 'Select Branch Tab',
                body: (
                  <>
                    Switch to the <strong className="text-slate-800">Branch</strong> tab on the main landing page login screen.
                  </>
                ),
              },
              {
                num: '3',
                badgeBg: 'bg-emerald-600',
                title: 'Enter Branch Code',
                body: (
                  <>
                    Sign in using the unique <strong className="text-slate-800">Branch Code</strong> and staff credentials.
                  </>
                ),
              },
            ].map((step) => (
              <div
                key={step.num}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] p-4 flex items-start gap-3.5"
              >
                <div
                  className={`w-8 h-8 rounded-xl ${step.badgeBg} text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm`}
                >
                  {step.num}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-extrabold text-slate-900">{step.title}</h4>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Data Download */}
      {activeTab === 'download' && <HqDataDownloadPanel user={user} />}

      {/* TAB 5: Biometric & PIN (HQ-only users) */}
      {activeTab === 'biometrics' && (
        <HqBiometricPanel user={user} onCountChange={handleHqUserCountChange} />
      )}
    </div>
  );
}
