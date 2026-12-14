'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Tooltip,
  Typography,
} from '@mui/material';
import { Backspace as BackspaceIcon } from '@mui/icons-material';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { branchFetch } from '@/lib/branch-client';
import { HQ_ROLES } from '@/lib/branch-roles';
import { HQ_BRAND } from '@/lib/brand-theme';

const FingerprintEnrollmentScanner = dynamic(
  () => import('@/components/FingerprintEnrollmentScanner'),
  {
    ssr: false,
    loading: () => (
      <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={28} sx={{ color: HQ_BRAND.primary }} />
      </Box>
    ),
  }
);

export default function HqBiometricPanel({ user, onCountChange }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState({ text: '', severity: 'info' });

  // PIN dialog
  const [pinUserId, setPinUserId] = useState(null);
  const [pinDigits, setPinDigits] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinStep, setPinStep] = useState('enter');
  const [pinError, setPinError] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  // Fingerprint dialog
  const [fpUserId, setFpUserId] = useState(null);
  const [fpSamples, setFpSamples] = useState([]);
  const [fpError, setFpError] = useState('');
  const [fpLoading, setFpLoading] = useState(false);

  const onCountChangeRef = useRef(onCountChange);
  useEffect(() => {
    onCountChangeRef.current = onCountChange;
  }, [onCountChange]);

  const fetchAccounts = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await branchFetch(user, '/api/hq/biometrics');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load HQ accounts');

        const hqOnly = (Array.isArray(data.users) ? data.users : []).filter(
          (u) => (u.branch_id == null || u.branch_id === '') && HQ_ROLES.has(u.role)
        );
        setAccounts(hqOnly);
        onCountChangeRef.current?.(hqOnly.length);
      } catch (err) {
        setMessage({ text: err.message || 'Failed to load accounts', severity: 'error' });
        setAccounts([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    fetchAccounts(false);
  }, [fetchAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (u) =>
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q)
    );
  }, [accounts, search]);

  const pinUserObj = accounts.find((u) => u.user_id === pinUserId);
  const fpUserObj = accounts.find((u) => u.user_id === fpUserId);
  const activePin = pinStep === 'enter' ? pinDigits : pinConfirm;

  // --- PIN handlers ---
  function cancelPinSetup() {
    setPinUserId(null);
    setPinDigits('');
    setPinConfirm('');
    setPinStep('enter');
    setPinError('');
  }

  function handlePinDigit(digit) {
    if (pinStep === 'enter' && pinDigits.length < 6) setPinDigits((p) => p + digit);
    else if (pinStep === 'confirm' && pinConfirm.length < 6) setPinConfirm((p) => p + digit);
  }

  function handlePinBack() {
    if (pinStep === 'enter') setPinDigits((p) => p.slice(0, -1));
    else setPinConfirm((p) => p.slice(0, -1));
  }

  async function handlePinNext() {
    if (pinStep === 'enter') {
      if (pinDigits.length !== 6) {
        setPinError('Enter all 6 digits.');
        return;
      }
      setPinError('');
      setPinConfirm('');
      setPinStep('confirm');
      return;
    }

    if (pinConfirm.length !== 6) {
      setPinError('Confirm all 6 digits.');
      return;
    }

    if (pinDigits !== pinConfirm) {
      setPinError('PINs do not match. Try again.');
      setPinDigits('');
      setPinConfirm('');
      setPinStep('enter');
      return;
    }

    setPinLoading(true);
    setPinError('');
    try {
      const res = await branchFetch(user, '/api/hq/biometrics/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: pinUserId, pin: pinDigits }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to set PIN');
      setMessage({ text: 'HQ PIN saved successfully.', severity: 'success' });
      await fetchAccounts(true);
      cancelPinSetup();
    } catch (err) {
      setPinError(err.message || 'Failed to set PIN');
    } finally {
      setPinLoading(false);
    }
  }

  async function removePin(userId) {
    if (!confirm('Remove PIN for this HQ account?')) return;
    try {
      const res = await branchFetch(user, '/api/hq/biometrics/pin', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove PIN');
      }
      setMessage({ text: 'PIN removed.', severity: 'success' });
      await fetchAccounts(true);
    } catch (err) {
      setMessage({ text: err.message || 'Failed to remove PIN', severity: 'error' });
    }
  }

  // --- Fingerprint handlers ---
  function cancelFingerprintSetup() {
    setFpUserId(null);
    setFpSamples([]);
    setFpError('');
    setFpLoading(false);
  }

  async function submitFingerprintEnrollment() {
    if (fpSamples.length < 2) {
      setFpError('Need at least 2 good scans.');
      return;
    }
    if (!fpUserId) return;

    setFpLoading(true);
    setFpError('');
    try {
      const res = await fetch('/api/fingerprint/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: fpUserId,
          finger: 'right-index',
          format: 'PngImage',
          templates: fpSamples.map((s) => s.template),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Enrollment failed');

      if (user?.user_id === fpUserId) {
        const stored = JSON.parse(localStorage.getItem('user') || '{}');
        stored.fingerprint_enrolled = true;
        localStorage.setItem('user', JSON.stringify(stored));
      }

      setMessage({ text: 'Fingerprint enrolled successfully.', severity: 'success' });
      await fetchAccounts(true);
      cancelFingerprintSetup();
    } catch (err) {
      setFpError(err.message || 'Enrollment failed');
    } finally {
      setFpLoading(false);
    }
  }

  async function removeFingerprint(userId) {
    if (!confirm('Remove fingerprint for this HQ account?')) return;
    try {
      const res = await fetch('/api/fingerprint/enroll', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove fingerprint');
      }
      if (user?.user_id === userId) {
        const stored = JSON.parse(localStorage.getItem('user') || '{}');
        stored.fingerprint_enrolled = false;
        localStorage.setItem('user', JSON.stringify(stored));
      }
      setMessage({ text: 'Fingerprint removed.', severity: 'success' });
      await fetchAccounts(true);
    } catch (err) {
      setMessage({ text: err.message || 'Failed to remove fingerprint', severity: 'error' });
    }
  }

  const withPin = accounts.filter((a) => a.has_pin).length;
  const withFp = accounts.filter((a) => a.fingerprint_enrolled).length;

  return (
    <>
      <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-5 md:p-6 space-y-5">
        {/* Top Toolbar: Summary Pills + Search + Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0f172a] text-white text-xs font-bold shadow-sm">
              <Shield className="w-3.5 h-3.5 text-indigo-300" />
              {accounts.length} HQ {accounts.length === 1 ? 'account' : 'accounts'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-xs font-bold">
              <KeyRound className="w-3.5 h-3.5" />
              {withPin} with PIN
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200/70 text-rose-700 text-xs font-bold">
              <Fingerprint className="w-3.5 h-3.5" />
              {withFp} with fingerprint
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search HQ account..."
                className="w-52 sm:w-60 pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 transition-all"
              />
            </div>

            <button
              type="button"
              onClick={() => fetchAccounts(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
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

        {/* Soft Sky-Blue Hardware Info Callout */}
        <div className="rounded-xl bg-sky-50/80 border border-sky-200/70 px-4 py-3 flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 ring-4 ring-sky-200/80 shrink-0" />
          <p className="text-xs text-slate-700 leading-relaxed">
            Use a <strong className="text-slate-900">DigitalPersona U.are.U 4500</strong> reader on this PC with the{' '}
            <strong className="text-slate-900">HID Authentication Device Client</strong> running. After enrollment, HQ staff can sign in with{' '}
            <strong className="text-slate-900">Fingerprint</strong> on the Head Office login tab.
          </p>
        </div>

        {/* HQ Accounts Table */}
        <div className="rounded-2xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
                <th className="py-3.5 px-4">HQ Account</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">PIN</th>
                <th className="py-3.5 px-4">Fingerprint</th>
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
              ) : filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm font-semibold text-slate-500">
                    {search ? `No Head Office accounts matching "${search}"` : 'No Head Office accounts found.'}
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((u) => {
                  const isSelf = Number(user?.user_id) === Number(u.user_id);
                  const initial = (u.full_name || u.email || 'H').trim().charAt(0).toUpperCase();

                  return (
                    <tr
                      key={u.user_id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isSelf ? 'bg-indigo-50/25' : 'bg-white'
                      }`}
                    >
                      {/* HQ Account */}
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

                      {/* Role */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-extrabold tracking-wide">
                          {u.role?.replace(/_/g, ' ')}
                        </span>
                      </td>

                      {/* PIN */}
                      <td className="py-3.5 px-4">
                        {u.has_pin ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Configured
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
                            <Lock className="w-3 h-3" />
                            Not set
                          </span>
                        )}
                      </td>

                      {/* Fingerprint */}
                      <td className="py-3.5 px-4">
                        {u.fingerprint_enrolled ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-bold">
                            <Fingerprint className="w-3.5 h-3.5" />
                            Enrolled
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
                            Not enrolled
                          </span>
                        )}
                      </td>

                      {/* Actions (PIN & Fingerprint only) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPinUserId(u.user_id);
                              setPinStep('enter');
                              setPinDigits('');
                              setPinConfirm('');
                              setPinError('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-xs font-bold text-indigo-700 transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            {u.has_pin ? 'Change PIN' : 'Set PIN'}
                          </button>
                          {u.has_pin && (
                            <Tooltip title="Remove PIN">
                              <button
                                type="button"
                                onClick={() => removePin(u.user_id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setFpUserId(u.user_id);
                              setFpSamples([]);
                              setFpError('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-200 bg-white hover:bg-violet-50 text-xs font-bold text-violet-700 transition-colors cursor-pointer"
                          >
                            <Fingerprint className="w-3.5 h-3.5" />
                            {u.fingerprint_enrolled ? 'Re-enroll' : 'Enroll FP'}
                          </button>
                          {u.fingerprint_enrolled && (
                            <Tooltip title="Remove fingerprint">
                              <button
                                type="button"
                                onClick={() => removeFingerprint(u.user_id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          )}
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

      {/* PIN dialog */}
      <Dialog open={!!pinUserId} onClose={cancelPinSetup} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle component="div" sx={{ textAlign: 'center', pt: 3 }}>
          <Typography variant="h6" component="div" fontWeight={800}>
            {pinStep === 'enter' ? 'Set 6-Digit PIN' : 'Confirm PIN'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {pinUserObj?.full_name}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'center', my: 2 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Box
                key={i}
                sx={{
                  width: 40,
                  height: 48,
                  borderRadius: 2,
                  border: '2px solid',
                  borderColor: i < activePin.length ? '#4338ca' : '#cbd5e1',
                  bgcolor: i < activePin.length ? '#eef2ff' : '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#4338ca',
                  fontWeight: 800,
                }}
              >
                {i < activePin.length ? '●' : ''}
              </Box>
            ))}
          </Box>
          {pinError && <Alert severity="error" sx={{ mb: 1 }}>{pinError}</Alert>}
          <Grid container spacing={1}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <Grid item xs={4} key={num}>
                <Button fullWidth variant="outlined" onClick={() => handlePinDigit(String(num))} sx={{ py: 1.2, fontWeight: 800 }}>
                  {num}
                </Button>
              </Grid>
            ))}
            <Grid item xs={4}>
              <Button fullWidth variant="outlined" onClick={handlePinBack} sx={{ py: 1.2 }}><BackspaceIcon /></Button>
            </Grid>
            <Grid item xs={4}>
              <Button fullWidth variant="outlined" onClick={() => handlePinDigit('0')} sx={{ py: 1.2, fontWeight: 800 }}>0</Button>
            </Grid>
            <Grid item xs={4}>
              <Button fullWidth variant="outlined" onClick={() => (pinStep === 'enter' ? setPinDigits('') : setPinConfirm(''))} sx={{ py: 1.2, fontSize: '0.75rem' }}>Clear</Button>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={cancelPinSetup}>Cancel</Button>
          <Button variant="contained" onClick={handlePinNext} disabled={pinLoading} sx={{ bgcolor: '#4338ca' }}>
            {pinLoading ? <CircularProgress size={20} color="inherit" /> : pinStep === 'enter' ? 'Next' : 'Save PIN'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Fingerprint dialog */}
      <Dialog open={!!fpUserId} onClose={cancelFingerprintSetup} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
        <DialogTitle component="div" sx={{ textAlign: 'center', pt: 3 }}>
          <Typography variant="h6" component="div" fontWeight={800}>Enroll HQ Fingerprint</Typography>
          <Typography variant="caption" color="text.secondary">{fpUserObj?.full_name}</Typography>
        </DialogTitle>
        <DialogContent>
          <FingerprintEnrollmentScanner
            onSample={(sample) => {
              setFpSamples((prev) => {
                const next = [...prev, sample];
                return next.length > 4 ? next.slice(-4) : next;
              });
            }}
          />
          <Typography variant="body2" align="center" sx={{ mt: 1, fontWeight: 700, color: '#4338ca' }}>
            {fpSamples.length} / 4 scans (minimum 2)
          </Typography>
          {fpError && <Alert severity="error" sx={{ mt: 2 }}>{fpError}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={cancelFingerprintSetup}>Cancel</Button>
          <Button
            variant="contained"
            onClick={submitFingerprintEnrollment}
            disabled={fpLoading || fpSamples.length < 2}
            sx={{ bgcolor: '#4338ca' }}
          >
            {fpLoading ? <CircularProgress size={20} color="inherit" /> : 'Save Fingerprint'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
