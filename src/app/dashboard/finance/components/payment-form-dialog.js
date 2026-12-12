'use client';

import { memo, useState, useEffect, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  InputAdornment,
  Stack,
  Alert,
  Autocomplete,
  Divider,
} from '@mui/material';
import {
  AccountBalance as AccountBalanceIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { Paper } from '@mui/material';

const BANK_PALETTES = [
  { bg: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)', soft: '#eff6ff', text: '#1d4ed8' },
  { bg: 'linear-gradient(135deg, #10b981 0%, #047857 100%)', soft: '#ecfdf5', text: '#047857' },
  { bg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)', soft: '#f5f3ff', text: '#6d28d9' },
  { bg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', soft: '#fffbeb', text: '#b45309' },
  { bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', soft: '#fdf2f8', text: '#be185d' },
  { bg: 'linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)', soft: '#f0fdfa', text: '#0f766e' },
];

function getBankPalette(name = '') {
  const n = String(name || '').toLowerCase();
  if (n.includes('jazz')) return { bg: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)', soft: '#fef2f2', text: '#b91c1c' };
  if (n.includes('easy')) return { bg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', soft: '#ecfdf5', text: '#047857' };
  if (n.includes('mcb')) return { bg: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)', soft: '#f0fdf4', text: '#15803d' };
  if (n.includes('meezan')) return { bg: 'linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)', soft: '#f5f3ff', text: '#5b21b6' };
  if (n.includes('hbl')) return { bg: 'linear-gradient(135deg, #0d9488 0%, #115e59 100%)', soft: '#f0fdfa', text: '#0f766e' };
  if (n.includes('ubl')) return { bg: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)', soft: '#eff6ff', text: '#1d4ed8' };
  if (n.includes('faysal')) return { bg: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)', soft: '#eef2ff', text: '#3730a3' };
  if (n.includes('flah') || n.includes('falah')) return { bg: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)', soft: '#fef2f2', text: '#991b1b' };
  let hash = 0;
  for (let i = 0; i < n.length; i += 1) hash = (hash * 31 + n.charCodeAt(i)) % BANK_PALETTES.length;
  return BANK_PALETTES[Math.abs(hash) % BANK_PALETTES.length];
}

function getCleanBankSubtext(phone) {
  const raw = String(phone || '').trim();
  if (!raw || raw.length < 4) return '';
  if (/^[xX\-_0.]+$/.test(raw) || /^(n\/a|none|null|na)$/i.test(raw)) return '';
  return raw;
}
import { buildFinancePaymentDescription, fmtAmt, numberToUrduWords } from '../payment-form-utils';

const EMPTY_FORM = {
  cash_amount: '',
  discount: '',
  bank_account: '',
  bank_amount: '',
  description: '',
};

function PaymentFormDialog({
  open,
  onClose,
  mode = 'RECEIVE',
  customer,
  currentBalance = 0,
  cashAccounts = [],
  bankAccounts = [],
  defaultCashAccountId = '',
  onSubmit,
  loading = false,
  ledgerSerial = 1,
  initialValues = null,
  editPaymentId = null,
  authOpen = false,
}) {
  const isReceive = mode === 'RECEIVE';
  const isEditing = Boolean(editPaymentId);
  const [form, setForm] = useState(EMPTY_FORM);
  const [descriptionTouched, setDescriptionTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDescriptionTouched(Boolean(initialValues?.description));
    if (initialValues) {
      setForm({
        ...EMPTY_FORM,
        cash_account: initialValues.cash_account || defaultCashAccountId || '',
        cash_amount: initialValues.cash_amount ?? '',
        bank_account: initialValues.bank_account ?? '',
        bank_amount: initialValues.bank_amount ?? '',
        discount: initialValues.discount ?? '',
        description: initialValues.description ?? '',
      });
      return;
    }
    setForm({
      ...EMPTY_FORM,
      cash_account: defaultCashAccountId || '',
      description: buildFinancePaymentDescription(
        mode,
        customer?.cus_name || '',
        '',
        '',
        '',
        bankAccounts,
        ''
      ),
    });
  }, [open, mode, customer?.cus_id, customer?.cus_name, defaultCashAccountId, initialValues, editPaymentId]);

  const totalPreview = useMemo(
    () =>
      parseFloat(form.cash_amount || 0) +
      parseFloat(form.bank_amount || 0) +
      parseFloat(form.discount || 0),
    [form.cash_amount, form.bank_amount, form.discount]
  );

  const balanceAfter = useMemo(
    () => (isReceive ? currentBalance - totalPreview : currentBalance + totalPreview),
    [isReceive, currentBalance, totalPreview]
  );

  const urduWords = useMemo(() => numberToUrduWords(totalPreview), [totalPreview]);

  const selectedBankOption = useMemo(
    () =>
      bankAccounts.find((account) => String(account.cus_id) === String(form.bank_account)) || null,
    [bankAccounts, form.bank_account]
  );

  useEffect(() => {
    if (!open || descriptionTouched) return;
    const timer = setTimeout(() => {
      setForm((prev) => ({
        ...prev,
        description: buildFinancePaymentDescription(
          mode,
          customer?.cus_name || '',
          prev.cash_amount,
          prev.bank_amount,
          prev.bank_account,
          bankAccounts,
          prev.discount
        ),
      }));
    }, 200);
    return () => clearTimeout(timer);
  }, [
    open,
    descriptionTouched,
    mode,
    customer?.cus_name,
    form.cash_amount,
    form.bank_amount,
    form.bank_account,
    form.discount,
    bankAccounts,
  ]);

  const setField = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleDescriptionChange = useCallback((value) => {
    setDescriptionTouched(true);
    setField('description', value);
  }, [setField]);

  const theme = isReceive
    ? {
        headerBg: '#10b981',
        accountBg: '#f0fdf4',
        accountBorder: '#bbf7d0',
        label: '#166534',
        name: '#14532d',
        balance: '#16a34a',
        wordsBg: '#f0fdf4',
        wordsBorder: '#bbf7d0',
        wordsColor: '#16a34a',
        btnBg: '#10b981',
        btnHover: '#059669',
        title: isEditing ? 'Edit Receipt Transaction' : 'Receive Amount Form',
        confirm: isEditing ? 'Update Receipt' : 'Confirm Receipt',
        afterLabel: 'After Receive Amount',
        afterHint: 'Receive Amount credits the selected account (balance decreases by the entered amount).',
      }
    : {
        headerBg: '#ef4444',
        accountBg: '#fef2f2',
        accountBorder: '#fecaca',
        label: '#991b1b',
        name: '#7f1d1d',
        balance: '#dc2626',
        wordsBg: '#fef2f2',
        wordsBorder: '#fecaca',
        wordsColor: '#dc2626',
        btnBg: '#ef4444',
        btnHover: '#dc2626',
        title: isEditing ? 'Edit Payment Transaction' : 'Pay Amount Form',
        confirm: isEditing ? 'Update Payment' : 'Confirm Payment',
        afterLabel: 'After Pay Amount',
        afterHint: 'Pay Amount debits the selected account (balance increases by the entered amount).',
      };

  const handleDialogClose = () => {
    if (loading) return;
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleDialogClose}
      maxWidth="sm"
      fullWidth
      disableEnforceFocus={authOpen}
      disableAutoFocus={authOpen}
      hideBackdrop={false}
      sx={{
        '& .MuiDialog-container': {
          justifyContent: 'center',
          alignItems: 'center',
        },
      }}
      PaperProps={{
        sx: {
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 2,
          maxWidth: 600,
          m: { xs: 1, md: 2 },
          ...(authOpen
            ? {
                position: 'absolute',
                left: { xs: 12, md: 'calc(50% - 8px)' },
                top: '50%',
                transform: { xs: 'none', md: 'translate(-100%, -50%)' },
                m: 0,
              }
            : {}),
        },
      }}
    >
      {loading && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: 20,
            bgcolor: 'rgba(255,255,255,0.82)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1.5,
            px: 3,
          }}
        >
          <CircularProgress size={44} />
          <Typography sx={{ fontWeight: 700, color: '#0f172a' }}>Processing payment…</Typography>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            Please wait while we save and generate your receipt
          </Typography>
        </Box>
      )}
      <DialogTitle
        component="div"
        sx={{
          bgcolor: theme.headerBg,
          color: 'white',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 3,
          py: 2,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 800 }}>
          {theme.title}
        </Typography>
          <Typography
          variant="subtitle1"
          sx={{ fontWeight: 600, bgcolor: 'rgba(255,255,255,0.2)', px: 1.5, py: 0.5, borderRadius: 1 }}
        >
          {isEditing ? `PAY-${editPaymentId}` : `Serial: #${ledgerSerial}`}
        </Typography>
      </DialogTitle>

      <DialogContent sx={{ p: 3 }}>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Box sx={{ p: 2, bgcolor: theme.accountBg, borderRadius: 2, border: `1px solid ${theme.accountBorder}` }}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="caption" sx={{ color: theme.label, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Selected Account
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: theme.name }}>
                  {customer?.cus_name || 'Individual Account'}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="caption" sx={{ color: theme.label, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Current Balance
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 800, color: theme.balance }}>
                  PKR {fmtAmt(currentBalance)}
                </Typography>
              </Grid>
            </Grid>
          </Box>

          {totalPreview > 0 && (
            <Alert severity="info" sx={{ py: 0.5 }}>
              <strong>{theme.afterLabel}:</strong> account balance → PKR {fmtAmt(balanceAfter)}{' '}
              <Typography component="span" variant="caption" display="block" color="text.secondary">
                {theme.afterHint}
              </Typography>
            </Alert>
          )}

          <Divider sx={{ my: 1 }} />

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
              Cash Amount
            </Typography>
            <TextField
              fullWidth
              type="number"
              value={form.cash_amount}
              onChange={(e) => setField('cash_amount', e.target.value)}
              placeholder="0.00"
              InputProps={{ startAdornment: <InputAdornment position="start">PKR</InputAdornment> }}
            />
          </Box>

          <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
                Bank Account
              </Typography>
              <Autocomplete
                fullWidth
                openOnFocus
                autoHighlight
                options={bankAccounts}
                value={selectedBankOption}
                onChange={(_event, newValue) => {
                  setField('bank_account', newValue ? newValue.cus_id : '');
                }}
                getOptionLabel={(option) => option?.cus_name || ''}
                isOptionEqualToValue={(option, value) =>
                  String(option?.cus_id) === String(value?.cus_id)
                }
                filterOptions={(options, { inputValue }) => {
                  const q = (inputValue || '').trim().toLowerCase();
                  if (!q) return options;
                  return options.filter(
                    (o) =>
                      (o?.cus_name || '').toLowerCase().includes(q) ||
                      (o?.cus_phone_no || '').toLowerCase().includes(q)
                  );
                }}
                noOptionsText="No matching bank account"
                PaperComponent={(paperProps) => (
                  <Paper
                    {...paperProps}
                    elevation={0}
                    sx={{
                      mt: 0.75,
                      borderRadius: 2.5,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 20px 40px -12px rgba(15, 23, 42, 0.22), 0 4px 12px rgba(15, 23, 42, 0.08)',
                      overflow: 'hidden',
                      bgcolor: '#ffffff',
                    }}
                  >
                    <Box
                      sx={{
                        px: 1.75,
                        py: 1,
                        bgcolor: '#f8fafc',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 800,
                          color: '#475569',
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          fontSize: '0.68rem',
                        }}
                      >
                        Bank Accounts
                      </Typography>
                      <Box
                        sx={{
                          px: 1,
                          py: 0.15,
                          borderRadius: 99,
                          bgcolor: theme.accountBg,
                          border: `1px solid ${theme.accountBorder}`,
                          color: theme.label,
                          fontSize: '0.68rem',
                          fontWeight: 800,
                        }}
                      >
                        {bankAccounts.length} available
                      </Box>
                    </Box>
                    {paperProps.children}
                  </Paper>
                )}
                slotProps={{
                  popper: {
                    placement: 'bottom-start',
                    sx: {
                      minWidth: { xs: 280, sm: 340 },
                    },
                  },
                  listbox: {
                    sx: {
                      p: 0.75,
                      maxHeight: 280,
                      scrollbarWidth: 'thin',
                      scrollbarColor: '#cbd5e1 transparent',
                      '&::-webkit-scrollbar': { width: 6 },
                      '&::-webkit-scrollbar-track': { background: 'transparent' },
                      '&::-webkit-scrollbar-thumb': {
                        backgroundColor: '#cbd5e1',
                        borderRadius: 99,
                      },
                      '&::-webkit-scrollbar-thumb:hover': {
                        backgroundColor: '#94a3b8',
                      },
                    },
                  },
                }}
                renderOption={(props, option, { selected }) => {
                  const { key, ...optionProps } = props;
                  const palette = getBankPalette(option?.cus_name);
                  const cleanSubtext = getCleanBankSubtext(option?.cus_phone_no);
                  const balance = parseFloat(option?.cus_balance || 0);
                  const hasBalance = !Number.isNaN(balance);
                  return (
                    <Box
                      component="li"
                      key={option.cus_id ?? key}
                      {...optionProps}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        px: 1.25,
                        py: 1,
                        mb: 0.5,
                        borderRadius: 2,
                        border: selected
                          ? `1px solid ${theme.accountBorder}`
                          : '1px solid transparent',
                        bgcolor: selected ? theme.accountBg : 'transparent',
                        transition: 'all 0.15s ease',
                        '&:last-of-type': { mb: 0 },
                        '&.Mui-focused': {
                          bgcolor: selected ? theme.accountBg : '#f8fafc',
                          borderColor: selected ? theme.headerBg : '#e2e8f0',
                        },
                        '&:hover': {
                          bgcolor: selected ? theme.accountBg : '#f8fafc',
                          borderColor: selected ? theme.headerBg : '#e2e8f0',
                        },
                      }}
                    >
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: 2,
                          background: palette.bg,
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          boxShadow: '0 3px 8px rgba(15, 23, 42, 0.14)',
                        }}
                      >
                        <AccountBalanceIcon sx={{ fontSize: 18 }} />
                      </Box>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          variant="body2"
                          noWrap
                          sx={{
                            fontWeight: 700,
                            color: selected ? theme.name : '#0f172a',
                            fontSize: '0.88rem',
                            lineHeight: 1.3,
                            textTransform: 'capitalize',
                          }}
                        >
                          {option.cus_name}
                        </Typography>
                        {cleanSubtext ? (
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{
                              color: '#64748b',
                              display: 'block',
                              lineHeight: 1.25,
                              fontSize: '0.72rem',
                            }}
                          >
                            {cleanSubtext}
                          </Typography>
                        ) : null}
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                        {hasBalance && (
                          <Box
                            sx={{
                              px: 1,
                              py: 0.3,
                              borderRadius: 1.25,
                              bgcolor:
                                balance > 0
                                  ? '#ecfdf5'
                                  : balance < 0
                                    ? '#fef2f2'
                                    : '#f1f5f9',
                              color:
                                balance > 0
                                  ? '#047857'
                                  : balance < 0
                                    ? '#dc2626'
                                    : '#64748b',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Rs. {fmtAmt(balance)}
                          </Box>
                        )}
                        {selected && (
                          <CheckCircleIcon sx={{ fontSize: 18, color: theme.headerBg }} />
                        )}
                      </Box>
                    </Box>
                  );
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder="Search & select bank..."
                    InputProps={{
                      ...params.InputProps,
                      startAdornment: (
                        <>
                          <InputAdornment position="start" sx={{ mr: 0.25 }}>
                            <AccountBalanceIcon
                              sx={{
                                fontSize: 18,
                                color: selectedBankOption ? theme.balance : '#94a3b8',
                              }}
                            />
                          </InputAdornment>
                          {params.InputProps.startAdornment}
                        </>
                      ),
                    }}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        bgcolor: selectedBankOption ? '#ffffff' : '#f8fafc',
                        borderRadius: 1.5,
                        transition: 'background-color 0.15s ease',
                        '& fieldset': {
                          borderColor: selectedBankOption ? theme.accountBorder : '#cbd5e1',
                        },
                        '&:hover fieldset': {
                          borderColor: theme.headerBg,
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: theme.headerBg,
                          borderWidth: 1.5,
                        },
                      },
                      '& .MuiInputBase-input': {
                        fontWeight: selectedBankOption ? 700 : 500,
                        color: '#0f172a',
                      },
                    }}
                  />
                )}
              />
            </Box>
            <Box sx={{ flex: 1, minHeight: '56px', display: 'flex', alignItems: 'stretch' }}>
              {totalPreview > 0 ? (
                <Box
                  sx={{
                    p: 1.5,
                    bgcolor: theme.wordsBg,
                    borderRadius: 2,
                    border: `1px solid ${theme.wordsBorder}`,
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Typography variant="body1" sx={{ fontWeight: 800, color: theme.wordsColor, fontSize: '1rem', textAlign: 'center' }}>
                    {urduWords}
                  </Typography>
                </Box>
              ) : (
                <Box
                  sx={{
                    p: 1.5,
                    bgcolor: '#f8fafc',
                    borderRadius: 2,
                    border: '1px dashed #cbd5e1',
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Typography variant="caption" sx={{ color: '#94a3b8' }}>
                    Enter amount to see words
                  </Typography>
                </Box>
              )}
            </Box>
          </Box>

          <Box sx={{ display: 'flex', gap: 2 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
                Bank Amount
              </Typography>
              <TextField
                fullWidth
                type="number"
                value={form.bank_amount}
                onChange={(e) => setField('bank_amount', e.target.value)}
                disabled={!form.bank_account}
                placeholder="0.00"
                InputProps={{ startAdornment: <InputAdornment position="start">PKR</InputAdornment> }}
              />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
                Discount
              </Typography>
              <TextField
                fullWidth
                placeholder="0.00"
                type="number"
                value={form.discount}
                onChange={(e) => setField('discount', e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start">PKR</InputAdornment> }}
              />
            </Box>
          </Box>

          <Divider sx={{ borderStyle: 'dotted', my: 1 }} />

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155', mb: 0.5 }}>
              Description
            </Typography>
            <TextField
              fullWidth
              multiline
              rows={3}
              value={form.description}
              onFocus={() => {
                if (!descriptionTouched && !initialValues?.description) {
                  setDescriptionTouched(true);
                  setField('description', '');
                }
              }}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder="Auto-filled from amounts; you can edit."
              sx={{ bgcolor: '#f8fafc' }}
            />
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ p: 3, borderTop: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
        <Button onClick={onClose} disabled={loading} sx={{ color: '#64748b' }}>
          Cancel
        </Button>
        <Button
          onClick={() => onSubmit({ ...form, cash_account: defaultCashAccountId || form.cash_account })}
          variant="contained"
          disabled={loading}
          startIcon={loading ? <CircularProgress size={20} color="inherit" /> : null}
          sx={{
            bgcolor: theme.btnBg,
            '&:hover': { bgcolor: theme.btnHover },
            px: 4,
            fontWeight: 700,
          }}
        >
          {loading ? 'Processing...' : theme.confirm}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default memo(PaymentFormDialog);
