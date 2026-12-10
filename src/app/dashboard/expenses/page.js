'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { formatDatePK, formatDateTimePK, parseAppDateTime, getPkDateString, pkDayRange } from '@/lib/date-helper';
import { notifyLedgerDataChanged } from '@/lib/ledger-tabs';
import {
  Plus,
  Edit,
  Trash2,
  X,
  Search,
  Filter,
  Eye,
  TrendingDown,
  Receipt,
  Tag,
  CreditCard,
  Wallet,
  Banknote,
  ArrowUpDown,
  RefreshCw,
  Printer,
  ChevronRight,
  FileSpreadsheet,
  Building2,
  FileText,
  CheckCircle2,
  ArrowRightLeft,
  SlidersHorizontal,
  AlertCircle
} from 'lucide-react';
import {
  Autocomplete,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
  Pagination
} from '@mui/material';
import DashboardLayout from '../components/dashboard-layout';
import { COMPANY } from '@/lib/brand-theme';

/* ───────────────────────── Formatting helper (unchanged) ───────────────────────── */
const fmtAmt = (val) => {
  const n = parseFloat(val || 0);
  if (n % 1 === 0) return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/* ───────────────────────── Design system (presentation only) ───────────────────────── */
// Palette: neutral slate + one indigo accent. Green / blue / orange are reserved for cash / bank / split.
// Red is reserved for destructive actions and errors.
const UI = {
  ink: '#1f1215', text: '#4b3a3f', muted: '#7d6b71', faint: '#ab9aa0',
  line: '#eee6e8', lineSoft: '#f6f1f2', surface: '#ffffff', canvas: '#fcfafa',
  brand: '#be123c', brandHover: '#9f1239', brandSoft: '#fff1f2', brandLine: '#fecdd3',
  danger: '#dc2626', dangerSoft: '#fef2f2', dangerLine: '#fecaca',
  cash: '#047857', cashSoft: '#ecfdf5', cashLine: '#a7f3d0',
  bank: '#0369a1', bankSoft: '#f0f9ff', bankLine: '#bae6fd',
  split: '#c2410c', splitSoft: '#fff7ed', splitLine: '#fed7aa',
  warn: '#b45309', warnSoft: '#fffbeb', warnLine: '#fde68a',
};

const SHADOW = '0 1px 2px rgba(16,24,40,0.05), 0 1px 3px rgba(16,24,40,0.04)';
const cardSx = { background: UI.surface, border: `1px solid ${UI.line}`, borderRadius: 14, boxShadow: SHADOW };
const btnBase = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 36, padding: '0 14px', borderRadius: 9, fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' };
const btnSecondary = { ...btnBase, border: `1px solid ${UI.line}`, background: UI.surface, color: UI.text, boxShadow: '0 1px 1px rgba(16,24,40,0.03)' };
const btnPrimary = { ...btnBase, border: `1px solid ${UI.brand}`, background: UI.brand, color: '#fff', boxShadow: '0 1px 2px rgba(190,18,60,0.35), inset 0 1px 0 rgba(255,255,255,0.15)' };
const controlSx = { display: 'flex', alignItems: 'center', gap: 6, height: 36, padding: '0 10px', borderRadius: 9, border: `1px solid ${UI.line}`, background: UI.surface, fontSize: 13 };
const selectSx = { background: 'transparent', border: 'none', fontWeight: 500, color: UI.ink, outline: 'none', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' };
const sectionLabel = { fontSize: 11, fontWeight: 600, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 };
const pill = (active, color) => ({ height: 30, padding: '0 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${active ? color : UI.line}`, background: active ? color : UI.surface, color: active ? '#fff' : UI.text });
const badge = (fg, bg, bd) => ({ display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 500, whiteSpace: 'nowrap', color: fg, background: bg, border: `1px solid ${bd}` });
const dotBadge = (fg, bg, bd, label) => (
  <span style={badge(fg, bg, bd)}>
    <span style={{ width: 6, height: 6, borderRadius: 999, background: fg, marginRight: 6 }} />{label}
  </span>
);

// Soft, consistent chip colours for categories (stable per category name).
const CAT_TONES = [
  ['#be123c', '#fff1f2', '#fecdd3'], ['#c2410c', '#fff7ed', '#fed7aa'], ['#9f1239', '#fdf2f8', '#fbcfe8'],
  ['#b91c1c', '#fef2f2', '#fecaca'], ['#92400e', '#fffbeb', '#fde68a'], ['#a21caf', '#fdf4ff', '#f5d0fe'],
  ['#9a3412', '#fff7ed', '#fdba74'], ['#be185d', '#fdf2f8', '#f9a8d4'],
];
const catTone = (key) => {
  const s = String(key ?? '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return CAT_TONES[h % CAT_TONES.length];
};

// Shared MUI Autocomplete field styling so dropdowns match native inputs.
const acSx = (accent = UI.brand) => ({
  '& .MuiOutlinedInput-root': {
    borderRadius: '9px', backgroundColor: '#fff', fontSize: 13, fontWeight: 500, color: UI.ink,
    paddingTop: '2px !important', paddingBottom: '2px !important', minHeight: 38,
    '& fieldset': { borderColor: UI.line, borderWidth: 1 },
    '&:hover fieldset': { borderColor: '#cbd5e1' },
    '&.Mui-focused fieldset': { borderColor: accent, borderWidth: 1, boxShadow: `0 0 0 3px ${accent}24` },
  },
  '& .MuiInputBase-input': { fontSize: 13 },
  '& .MuiInputBase-input::placeholder': { fontWeight: 400, color: UI.faint, opacity: 1 },
});
const acPaperSx = { '& .MuiAutocomplete-paper': { borderRadius: '12px', border: `1px solid ${UI.line}`, boxShadow: '0 16px 40px rgba(15,23,42,0.14)', fontSize: 13, marginTop: '4px' }, '& .MuiAutocomplete-option': { fontSize: 13, minHeight: 38 } };

const CSS = `
  .exp-page { display: flex; flex-direction: column; gap: 20px; padding-bottom: 48px; color: ${UI.text}; font-weight: 400; -webkit-font-smoothing: antialiased; }
  .exp-page *, .exp-modal * { box-sizing: border-box; }
  .exp-page input, .exp-page select, .exp-page button, .exp-modal input, .exp-modal button { font-family: inherit; }

  /* Buttons */
  .exp-btn { transition: background .15s, border-color .15s, box-shadow .15s, color .15s, transform .05s; }
  .exp-btn:active:not(:disabled) { transform: translateY(0.5px); }
  .exp-btn:focus-visible, .exp-icon-btn:focus-visible, .exp-seg:focus-visible, .exp-quick-btn:focus-visible { outline: 2px solid ${UI.brand}; outline-offset: 2px; }
  .exp-btn-secondary:hover { background: ${UI.canvas} !important; border-color: #cbd5e1 !important; }
  .exp-btn-primary:hover { background: ${UI.brandHover} !important; border-color: ${UI.brandHover} !important; }
  .exp-btn:disabled { cursor: not-allowed; }
  .exp-icon-btn { transition: background .15s, color .15s; color: ${UI.faint}; }
  .exp-icon-btn:hover { background: ${UI.lineSoft}; color: ${UI.ink}; }
  .exp-act-edit:hover { background: ${UI.brandSoft}; color: ${UI.brand}; }
  .exp-act-del:hover { background: ${UI.dangerSoft}; color: ${UI.danger}; }

  /* Inputs */
  .exp-search::placeholder, .exp-input::placeholder { font-weight: 400; color: ${UI.faint}; opacity: 1; }
  .exp-search { font-weight: 400; }
  .exp-search:focus, .exp-input:focus { border-color: ${UI.brand} !important; box-shadow: 0 0 0 3px rgba(79,70,229,0.14); background: #fff !important; outline: none; }

  /* KPI cards */
  .exp-kpis { display: grid; grid-template-columns: 1.35fr 1fr 1fr 1fr; gap: 14px; }
  .exp-kpi { background: ${UI.surface}; border: 1px solid ${UI.line}; border-radius: 14px; box-shadow: ${SHADOW}; padding: 18px 20px; display: flex; flex-direction: column; gap: 10px; min-width: 0; position: relative; overflow: hidden; }
  .exp-kpi-hero { background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); border-color: #0f172a; box-shadow: 0 8px 24px rgba(15,23,42,0.18); }
  .exp-kpi-hero::after { content: ''; position: absolute; right: -50px; top: -50px; width: 180px; height: 180px; border-radius: 50%; background: radial-gradient(circle, rgba(129,140,248,0.35), transparent 70%); pointer-events: none; }
  .exp-meter { height: 6px; border-radius: 999px; background: ${UI.lineSoft}; overflow: hidden; }
  .exp-meter > div { height: 100%; border-radius: 999px; transition: width .25s, background .2s; }

  /* Quick date segmented control */
  .exp-quick { display: inline-flex; padding: 3px; background: #eceef4; border-radius: 10px; gap: 2px; }
  .exp-quick-btn { height: 30px; padding: 0 12px; border-radius: 8px; border: none; background: transparent; color: ${UI.muted}; font-size: 12.5px; font-weight: 500; cursor: pointer; transition: all .15s; }
  .exp-quick-btn:hover { color: ${UI.ink}; }
  .exp-quick-btn.is-active { background: #fff; color: ${UI.ink}; box-shadow: 0 1px 2px rgba(16,24,40,0.1); font-weight: 600; }

  /* Table */
  .exp-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; min-width: 980px; }
  .exp-row td { transition: background .12s; }
  .exp-row:hover td { background: #fafbff !important; }
  .exp-row-optimistic td { opacity: .6; }
  .exp-row:last-child td { border-bottom: none !important; }

  /* Modal */
  .exp-overlay { position: fixed; inset: 0; background: rgba(15,23,42,0.5); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 1300; padding: 16px; animation: expFade .15s ease-out; }
  .exp-modal { width: 100%; background: #fff; border-radius: 16px; box-shadow: 0 32px 80px rgba(15,23,42,0.28), 0 0 0 1px rgba(15,23,42,0.05); display: flex; flex-direction: column; max-height: calc(100vh - 32px); overflow: hidden; animation: expUp .2s ease-out; }
  .exp-modal-head { padding: 18px 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid ${UI.lineSoft}; flex-shrink: 0; }
  .exp-modal-body { padding: 22px; overflow-y: auto; display: flex; flex-direction: column; gap: 24px; }
  .exp-modal-foot { padding: 14px 22px; border-top: 1px solid ${UI.lineSoft}; background: ${UI.canvas}; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; flex-shrink: 0; }
  .exp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .exp-field-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; min-height: 18px; }
  .exp-label { font-size: 12px; font-weight: 500; color: ${UI.text}; }
  .exp-req { color: ${UI.danger}; margin-left: 3px; }
  .exp-opt { font-size: 11px; font-weight: 400; color: ${UI.faint}; margin-left: 6px; }
  .exp-input { width: 100%; height: 38px; padding: 0 12px; font-size: 13px; font-weight: 500; color: ${UI.ink}; background: #fff; border: 1px solid ${UI.line}; border-radius: 9px; transition: border-color .15s, box-shadow .15s; }
  .exp-input-num { font-variant-numeric: tabular-nums; }
  .exp-seg-wrap { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; background: #eceef4; border-radius: 11px; }
  .exp-seg { display: flex; align-items: center; justify-content: center; gap: 6px; height: 36px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: ${UI.muted}; font-size: 12.5px; font-weight: 500; cursor: pointer; transition: all .15s; }
  .exp-seg:hover { color: ${UI.ink}; }
  .exp-panel { border: 1px solid ${UI.line}; border-radius: 12px; padding: 14px; background: ${UI.surface}; }
  .exp-link-btn { font-size: 12px; font-weight: 500; background: none; border: none; cursor: pointer; padding: 0; }
  .exp-link-btn:hover { text-decoration: underline; }
  .exp-skel { background: linear-gradient(90deg, ${UI.lineSoft} 25%, #e6eaf2 37%, ${UI.lineSoft} 63%); background-size: 400% 100%; animation: expShimmer 1.4s ease infinite; border-radius: 6px; }
  .exp-voucher-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 0; border-bottom: 1px dashed ${UI.line}; font-size: 13px; }

  @keyframes expFade { from { opacity: 0 } to { opacity: 1 } }
  @keyframes expUp { from { opacity: 0; transform: translateY(10px) scale(.985) } to { opacity: 1; transform: none } }
  @keyframes expShimmer { 0% { background-position: 100% 50% } 100% { background-position: 0 50% } }
  @keyframes expSpin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .exp-overlay, .exp-modal, .exp-skel { animation: none !important; } }

  /* Tablet */
  @media (max-width: 1100px) {
    .exp-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  /* Mobile: table rows become cards */
  @media (max-width: 760px) {
    .exp-table { min-width: 0; }
    .exp-table thead, .exp-table tfoot { display: none; }
    .exp-table, .exp-table tbody, .exp-table tr, .exp-table td { display: block; width: 100%; }
    .exp-table tr.exp-row { border: 1px solid ${UI.line}; border-radius: 12px; margin: 10px 12px; width: auto; overflow: hidden; background: #fff; box-shadow: ${SHADOW}; }
    .exp-table td { display: flex !important; justify-content: space-between; align-items: center; gap: 16px; text-align: right !important; max-width: none !important; border-bottom: 1px solid ${UI.lineSoft} !important; padding: 10px 14px !important; }
    .exp-table td:last-child { border-bottom: none !important; background: ${UI.canvas} !important; }
    .exp-table td::before { content: attr(data-label); font-size: 11px; font-weight: 500; color: ${UI.faint}; text-transform: uppercase; letter-spacing: .05em; flex-shrink: 0; }
    .exp-table td[data-label=""]::before { display: none; }
    .exp-table td[data-label="#"] { display: none !important; }
    .exp-table td.exp-empty-cell { display: block !important; text-align: center !important; }
    .exp-table td.exp-empty-cell::before { display: none; }
    .exp-header-actions { width: 100%; }
    .exp-header-actions > * { flex: 1 1 auto; }
  }
  @media (max-width: 560px) {
    .exp-kpis { grid-template-columns: 1fr; }
    .exp-grid-2 { grid-template-columns: 1fr; }
    .exp-overlay { padding: 0; align-items: flex-end; }
    .exp-modal { border-radius: 18px 18px 0 0; max-height: 94vh; }
    .exp-modal-foot { flex-direction: column; align-items: stretch; }
    .exp-modal-foot > div { justify-content: space-between; }
  }

  /* ===== Crimson luxury layer ===== */
  .exp-page { gap: 22px; }
  .exp-hero-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; padding: 22px 26px; border-radius: 18px; border: 1px solid #f6d3d9; background: linear-gradient(120deg, #ffffff 0%, #fff6f7 55%, #ffe6ea 100%); box-shadow: ${SHADOW}; position: relative; overflow: hidden; }
  .exp-hero-head::after { content: ''; position: absolute; right: -60px; top: -80px; width: 260px; height: 260px; border-radius: 50%; background: radial-gradient(circle, rgba(225,29,72,0.14), transparent 70%); pointer-events: none; }
  .exp-hero-head > * { position: relative; z-index: 1; }
  .exp-kpi { transition: transform .2s ease, box-shadow .2s ease; }
  .exp-kpi:hover { transform: translateY(-2px); box-shadow: 0 10px 28px rgba(159,18,57,0.12); }
  .exp-kpi-hero { background: linear-gradient(135deg, #3f0a17 0%, #7f1230 55%, #be123c 100%); border-color: #7f1230; box-shadow: 0 12px 30px rgba(127,18,48,0.32); }
  .exp-kpi-hero:hover { box-shadow: 0 16px 36px rgba(127,18,48,0.4); }
  .exp-kpi-hero::after { background: radial-gradient(circle, rgba(253,164,175,0.35), transparent 70%); }
  .exp-ledger { border-top: 3px solid ${UI.brand} !important; }
  .exp-search { width: 100%; height: 38px; padding: 0 12px 0 36px; font-size: 13px; color: ${UI.ink}; background: #fff; border: 1px solid ${UI.line}; border-radius: 10px; transition: border-color .15s, box-shadow .15s; }
  .exp-search:focus, .exp-input:focus { border-color: ${UI.brand} !important; box-shadow: 0 0 0 3px rgba(190,18,60,0.14) !important; }
  .exp-toolbar { padding: 14px 18px 10px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: ${UI.canvas}; }
  .exp-filterbar { padding: 4px 18px 14px; display: flex; align-items: center; gap: 18px 22px; flex-wrap: wrap; background: ${UI.canvas}; border-bottom: 1px solid ${UI.line}; }
  .exp-fgroup { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .exp-flabel { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: ${UI.muted}; text-transform: uppercase; letter-spacing: .07em; }
  .exp-quick { background: #f4ecee; }
  .exp-quick-btn.is-active { background: ${UI.brand}; color: #fff; box-shadow: 0 2px 6px rgba(190,18,60,0.35); font-weight: 500; }
  .exp-clear { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid ${UI.brandLine}; background: ${UI.brandSoft}; color: ${UI.brand}; font-size: 12px; font-weight: 500; cursor: pointer; margin-left: auto; }
  .exp-clear:hover { background: #ffe4e8; }
  .exp-table thead th { border-right: 1px solid #dde4ee !important; border-bottom: 1.5px solid #cbd5e1 !important; }
  .exp-table thead th:last-child { border-right: none !important; }
  .exp-row { animation: expRow .3s ease both; }
  .exp-row td { border-right: 1px solid #e8edf4 !important; border-bottom: 1px solid #e2e8f0 !important; }
  .exp-row td:last-child { border-right: none !important; }
  .exp-row:hover td { background: #fff7f8 !important; }
  .exp-seg-wrap { background: #f4ecee; }
  .exp-head-tint { background: linear-gradient(135deg, #fff1f2 0%, #ffffff 70%); }

  /* ===== Luxury receipt (A5 proportioned — fits in one view & prints cleanly on A5) ===== */
  .exp-receipt-scroll { overflow-y: auto; }
  .exp-receipt { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .exp-receipt-band { position: relative; text-align: center; padding: 14px 20px 12px; color: #fff; background: radial-gradient(circle at 80% -20%, rgba(253,164,175,0.35), transparent 55%), linear-gradient(135deg, #3f0a17 0%, #7f1230 60%, #9f1239 100%); }
  .exp-receipt-mark { width: 34px; height: 34px; margin: 0 auto 6px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.25); }
  .exp-receipt-kicker { margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: 16px; font-weight: 400; letter-spacing: .14em; text-transform: uppercase; }
  .exp-receipt-sub { margin-top: 2px; font-size: 11px; color: rgba(255,255,255,0.72); letter-spacing: .04em; }
  .exp-receipt-close { position: absolute; right: 12px; top: 12px; width: 28px; height: 28px; border-radius: 8px; border: none; background: rgba(255,255,255,0.14); color: #fff; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background .15s; }
  .exp-receipt-close:hover { background: rgba(255,255,255,0.26); }
  .exp-gold-line { height: 2.5px; background: linear-gradient(90deg, #8a6a1f, #e7c873 50%, #8a6a1f); }
  .exp-receipt-paper { padding: 14px 22px 14px; background: linear-gradient(180deg, #fffafa 0%, #ffffff 90px); }
  .exp-receipt-label { font-size: 10px; font-weight: 600; color: ${UI.faint}; text-transform: uppercase; letter-spacing: .1em; }
  .exp-receipt-value { font-size: 13px; font-weight: 600; color: ${UI.ink}; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .exp-receipt-amount { font-family: Georgia, 'Times New Roman', serif; font-size: 32px; line-height: 1.05; color: #9f1239; margin-top: 3px; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
  .exp-receipt-amount span { font-size: 14px; color: ${UI.faint}; margin-right: 5px; letter-spacing: 0; }
  .exp-stamp { position: absolute; right: 0; top: 8px; transform: rotate(-12deg); border: 2px solid rgba(190,18,60,0.75); color: rgba(190,18,60,0.8); border-radius: 7px; padding: 1px 9px; font-size: 11.5px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; }
  .exp-receipt-meta { display: flex; justify-content: space-between; gap: 16px; padding: 0 2px; }
  .exp-tear { margin: 10px -22px 4px; border-top: 1.5px dashed #ecd5d9; }
  .exp-voucher-row { padding: 7px 0 !important; font-size: 12.5px !important; border-bottom: 1px solid ${UI.lineSoft}; }
  .exp-voucher-row:last-of-type { border-bottom: none; }
  .exp-pay-line { display: flex; align-items: baseline; gap: 8px; padding: 4px 0; font-size: 12.5px; }
  .exp-pay-name { color: ${UI.text}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55%; }
  .exp-pay-dots { flex: 1; border-bottom: 1px dotted #d9c3c8; transform: translateY(-3px); min-width: 12px; }
  .exp-total-line { display: flex; justify-content: space-between; align-items: baseline; margin-top: 6px; padding-top: 8px; border-top: 3px double #e9c7ce; font-family: Georgia, 'Times New Roman', serif; font-size: 16px; color: #9f1239; }
  .exp-remarks { margin: 0; padding: 7px 12px; font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-size: 12px; line-height: 1.45; color: ${UI.text}; background: #fff8f9; border-left: 3px solid #e11d48; border-radius: 0 7px 7px 0; }
  .exp-sign-row { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 18px; align-items: end; font-size: 10.5px; color: ${UI.faint}; text-align: center; letter-spacing: .08em; text-transform: uppercase; }
  .exp-sign-line { border-top: 1px solid #d9c3c8; margin-bottom: 5px; }
  .exp-estamp-wrap { display: flex; justify-content: center; margin-bottom: 6px; }
  .exp-estamp {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 5px 12px;
    border: 2px solid rgba(30, 58, 138, 0.72);
    outline: 1px dashed rgba(30, 58, 138, 0.45);
    outline-offset: -4px;
    border-radius: 7px;
    background: rgba(239, 246, 255, 0.55);
    color: #1e3a8a;
    transform: rotate(-4deg);
    line-height: 1.25;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .exp-estamp-tag { font-size: 7.5px; font-weight: 800; letter-spacing: .18em; color: #1d4ed8; text-transform: uppercase; }
  .exp-estamp-name { font-size: 11px; font-weight: 800; letter-spacing: .04em; color: #1e3a8a; text-transform: uppercase; margin-top: 1px; }
  .exp-estamp-date { font-size: 8.5px; font-weight: 600; letter-spacing: .06em; color: #3b82f6; margin-top: 1px; font-variant-numeric: tabular-nums; }
  .exp-receipt-foot { margin-top: 10px; text-align: center; font-size: 10px; color: ${UI.faint}; letter-spacing: .07em; }

  @keyframes expRow { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
  @media (max-width: 560px) { .exp-hero-head { padding: 18px; } .exp-filterbar { gap: 14px; } .exp-clear { margin-left: 0; } }

  .exp-receipt-company-ur { font-size: 22px; font-weight: 700; color: #fff; direction: rtl; line-height: 2.0; margin: 0; }
  .exp-receipt-addr-ur { font-size: 13px; color: rgba(255,255,255,0.9); direction: rtl; line-height: 1.9; margin-top: 2px; }
  .exp-receipt-phone { font-size: 12px; color: rgba(255,255,255,0.85); margin-top: 6px; letter-spacing: .04em; font-weight: 600; line-height: 1.4; }
  .exp-receipt-divider { width: 110px; height: 1px; background: rgba(255,255,255,0.28); margin: 10px auto 8px; }

  /* Print only the voucher in A5 portrait */
  @media print {
    @page { size: A5 portrait; margin: 5mm; }
    html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
    body * { visibility: hidden !important; }
    #printable-expense-voucher, #printable-expense-voucher * { visibility: visible !important; }
    .exp-no-print { display: none !important; }
    #printable-expense-voucher {
      position: fixed;
      left: 0;
      top: 0;
      width: 100%;
      max-width: 138mm;
      margin: 0 auto !important;
      padding: 0 !important;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .exp-receipt-paper { padding: 14px 20px 14px !important; }
    .exp-sign-row { margin-top: 28px !important; }
  }
`;

/* Small presentational helpers */
const Field = ({ label, htmlFor, required, optional, aside, children }) => (
  <div>
    <div className="exp-field-head">
      <label className="exp-label" htmlFor={htmlFor}>
        {label}{required && <span className="exp-req">*</span>}{optional && <span className="exp-opt">Optional</span>}
      </label>
      {aside}
    </div>
    {children}
  </div>
);

const SectionTitle = ({ icon, children }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
    <span style={{ width: 22, height: 22, borderRadius: 6, background: UI.lineSoft, color: UI.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
    <span style={{ fontSize: 12, fontWeight: 600, color: UI.ink, letterSpacing: '0.01em' }}>{children}</span>
  </div>
);

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [expenseTitles, setExpenseTitles] = useState([]);
  const [paymentAccounts, setPaymentAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [viewingVoucher, setViewingVoucher] = useState(null);
  const [currentView, setCurrentView] = useState('list');

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedExpenseType, setSelectedExpenseType] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [datePreset, setDatePreset] = useState('today');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [formData, setFormData] = useState({
    exp_title: '',
    exp_type: '',
    exp_detail: '',
    exp_amount: '',
    is_paid: 'true',
    paid_from_account_id: '',
    bank_account_id: '',
    cash_amount: '',
    bank_amount: '',
    payment_reference: '',
    paymentMethod: 'CASH'
  });

  const [showTypeDialog, setShowTypeDialog] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [isSubmittingType, setIsSubmittingType] = useState(false);
  const saveInFlightRef = useRef(false);

  const getDefaultFormData = useCallback(() => {
    const defaultCashAcc = paymentAccounts.find((acc) => {
      const typeTitle = acc.customer_type?.cus_type_title?.toLowerCase() || '';
      const catTitle = acc.customer_category?.cus_cat_title?.toLowerCase() || '';
      return typeTitle.includes('cash') && catTitle.includes('cash');
    });
    return {
      exp_title: '',
      exp_type: '',
      exp_detail: '',
      exp_amount: '',
      is_paid: 'true',
      paid_from_account_id: defaultCashAcc ? defaultCashAcc.cus_id.toString() : '',
      bank_account_id: '',
      cash_amount: '',
      bank_amount: '',
      payment_reference: '',
      paymentMethod: 'CASH',
    };
  }, [paymentAccounts]);

  const refreshPaymentAccounts = useCallback(async () => {
    try {
      const accountsRes = await fetch('/api/customers?dropdown=true');
      if (accountsRes.ok) setPaymentAccounts(await accountsRes.json());
    } catch (error) { console.error('Error refreshing payment accounts:', error); }
  }, []);

  const fetchData = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setIsRefreshing(true);
      else setLoading(true);
      const [expensesRes, expenseTitlesRes, accountsRes] = await Promise.all([
        fetch('/api/expenses'),
        fetch('/api/expense-titles'),
        fetch('/api/customers?dropdown=true')
      ]);
      if (expensesRes.ok) setExpenses(await expensesRes.json());
      if (expenseTitlesRes.ok) setExpenseTitles(await expenseTitlesRes.json());
      if (accountsRes.ok) setPaymentAccounts(await accountsRes.json());
    } catch (error) { console.error('Error fetching expenses data:', error); }
    finally { setLoading(false); setIsRefreshing(false); }
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (currentView === 'create') setCurrentView('list');
        else if (viewingVoucher) setViewingVoucher(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, viewingVoucher]);

  useEffect(() => {
    if (paymentAccounts.length > 0 && !formData.paid_from_account_id && (formData.paymentMethod === 'CASH' || formData.paymentMethod === 'PARTIAL')) {
      const defaultCashAcc = paymentAccounts.find((acc) => {
        const typeTitle = acc.customer_type?.cus_type_title?.toLowerCase() || '';
        const catTitle = acc.customer_category?.cus_cat_title?.toLowerCase() || '';
        return typeTitle.includes('cash') && catTitle.includes('cash');
      });
      if (defaultCashAcc) setFormData((prev) => ({ ...prev, paid_from_account_id: defaultCashAcc.cus_id.toString() }));
    }
  }, [paymentAccounts, formData.paymentMethod, formData.paid_from_account_id]);

  const cashAccountsList = useMemo(() =>
    paymentAccounts.filter((a) => {
      const t = a.customer_type?.cus_type_title?.toLowerCase() || '';
      const c = a.customer_category?.cus_cat_title?.toLowerCase() || '';
      return t.includes('cash') && c.includes('cash');
    }), [paymentAccounts]);

  const bankAccountsList = useMemo(() =>
    paymentAccounts.filter((a) => {
      const t = a.customer_type?.cus_type_title?.toLowerCase() || '';
      const c = a.customer_category?.cus_cat_title?.toLowerCase() || '';
      return t.includes('bank') && c.includes('bank');
    }), [paymentAccounts]);

  const filteredExpenses = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return expenses.filter((expense) => {
      if (query) {
        const fields = [
          expense.exp_title, expense.exp_detail,
          expense.expense_title?.title,
          expense.paid_from_account?.cus_name,
          expense.bank_account?.cus_name,
          expense.payment_reference,
          String(expense.exp_id)
        ];
        if (!fields.some(f => (f || '').toLowerCase().includes(query))) return false;
      }
      if (selectedExpenseType && String(expense.exp_type) !== String(selectedExpenseType)) return false;

      const cashAmt = parseFloat(expense.cash_amount || 0);
      const bankAmt = parseFloat(expense.bank_amount || 0);
      const isSplit = cashAmt > 0 && bankAmt > 0;
      const isBank = !isSplit && (bankAmt > 0 || expense.paid_from_account?.cus_name?.toLowerCase().includes('bank'));
      const isCash = !isSplit && !isBank;
      if (paymentMethodFilter === 'CASH' && !isCash) return false;
      if (paymentMethodFilter === 'BANK' && !isBank) return false;
      if (paymentMethodFilter === 'PARTIAL' && !isSplit) return false;

      if (datePreset !== 'all') {
        const itemDate = parseAppDateTime(expense.payment_date || expense.created_at);
        if (!itemDate) return true;
        const now = new Date();
        if (datePreset === 'today') {
          const range = pkDayRange(getPkDateString());
          if (range && (itemDate < range.gte || itemDate > range.lte)) return false;
        }
        if (datePreset === 'week' && itemDate < new Date(now.getTime() - 7 * 86400000)) return false;
        if (datePreset === 'month' && itemDate < new Date(now.getFullYear(), now.getMonth(), 1)) return false;
        if (datePreset === 'custom') {
          if (dateFrom) {
            const fromR = pkDayRange(dateFrom);
            if (fromR && itemDate < fromR.gte) return false;
          }
          if (dateTo) {
            const toR = pkDayRange(dateTo);
            if (toR && itemDate > toR.lte) return false;
          }
        }
      }
      return true;
    });
  }, [expenses, searchTerm, selectedExpenseType, paymentMethodFilter, datePreset, dateFrom, dateTo]);

  const finalExpenses = useMemo(() => {
    const sorted = [...filteredExpenses].sort((a, b) => {
      let av, bv;
      if (sortBy === 'created_at') { av = new Date(a.payment_date || a.created_at).getTime(); bv = new Date(b.payment_date || b.created_at).getTime(); }
      else if (sortBy === 'exp_amount') { av = parseFloat(a.exp_amount || 0); bv = parseFloat(b.exp_amount || 0); }
      else if (sortBy === 'exp_title') { av = (a.exp_title || '').toLowerCase(); bv = (b.exp_title || '').toLowerCase(); }
      else { av = a[sortBy]; bv = b[sortBy]; }
      return sortOrder === 'asc' ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
    });
    return sorted.map((e, i) => ({ ...e, sequentialId: i + 1 }));
  }, [filteredExpenses, sortBy, sortOrder]);

  const paginatedExpenses = useMemo(() => {
    if (pageSize === 0) return finalExpenses;
    const start = (page - 1) * pageSize;
    return finalExpenses.slice(start, start + pageSize);
  }, [finalExpenses, page, pageSize]);

  const totalPages = pageSize === 0 ? 1 : Math.ceil(finalExpenses.length / pageSize) || 1;

  const totalStats = useMemo(() => {
    let totalAmt = 0, cashAmt = 0, bankAmt = 0, splitCount = 0, cashCount = 0, bankCount = 0;
    expenses.forEach((expense) => {
      const amt = parseFloat(expense.exp_amount || 0);
      totalAmt += amt;
      const cAmt = parseFloat(expense.cash_amount || 0);
      const bAmt = parseFloat(expense.bank_amount || 0);
      if (cAmt > 0 || bAmt > 0) {
        cashAmt += cAmt; bankAmt += bAmt;
        if (cAmt > 0 && bAmt > 0) splitCount++;
        else if (cAmt > 0) cashCount++;
        else if (bAmt > 0) bankCount++;
      } else {
        const isBankAcc = expense.paid_from_account?.cus_name?.toLowerCase().includes('bank');
        if (isBankAcc) { bankAmt += amt; bankCount++; } else { cashAmt += amt; cashCount++; }
      }
    });
    const filteredSum = filteredExpenses.reduce((acc, curr) => acc + parseFloat(curr.exp_amount || 0), 0);
    return { totalAmt, totalCount: expenses.length, cashAmt, cashCount, bankAmt, bankCount, splitCount, filteredSum, filteredCount: filteredExpenses.length };
  }, [expenses, filteredExpenses]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const getPaymentAmounts = () => {
    const expenseAmount = parseFloat(formData.exp_amount || 0);
    if (formData.paymentMethod === 'CASH') return { cashAmt: expenseAmount, bankAmt: 0, cashAccountId: parseInt(formData.paid_from_account_id, 10), bankAccountId: null };
    if (formData.paymentMethod === 'BANK') return { cashAmt: 0, bankAmt: expenseAmount, cashAccountId: null, bankAccountId: parseInt(formData.bank_account_id, 10) };
    return { cashAmt: parseFloat(formData.cash_amount || 0), bankAmt: parseFloat(formData.bank_amount || 0), cashAccountId: parseInt(formData.paid_from_account_id, 10), bankAccountId: parseInt(formData.bank_account_id, 10) };
  };

  const buildOptimisticExpense = (tempId) => {
    const expenseTitle = expenseTitles.find((t) => String(t.id) === String(formData.exp_type));
    const { cashAmt, bankAmt, cashAccountId, bankAccountId } = getPaymentAmounts();
    const cashAccount = paymentAccounts.find((a) => a.cus_id === cashAccountId);
    const bankAccount = paymentAccounts.find((a) => a.cus_id === bankAccountId);
    return {
      exp_id: tempId, exp_title: formData.exp_title.trim(), exp_type: parseInt(formData.exp_type, 10),
      exp_detail: formData.exp_detail?.trim() || null, exp_amount: parseFloat(formData.exp_amount || 0),
      is_paid: true, paid_from_account_id: cashAmt > 0 ? cashAccountId : null, cash_amount: cashAmt,
      bank_account_id: bankAmt > 0 ? bankAccountId : null, bank_amount: bankAmt,
      payment_reference: formData.payment_reference || null, payment_date: new Date().toISOString(), created_at: new Date().toISOString(),
      expense_title: expenseTitle || { id: parseInt(formData.exp_type, 10), title: 'Expense' },
      paid_from_account: cashAccount ? { cus_id: cashAccount.cus_id, cus_name: cashAccount.cus_name } : null,
      bank_account: bankAccount ? { cus_id: bankAccount.cus_id, cus_name: bankAccount.cus_name } : null,
      _optimistic: true
    };
  };

  const applyLocalAccountDeductions = ({ cashAmt, bankAmt, cashAccountId, bankAccountId }) => {
    if (cashAmt <= 0 && bankAmt <= 0) return;
    setPaymentAccounts((prev) => prev.map((acc) => {
      if (cashAmt > 0 && acc.cus_id === cashAccountId) return { ...acc, cus_balance: parseFloat(acc.cus_balance || 0) - cashAmt };
      if (bankAmt > 0 && acc.cus_id === bankAccountId) return { ...acc, cus_balance: parseFloat(acc.cus_balance || 0) - bankAmt };
      return acc;
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saveInFlightRef.current) return;
    if (!formData.exp_title.trim()) { alert('Please enter an expense title'); return; }
    if (!formData.exp_type) { alert('Please select an expense category / type'); return; }
    if (!formData.exp_amount || parseFloat(formData.exp_amount) <= 0) { alert('Please enter a valid expense amount'); return; }
    if (formData.paymentMethod === 'CASH' && !formData.paid_from_account_id) { alert('Please select a cash account'); return; }
    if (formData.paymentMethod === 'BANK' && !formData.bank_account_id) { alert('Please select a bank account'); return; }
    if (formData.paymentMethod === 'PARTIAL') {
      if (!formData.paid_from_account_id || !formData.bank_account_id) { alert('Please select both cash and bank accounts'); return; }
      const total = parseFloat(formData.exp_amount || 0);
      const cash = parseFloat(formData.cash_amount || 0);
      const bank = parseFloat(formData.bank_amount || 0);
      if (cash <= 0 || bank <= 0) { alert('Both cash and bank amounts must be greater than zero for split payments'); return; }
      if (Math.abs(cash + bank - total) > 0.01) { alert(`Sum of cash (Rs. ${cash.toLocaleString()}) and bank (Rs. ${bank.toLocaleString()}) must equal total amount (Rs. ${total.toLocaleString()})`); return; }
    }

    const isEditing = Boolean(editingExpense);
    const method = isEditing ? 'PUT' : 'POST';
    const body = isEditing ? { id: editingExpense.exp_id, ...formData } : formData;
    const paymentAmounts = getPaymentAmounts();
    const optimisticId = `temp-${Date.now()}`;
    const snapshotForm = { ...formData };
    const snapshotEditing = editingExpense;
    saveInFlightRef.current = true;

    if (isEditing) {
      const opt = { ...buildOptimisticExpense(snapshotEditing.exp_id), exp_id: snapshotEditing.exp_id, created_at: snapshotEditing.created_at };
      setExpenses((prev) => prev.map((exp) => (exp.exp_id === snapshotEditing.exp_id ? opt : exp)));
    } else {
      setExpenses((prev) => [buildOptimisticExpense(optimisticId), ...prev]);
      applyLocalAccountDeductions(paymentAmounts);
      notifyLedgerDataChanged('expense');
    }

    setCurrentView('list'); setEditingExpense(null); setFormData(getDefaultFormData());

    try {
      const response = await fetch('/api/expenses', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (response.ok) {
        const savedExpense = await response.json();
        setExpenses((prev) => prev.map((exp) => {
          if (isEditing && exp.exp_id === snapshotEditing.exp_id) return { ...savedExpense, _optimistic: false };
          if (!isEditing && exp.exp_id === optimisticId) return { ...savedExpense, _optimistic: false };
          return exp;
        }));
        notifyLedgerDataChanged('expense');
        void refreshPaymentAccounts();
      } else {
        const error = await response.json();
        if (isEditing) setExpenses((prev) => prev.map((exp) => (exp.exp_id === snapshotEditing.exp_id ? snapshotEditing : exp)));
        else setExpenses((prev) => prev.filter((exp) => exp.exp_id !== optimisticId));
        setFormData(snapshotForm); setEditingExpense(isEditing ? snapshotEditing : null); setCurrentView('create');
        alert(error.error || 'Failed to save expense'); void refreshPaymentAccounts();
      }
    } catch (error) {
      console.error('Error saving expense:', error);
      if (isEditing) setExpenses((prev) => prev.map((exp) => (exp.exp_id === snapshotEditing.exp_id ? snapshotEditing : exp)));
      else setExpenses((prev) => prev.filter((exp) => exp.exp_id !== optimisticId));
      setFormData(snapshotForm); setEditingExpense(isEditing ? snapshotEditing : null); setCurrentView('create');
      alert('Failed to save expense'); void refreshPaymentAccounts();
    } finally { saveInFlightRef.current = false; }
  };

  const handleEdit = (expense) => {
    setEditingExpense(expense);
    const cashAmt = parseFloat(expense.cash_amount || 0);
    const bankAmt = parseFloat(expense.bank_amount || 0);
    let method = 'CASH';
    if (cashAmt > 0 && bankAmt > 0) method = 'PARTIAL';
    else if (bankAmt > 0 || expense.paid_from_account?.cus_name?.toLowerCase().includes('bank')) method = 'BANK';
    setFormData({
      exp_title: expense.exp_title, exp_type: expense.exp_type,
      exp_detail: expense.exp_detail || '', exp_amount: expense.exp_amount.toString(), is_paid: 'true',
      paid_from_account_id: expense.paid_from_account_id ? expense.paid_from_account_id.toString() : '',
      bank_account_id: expense.bank_account_id ? expense.bank_account_id.toString() : (method === 'BANK' ? expense.paid_from_account_id?.toString() || '' : ''),
      cash_amount: cashAmt > 0 ? cashAmt.toString() : '', bank_amount: bankAmt > 0 ? bankAmt.toString() : '',
      payment_reference: expense.payment_reference || '', paymentMethod: method
    });
    setCurrentView('create');
  };

  const handleDelete = async (expenseId) => {
    if (window.confirm('Are you sure you want to delete this expense record? This will revert account balances.')) {
      try {
        const response = await fetch(`/api/expenses?id=${expenseId}`, { method: 'DELETE' });
        if (response.ok) { notifyLedgerDataChanged('expense'); await fetchData(); }
        else { const error = await response.json(); alert(error.error || 'Failed to delete expense'); }
      } catch (error) { console.error('Error deleting expense:', error); alert('Failed to delete expense'); }
    }
  };

  const handleCreateType = async () => {
    if (!newTypeName.trim()) return;
    try {
      setIsSubmittingType(true);
      const response = await fetch('/api/expense-titles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTypeName.trim() }) });
      if (response.ok) {
        const result = await response.json();
        setExpenseTitles((prev) => [...prev, result]);
        setFormData((prev) => ({ ...prev, exp_type: result.id }));
        setShowTypeDialog(false); setNewTypeName('');
      } else { const error = await response.json(); alert(error.error || 'Failed to create expense type'); }
    } catch (error) { console.error('Error creating expense type:', error); alert('Failed to create expense type'); }
    finally { setIsSubmittingType(false); }
  };

  const clearFilters = () => {
    setSearchTerm(''); setSelectedExpenseType(''); setPaymentMethodFilter('ALL');
    setDatePreset('today'); setDateFrom(''); setDateTo(''); setSortBy('created_at'); setSortOrder('desc'); setPage(1);
  };

  const isFiltered = Boolean(searchTerm || selectedExpenseType || paymentMethodFilter !== 'ALL' || datePreset !== 'today' || dateFrom || dateTo);

  const exportToCSV = () => {
    if (finalExpenses.length === 0) { alert('No expense records to export'); return; }
    const headers = ['Row #', 'Voucher ID', 'Date', 'Expense Title', 'Details / Remarks', 'Category', 'Payment Method', 'Cash Account', 'Cash Amount', 'Bank Account', 'Bank Amount', 'Total Amount (PKR)', 'Payment Reference'];
    const rows = finalExpenses.map((exp, idx) => {
      const cashAmt = parseFloat(exp.cash_amount || 0); const bankAmt = parseFloat(exp.bank_amount || 0);
      let method = 'Cash';
      if (cashAmt > 0 && bankAmt > 0) method = 'Split Payment';
      else if (bankAmt > 0 || exp.paid_from_account?.cus_name?.toLowerCase().includes('bank')) method = 'Bank';
      return [idx + 1, exp.exp_id, formatDatePK(exp.payment_date || exp.created_at),
      `"${(exp.exp_title || '').replace(/"/g, '""')}"`, `"${(exp.exp_detail || '').replace(/"/g, '""')}"`,
      `"${(exp.expense_title?.title || 'Uncategorized').replace(/"/g, '""')}"`, method,
      `"${(exp.paid_from_account?.cus_name || '').replace(/"/g, '""')}"`,
      cashAmt > 0 ? cashAmt : (method === 'Cash' ? parseFloat(exp.exp_amount || 0) : 0),
      `"${(exp.bank_account?.cus_name || (method === 'Bank' ? exp.paid_from_account?.cus_name : '') || '').replace(/"/g, '""')}"`,
      bankAmt > 0 ? bankAmt : (method === 'Bank' ? parseFloat(exp.exp_amount || 0) : 0),
      parseFloat(exp.exp_amount || 0), `"${(exp.payment_reference || '').replace(/"/g, '""')}"`];
    });
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Expenses_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  /* ───────────────────────── Loading state (skeleton) ───────────────────────── */
  if (loading) {
    return (
      <DashboardLayout>
        <style>{CSS}</style>
        <div className="exp-page" role="status" aria-live="polite" aria-label="Loading expense register">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="exp-skel" style={{ width: 40, height: 40, borderRadius: 10 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="exp-skel" style={{ width: 140, height: 18 }} />
              <div className="exp-skel" style={{ width: 280, height: 12 }} />
            </div>
          </div>
          <div>
            <div className="exp-kpis">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="exp-kpi">
                  <div className="exp-skel" style={{ width: 90, height: 12 }} />
                  <div className="exp-skel" style={{ width: 150, height: 26 }} />
                  <div className="exp-skel" style={{ width: 110, height: 10 }} />
                </div>
              ))}
            </div>
          </div>
          <div style={{ ...cardSx, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: UI.muted, fontSize: 12, fontWeight: 500 }}>
              <Receipt style={{ width: 14, height: 14, color: UI.brand }} /> Retrieving expenses, accounts &amp; ledger records…
            </div>
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="exp-skel" style={{ height: 36 }} />)}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const cashPct = totalStats.totalAmt > 0 ? Math.round((totalStats.cashAmt / totalStats.totalAmt) * 100) : 0;
  const bankPct = totalStats.totalAmt > 0 ? Math.round((totalStats.bankAmt / totalStats.totalAmt) * 100) : 0;
  const datePresetLabel = { all: 'All time', today: 'Today (PK)', week: 'Last 7 days', month: 'This month', custom: 'Custom range' }[datePreset] || '';

  const rowsWord = totalStats.filteredCount === 1 ? 'row' : 'rows';
  const kpis = [
    { label: 'Cash disbursed', value: totalStats.cashAmt, sub: `${totalStats.cashCount} payments`, icon: Banknote, fg: UI.cash, bg: UI.cashSoft, pct: cashPct },
    { label: 'Bank disbursed', value: totalStats.bankAmt, sub: `${totalStats.bankCount} payments`, icon: CreditCard, fg: UI.bank, bg: UI.bankSoft, pct: bankPct },
    { label: 'Filtered total', value: totalStats.filteredSum, sub: `${totalStats.filteredCount} ${rowsWord} · ${totalStats.splitCount} split`, icon: SlidersHorizontal, fg: UI.brand, bg: UI.brandSoft },
  ];

  const methodOptions = [
    { id: 'CASH', label: 'Cash', icon: <Banknote style={{ width: 14, height: 14 }} />, tc: UI.cash },
    { id: 'BANK', label: 'Bank', icon: <Building2 style={{ width: 14, height: 14 }} />, tc: UI.bank },
    { id: 'PARTIAL', label: 'Split', icon: <ArrowRightLeft style={{ width: 14, height: 14 }} />, tc: UI.split },
  ];

  const splitTotal = parseFloat(formData.exp_amount || 0);
  const splitCash = parseFloat(formData.cash_amount || 0);
  const splitBank = parseFloat(formData.bank_amount || 0);
  const splitRemaining = splitTotal - (splitCash + splitBank);
  const splitBalanced = Math.abs(splitRemaining) < 0.01;
  const splitOver = splitRemaining < -0.01;
  const splitPct = splitTotal > 0 ? Math.min(100, ((splitCash + splitBank) / splitTotal) * 100) : 0;

  const accountLabel = (account) => `${account.cus_name} (Balance: Rs. ${parseFloat(account.cus_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })})`;

  return (
    <DashboardLayout>
      <style>{CSS}</style>
      <div className="exp-page">

        {/* ── PAGE HEADER ───────────────────────────────────────────────── */}
        <div className="exp-hero-head">
          <div style={{ minWidth: 0 }}>
            <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: UI.faint, fontWeight: 500, marginBottom: 8 }}>
              <span>Finance &amp; Accounts</span>
              <ChevronRight style={{ width: 12, height: 12 }} />
              <span style={{ color: UI.muted, fontWeight: 500 }}>Expense Register</span>
            </nav>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg, #e11d48, #9f1239)', boxShadow: '0 6px 16px rgba(190,18,60,0.35)' }}>
                <Receipt style={{ width: 19, height: 19, color: '#fff' }} />
              </span>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 600, color: UI.ink, margin: 0, letterSpacing: '-0.02em', lineHeight: 1.2 }}>Expenses</h1>
                <p style={{ fontSize: 13, color: UI.muted, margin: '2px 0 0' }}>Track operating costs and how each payment was disbursed.</p>
              </div>
            </div>
          </div>

          <div className="exp-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="exp-btn exp-btn-secondary" onClick={() => fetchData(true)} disabled={isRefreshing} title="Refresh" style={{ ...btnSecondary, opacity: isRefreshing ? 0.6 : 1 }}>
              <RefreshCw style={{ width: 14, height: 14, color: isRefreshing ? UI.brand : UI.muted, animation: isRefreshing ? 'expSpin 1s linear infinite' : 'none' }} />
              {isRefreshing ? 'Refreshing...' : 'Refresh'}
            </button>
            <button type="button" className="exp-btn exp-btn-secondary" onClick={() => setShowTypeDialog(true)} style={btnSecondary}>
              <Tag style={{ width: 14, height: 14, color: UI.muted }} />
              Categories
              <span style={{ fontSize: 11, fontWeight: 600, color: UI.muted, background: UI.lineSoft, borderRadius: 999, padding: '1px 7px' }}>{expenseTitles.length}</span>
            </button>
            <button type="button" className="exp-btn exp-btn-secondary" onClick={exportToCSV} style={btnSecondary}>
              <FileSpreadsheet style={{ width: 14, height: 14, color: UI.cash }} /> Export CSV
            </button>
            <button type="button" className="exp-btn exp-btn-primary" onClick={() => { setEditingExpense(null); setFormData(getDefaultFormData()); setCurrentView('create'); }} style={btnPrimary}>
              <Plus style={{ width: 16, height: 16, strokeWidth: 2.5 }} /> Add Expense
            </button>
          </div>
        </div>

        {/* ── KPI SUMMARY ───────────────────────────────────────────────── */}
        <section aria-label="Expense summary" className="exp-kpis">
          {/* Hero: total outflow with cash / bank composition */}
          <div className="exp-kpi exp-kpi-hero">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: 'rgba(255,255,255,0.12)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <TrendingDown style={{ width: 15, height: 15, color: '#fff' }} />
              </span>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.72)' }}>Total outflow</span>
            </div>
            <div style={{ position: 'relative', zIndex: 1, fontSize: 32, fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <span style={{ fontSize: 14, fontWeight: 400, color: 'rgba(255,255,255,0.55)', marginRight: 6, letterSpacing: 0 }}>Rs.</span>{fmtAmt(totalStats.totalAmt)}
            </div>
            <div style={{ position: 'relative', zIndex: 1, fontSize: 12, color: 'rgba(255,255,255,0.6)' }}>{totalStats.totalCount} entries recorded</div>
            <div style={{ position: 'relative', zIndex: 1, marginTop: 4 }}>
              <div style={{ display: 'flex', height: 6, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,0.12)', gap: 2 }}>
                <div style={{ width: `${cashPct}%`, background: '#34d399' }} />
                <div style={{ width: `${bankPct}%`, background: '#38bdf8' }} />
              </div>
              <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 11.5, color: 'rgba(255,255,255,0.72)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: '#34d399' }} />Cash {cashPct}%</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: '#38bdf8' }} />Bank {bankPct}%</span>
              </div>
            </div>
          </div>

          {kpis.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="exp-kpi">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 30, height: 30, borderRadius: 9, background: card.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon style={{ width: 15, height: 15, color: card.fg }} />
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: UI.muted }}>{card.label}</span>
                </div>
                <div style={{ fontSize: 26, fontWeight: 600, color: UI.ink, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span style={{ fontSize: 13, fontWeight: 400, color: UI.faint, marginRight: 5, letterSpacing: 0 }}>Rs.</span>{fmtAmt(card.value)}
                </div>
                {card.pct !== undefined ? (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: UI.muted, marginBottom: 7 }}>
                      <span>{card.sub}</span>
                      <span style={{ fontWeight: 600, color: card.fg }}>{card.pct}%</span>
                    </div>
                    <div className="exp-meter"><div style={{ width: `${card.pct}%`, background: card.fg }} /></div>
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: UI.muted }}>{card.sub}</div>
                )}
              </div>
            );
          })}
        </section>

        {/* ── LEDGER CARD (toolbar + filters + table + pagination) ─────── */}
        <section aria-label="Expense ledger" className="exp-ledger" style={{ ...cardSx, overflow: 'hidden' }}>
          {/* Card header */}
          <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderBottom: `1px solid ${UI.lineSoft}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: UI.brandSoft, border: `1px solid ${UI.brandLine}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><FileText style={{ width: 15, height: 15, color: UI.brand }} /></span>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: UI.ink }}>Expense Ledger</h2>
              <span style={{ fontSize: 12, color: UI.muted }}>
                <strong style={{ color: UI.ink }}>{paginatedExpenses.length}</strong> of <strong style={{ color: UI.ink }}>{finalExpenses.length}</strong> rows
              </span>
              {datePresetLabel && (
                <span style={badge(UI.brand, UI.brandSoft, UI.brandLine)}>{datePresetLabel}</span>
              )}
            </div>
            <div style={{ fontSize: 12, color: UI.muted }}>
              Filtered total <strong style={{ marginLeft: 6, fontSize: 16, color: UI.brandHover, fontVariantNumeric: 'tabular-nums' }}>Rs. {fmtAmt(totalStats.filteredSum)}</strong>
            </div>
          </div>

          {/* Toolbar */}
          <div className="exp-toolbar">
            <div style={{ position: 'relative', flex: '1 1 300px', minWidth: 220 }}>
              <Search style={{ width: 15, height: 15, color: UI.faint, position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                className="exp-search"
                type="text" placeholder="Search title, category, account, reference, ID..."
                aria-label="Search expenses"
                value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                style={{ paddingRight: searchTerm ? 34 : 12 }}
              />
              {searchTerm && (
                <button type="button" onClick={() => setSearchTerm('')} title="Clear search" aria-label="Clear search" style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, borderRadius: 6, background: UI.lineSoft, border: 'none', cursor: 'pointer', color: UI.muted, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                  <X style={{ width: 12, height: 12 }} />
                </button>
              )}
            </div>
            <div style={controlSx}>
              <ArrowUpDown style={{ width: 14, height: 14, color: UI.faint }} />
              <select value={`${sortBy}-${sortOrder}`} onChange={(e) => { const [f, o] = e.target.value.split('-'); setSortBy(f); setSortOrder(o); }} style={selectSx} aria-label="Sort">
                <option value="created_at-desc">Newest first</option>
                <option value="created_at-asc">Oldest first</option>
                <option value="exp_amount-desc">Amount: High–Low</option>
                <option value="exp_amount-asc">Amount: Low–High</option>
                <option value="exp_title-asc">Title: A–Z</option>
              </select>
            </div>
            <div style={controlSx}>
              <span style={{ color: UI.muted, fontWeight: 500 }}>Rows</span>
              <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} style={selectSx} aria-label="Rows per page">
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={0}>All</option>
              </select>
            </div>
          </div>

          {/* Filter bar — always visible, one click per filter */}
          <div className="exp-filterbar" role="region" aria-label="Filters">
            <div className="exp-fgroup">
              <span className="exp-flabel"><Filter style={{ width: 12, height: 12 }} /> Period</span>
              <div className="exp-quick" role="group" aria-label="Date range">
                {[{ id: 'today', label: 'Today' }, { id: 'week', label: '7 days' }, { id: 'month', label: 'This month' }, { id: 'all', label: 'All time' }, { id: 'custom', label: 'Custom' }].map((d) => (
                  <button key={d.id} type="button" className={`exp-quick-btn${datePreset === d.id ? ' is-active' : ''}`} aria-pressed={datePreset === d.id} onClick={() => { setDatePreset(d.id); setPage(1); }}>{d.label}</button>
                ))}
              </div>
            </div>
            <div className="exp-fgroup">
              <span className="exp-flabel">Method</span>
              <div className="exp-quick" role="group" aria-label="Payment method">
                {[{ id: 'ALL', label: 'All' }, { id: 'CASH', label: 'Cash' }, { id: 'BANK', label: 'Bank' }, { id: 'PARTIAL', label: 'Split' }].map((p) => (
                  <button key={p.id} type="button" className={`exp-quick-btn${paymentMethodFilter === p.id ? ' is-active' : ''}`} aria-pressed={paymentMethodFilter === p.id} onClick={() => { setPaymentMethodFilter(p.id); setPage(1); }}>{p.label}</button>
                ))}
              </div>
            </div>
            <div className="exp-fgroup">
              <span className="exp-flabel">Category</span>
              <div style={{ ...controlSx, padding: 0 }}>
                <select value={selectedExpenseType} onChange={(e) => { setSelectedExpenseType(e.target.value); setPage(1); }} aria-label="Category filter" style={{ ...selectSx, height: 34, padding: '0 10px', minWidth: 170, maxWidth: 240 }}>
                  <option value="">All categories ({expenseTitles.length})</option>
                  {expenseTitles.map((cat) => (<option key={cat.id} value={cat.id}>{cat.title}</option>))}
                </select>
              </div>
            </div>
            {datePreset === 'custom' && (
              <div className="exp-fgroup">
                <span className="exp-flabel">Range</span>
                <input type="date" lang="en-GB" className="exp-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date" style={{ height: 34, width: 'auto' }} />
                <span style={{ fontSize: 12, color: UI.faint }}>to</span>
                <input type="date" lang="en-GB" className="exp-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date" style={{ height: 34, width: 'auto' }} />
              </div>
            )}
            {isFiltered && (
              <button type="button" className="exp-btn exp-clear" onClick={clearFilters}>
                <X style={{ width: 13, height: 13 }} /> Reset filters
              </button>
            )}
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="exp-table">
              <thead>
                <tr>
                  {[
                    { label: '#', align: 'center', w: 48 },
                    { label: 'Date', align: 'left', w: 110 },
                    { label: 'Expense', align: 'left', w: 240 },
                    { label: 'Category', align: 'left', w: 140 },
                    { label: 'Method', align: 'left', w: 90 },
                    { label: 'Paid from', align: 'left', w: 200 },
                    { label: 'Reference', align: 'left', w: 110 },
                    { label: 'Amount', align: 'right', w: 130 },
                    { label: 'Actions', align: 'right', w: 100, srOnly: true },
                  ].map((col, i) => (
                    <th key={i} scope="col" style={{ position: 'sticky', top: 0, zIndex: 1, padding: '10px 12px', textAlign: col.align, fontSize: 11, fontWeight: 500, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.05em', background: UI.canvas, borderTop: `1px solid ${UI.lineSoft}`, borderBottom: `1px solid ${UI.line}`, whiteSpace: 'nowrap', minWidth: col.w }}>
                      {col.srOnly ? <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{col.label}</span> : col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="exp-empty-cell" style={{ padding: '56px 20px', textAlign: 'center' }}>
                      <div style={{ width: 48, height: 48, borderRadius: 12, background: UI.canvas, border: `1px solid ${UI.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                        <Receipt style={{ width: 22, height: 22, color: UI.faint }} />
                      </div>
                      <div style={{ fontWeight: 500, color: UI.ink, fontSize: 14 }}>No expenses found</div>
                      <div style={{ fontSize: 13, color: UI.muted, marginTop: 4 }}>{isFiltered ? 'Try adjusting or clearing your filters.' : 'Add your first expense to get started.'}</div>
                      {isFiltered ? (
                        <button type="button" className="exp-btn exp-btn-secondary" onClick={clearFilters} style={{ ...btnSecondary, marginTop: 14 }}>
                          <X style={{ width: 13, height: 13 }} /> Clear filters
                        </button>
                      ) : (
                        <button type="button" className="exp-btn exp-btn-primary" onClick={() => { setEditingExpense(null); setFormData(getDefaultFormData()); setCurrentView('create'); }} style={{ ...btnPrimary, marginTop: 14 }}>
                          <Plus style={{ width: 15, height: 15, strokeWidth: 2.5 }} /> Add Expense
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  paginatedExpenses.map((expense) => {
                    const cashAmt = parseFloat(expense.cash_amount || 0);
                    const bankAmt = parseFloat(expense.bank_amount || 0);
                    const isSplit = cashAmt > 0 && bankAmt > 0;
                    const isBank = !isSplit && (bankAmt > 0 || expense.paid_from_account?.cus_name?.toLowerCase().includes('bank'));
                    const td = { padding: '14px 12px', borderBottom: `1px solid ${UI.lineSoft}`, verticalAlign: 'middle', background: UI.surface };
                    return (
                      <tr key={expense.exp_id} className={`exp-row${expense._optimistic ? ' exp-row-optimistic' : ''}`}>
                        <td data-label="#" style={{ ...td, textAlign: 'center', fontSize: 12, color: UI.faint, fontVariantNumeric: 'tabular-nums' }}>{expense.sequentialId}</td>
                        <td data-label="Date" style={{ ...td, whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600, color: UI.ink, fontVariantNumeric: 'tabular-nums' }}>{formatDatePK(expense.payment_date || expense.created_at)}</div>
                        </td>
                        <td data-label="Expense" style={{ ...td, maxWidth: 260 }}>
                          <div style={{ minWidth: 0, maxWidth: '100%' }}>
                            <div style={{ fontWeight: 500, color: UI.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={expense.exp_title}>{expense.exp_title}</div>
                            {expense.exp_detail && <div style={{ fontSize: 12, color: UI.muted, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={expense.exp_detail}>{expense.exp_detail}</div>}
                          </div>
                        </td>
                        <td data-label="Category" style={td}>
                          {(() => { const [cfg, cbg, cbd] = catTone(expense.expense_title?.title || 'Uncategorized'); return <span style={badge(cfg, cbg, cbd)}>{expense.expense_title?.title || 'Uncategorized'}</span>; })()}
                        </td>
                        <td data-label="Method" style={td}>
                          {isSplit ? dotBadge(UI.split, UI.splitSoft, UI.splitLine, 'Split')
                            : isBank ? dotBadge(UI.bank, UI.bankSoft, UI.bankLine, 'Bank')
                              : dotBadge(UI.cash, UI.cashSoft, UI.cashLine, 'Cash')}
                        </td>
                        <td data-label="Paid from" style={{ ...td, maxWidth: 220 }}>
                          {isSplit ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, minWidth: 0, width: '100%' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <span style={{ color: UI.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ color: UI.cash, fontWeight: 500 }}>Cash</span> · {expense.paid_from_account?.cus_name || 'Cash'}</span>
                                <span style={{ fontVariantNumeric: 'tabular-nums', color: UI.muted, whiteSpace: 'nowrap' }}>{fmtAmt(cashAmt)}</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <span style={{ color: UI.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ color: UI.bank, fontWeight: 500 }}>Bank</span> · {expense.bank_account?.cus_name || 'Bank'}</span>
                                <span style={{ fontVariantNumeric: 'tabular-nums', color: UI.muted, whiteSpace: 'nowrap' }}>{fmtAmt(bankAmt)}</span>
                              </div>
                            </div>
                          ) : (
                            <div style={{ color: UI.text, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {isBank
                                ? (expense.bank_account?.cus_name || expense.paid_from_account?.cus_name || 'Bank Account')
                                : (expense.paid_from_account?.cus_name || 'Cash in Hand')}
                            </div>
                          )}
                        </td>
                        <td data-label="Reference" style={{ ...td, fontSize: 12, color: UI.muted, fontVariantNumeric: 'tabular-nums' }}>
                          {expense.payment_reference || <span style={{ color: '#cbd5e1' }}>—</span>}
                        </td>
                        <td data-label="Amount" style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <span>
                            <span style={{ fontSize: 11, color: UI.faint, marginRight: 4 }}>Rs.</span>
                            <span style={{ fontSize: 14, fontWeight: 600, color: UI.brandHover, fontVariantNumeric: 'tabular-nums' }}>{fmtAmt(expense.exp_amount)}</span>
                          </span>
                        </td>
                        <td data-label="" style={{ ...td, textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                            {[
                              { icon: <Eye style={{ width: 14, height: 14 }} />, onClick: () => setViewingVoucher(expense), title: 'View voucher', key: 'view', color: '#1d4ed8', bg: '#eff6ff', bd: '#bfdbfe' },
                              { icon: <Edit style={{ width: 14, height: 14 }} />, onClick: () => handleEdit(expense), title: 'Edit', key: 'edit', color: '#b45309', bg: '#fef3c7', bd: '#fcd34d' },
                              { icon: <Trash2 style={{ width: 14, height: 14 }} />, onClick: () => handleDelete(expense.exp_id), title: 'Delete', key: 'del', color: '#dc2626', bg: '#fee2e2', bd: '#fca5a5' },
                            ].map((b) => (
                              <button key={b.title} type="button" className={`exp-icon-btn exp-act-${b.key}`} onClick={b.onClick} title={b.title} aria-label={b.title}
                                style={{ width: 30, height: 30, borderRadius: 7, border: `1px solid ${b.bd}`, background: b.bg, color: b.color, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                {b.icon}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {paginatedExpenses.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={7} style={{ padding: '12px', background: UI.canvas, borderTop: `1px solid ${UI.line}`, fontSize: 12, color: UI.muted }}>
                      <strong style={{ color: UI.ink }}>Total</strong> · {finalExpenses.length} filtered entries
                      <span style={{ margin: '0 8px', color: '#cbd5e1' }}>|</span>
                      All-time <strong style={{ color: UI.text, fontVariantNumeric: 'tabular-nums' }}>Rs. {fmtAmt(totalStats.totalAmt)}</strong>
                    </td>
                    <td style={{ padding: '12px', background: UI.canvas, borderTop: `1px solid ${UI.line}`, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span style={{ fontSize: 11, color: UI.faint, marginRight: 4 }}>Rs.</span>
                      <span style={{ fontSize: 15, fontWeight: 600, color: UI.brandHover, fontVariantNumeric: 'tabular-nums' }}>{fmtAmt(totalStats.filteredSum)}</span>
                    </td>
                    <td style={{ background: UI.canvas, borderTop: `1px solid ${UI.line}` }} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Pagination */}
          {finalExpenses.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: `1px solid ${UI.lineSoft}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ fontSize: 12, color: UI.muted }}>
                Showing <strong style={{ color: UI.ink }}>{paginatedExpenses.length}</strong> of <strong style={{ color: UI.ink }}>{finalExpenses.length}</strong> · Page <strong style={{ color: UI.ink }}>{page}</strong> of <strong style={{ color: UI.ink }}>{totalPages}</strong>
              </div>
              {pageSize > 0 && totalPages > 1 && (
                <Pagination count={totalPages} page={page} onChange={(e, val) => setPage(val)} size="small" shape="rounded"
                  sx={{ '& .MuiPaginationItem-root': { fontWeight: 500, fontSize: 12 }, '& .Mui-selected': { backgroundColor: `${UI.brand} !important`, color: '#fff' } }} />
              )}
            </div>
          )}
        </section>
      </div>

      {/* ═════════════════════════ ADD / EDIT EXPENSE MODAL ══════════════════════ */}
      {currentView === 'create' && (
        <div className="exp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setCurrentView('list'); }}>
          <div className="exp-modal" role="dialog" aria-modal="true" aria-labelledby="exp-modal-title" style={{ maxWidth: 600 }}>
            {/* Header */}
            <div className="exp-modal-head exp-head-tint">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <span style={{ width: 36, height: 36, borderRadius: 9, background: 'linear-gradient(135deg, #e11d48, #9f1239)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Receipt style={{ width: 17, height: 17, color: '#fff' }} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h3 id="exp-modal-title" style={{ margin: 0, fontSize: 15, fontWeight: 600, color: UI.ink, letterSpacing: '-0.01em' }}>{editingExpense ? 'Edit expense' : 'Record new expense'}</h3>
                    <span style={badge(UI.brand, UI.brandSoft, UI.brandLine)}>{editingExpense ? `Voucher #${editingExpense.exp_id}` : 'New voucher'}</span>
                  </div>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: UI.muted }}>Post an expense to the cash or bank ledger.</p>
                </div>
              </div>
              <button type="button" className="exp-icon-btn" aria-label="Close" onClick={() => setCurrentView('list')} style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: UI.muted, flexShrink: 0 }}>
                <X style={{ width: 16, height: 16 }} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} id="expense-modal-form" className="exp-modal-body">

              {/* Section 1: Expense details */}
              <div>
                <SectionTitle icon={<FileText style={{ width: 12, height: 12 }} />}>Expense details</SectionTitle>
                <div className="exp-grid-2">
                  <Field label="Expense title" htmlFor="exp_title" required>
                    <input id="exp_title" className="exp-input" type="text" name="exp_title" value={formData.exp_title} onChange={handleInputChange} required placeholder="e.g. Office Rent" />
                  </Field>
                  <Field label="Category" required aside={
                    <button type="button" className="exp-link-btn" onClick={() => setShowTypeDialog(true)} style={{ color: UI.brand, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Plus style={{ width: 11, height: 11 }} /> New
                    </button>
                  }>
                    <Autocomplete
                      options={expenseTitles}
                      getOptionLabel={(option) => typeof option === 'string' ? option : option.title || ''}
                      value={expenseTitles.find((t) => String(t.id) === String(formData.exp_type)) || null}
                      onChange={(event, newValue) => setFormData((prev) => ({ ...prev, exp_type: newValue ? newValue.id : '' }))}
                      isOptionEqualToValue={(option, value) => option.id === value.id}
                      sx={acPaperSx}
                      renderInput={(params) => (
                        <TextField {...params} size="small" required={!formData.exp_type} fullWidth variant="outlined" placeholder="Select category" sx={acSx(UI.brand)} />
                      )} />
                  </Field>
                </div>

                <div className="exp-grid-2" style={{ marginTop: 14 }}>
                  <Field label="Amount (PKR)" htmlFor="exp_amount" required>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <span style={{ position: 'absolute', left: 12, fontSize: 12, fontWeight: 500, color: UI.faint, pointerEvents: 'none' }}>Rs.</span>
                      <input id="exp_amount" className="exp-input exp-input-num" type="number" step="0.01" min="0.01" name="exp_amount" value={formData.exp_amount} onChange={handleInputChange} required placeholder="0.00" style={{ paddingLeft: 38, fontSize: 14 }} />
                    </div>
                  </Field>
                  <Field label="Reference" htmlFor="payment_reference" optional>
                    <input id="payment_reference" className="exp-input" type="text" name="payment_reference" value={formData.payment_reference || ''} onChange={handleInputChange} placeholder="Cheque #, TXN ID..." />
                  </Field>
                </div>

                <div style={{ marginTop: 14 }}>
                  <Field label="Particulars / remarks" htmlFor="exp_detail" optional>
                    <input id="exp_detail" className="exp-input" type="text" name="exp_detail" value={formData.exp_detail} onChange={handleInputChange} placeholder="Additional details..." />
                  </Field>
                </div>
              </div>

              {/* Section 2: Disbursement channel */}
              <div>
                <SectionTitle icon={<Wallet style={{ width: 12, height: 12 }} />}>Disbursement channel</SectionTitle>

                <div className="exp-seg-wrap" role="tablist" aria-label="Payment method" style={{ marginBottom: 14 }}>
                  {methodOptions.map((m) => {
                    const active = formData.paymentMethod === m.id;
                    return (
                      <button key={m.id} type="button" role="tab" aria-selected={active} className="exp-seg"
                        onClick={() => setFormData((prev) => ({ ...prev, paymentMethod: m.id, paid_from_account_id: m.id === 'BANK' ? '' : getDefaultFormData().paid_from_account_id, bank_account_id: '', cash_amount: '', bank_amount: '' }))}
                        style={active ? { background: '#fff', color: m.tc, borderColor: UI.line, boxShadow: '0 1px 2px rgba(15,23,42,0.08)' } : undefined}>
                        {m.icon}{m.label}
                      </button>
                    );
                  })}
                </div>

                {/* Cash Account */}
                {formData.paymentMethod === 'CASH' && (
                  <div className="exp-panel" style={{ background: UI.cashSoft, borderColor: UI.cashLine }}>
                    <Field label="Cash account" required aside={<span style={badge(UI.cash, '#dcfce7', UI.cashLine)}>Cash drawer</span>}>
                      <Autocomplete
                        options={cashAccountsList}
                        getOptionLabel={accountLabel}
                        value={cashAccountsList.find((a) => a.cus_id.toString() === formData.paid_from_account_id) || null}
                        onChange={(event, newValue) => setFormData((prev) => ({ ...prev, paid_from_account_id: newValue ? newValue.cus_id.toString() : '' }))}
                        isOptionEqualToValue={(option, value) => option.cus_id === value.cus_id}
                        sx={acPaperSx}
                        renderInput={(params) => (
                          <TextField {...params} size="small" required={!formData.paid_from_account_id} fullWidth variant="outlined" placeholder="Select cash account" sx={acSx(UI.cash)} />
                        )} />
                    </Field>
                  </div>
                )}

                {/* Bank Account */}
                {formData.paymentMethod === 'BANK' && (
                  <div className="exp-panel" style={{ background: UI.bankSoft, borderColor: UI.bankLine }}>
                    <Field label="Bank account" required aside={<span style={badge(UI.bank, '#dbeafe', UI.bankLine)}>Bank transfer</span>}>
                      <Autocomplete
                        options={bankAccountsList}
                        getOptionLabel={accountLabel}
                        value={bankAccountsList.find((a) => a.cus_id.toString() === formData.bank_account_id) || null}
                        onChange={(event, newValue) => setFormData((prev) => ({ ...prev, bank_account_id: newValue ? newValue.cus_id.toString() : '' }))}
                        isOptionEqualToValue={(option, value) => option.cus_id === value.cus_id}
                        sx={acPaperSx}
                        renderInput={(params) => (
                          <TextField {...params} size="small" required={!formData.bank_account_id} fullWidth variant="outlined" placeholder="Select bank account" sx={acSx(UI.bank)} />
                        )} />
                    </Field>
                  </div>
                )}

                {/* Split Payment */}
                {formData.paymentMethod === 'PARTIAL' && (
                  <div className="exp-panel" style={{ background: UI.splitSoft, borderColor: UI.splitLine, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="exp-grid-2">
                      {/* Cash portion */}
                      <div className="exp-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: UI.cash }}>
                          <Banknote style={{ width: 13, height: 13 }} /> Cash portion
                        </div>
                        <Field label="Cash account" required>
                          <Autocomplete options={cashAccountsList} getOptionLabel={(a) => a.cus_name}
                            value={cashAccountsList.find((a) => a.cus_id.toString() === formData.paid_from_account_id) || null}
                            onChange={(event, newValue) => setFormData((prev) => ({ ...prev, paid_from_account_id: newValue ? newValue.cus_id.toString() : '' }))}
                            isOptionEqualToValue={(option, value) => option.cus_id === value.cus_id}
                            sx={acPaperSx}
                            renderInput={(params) => <TextField {...params} size="small" required={!formData.paid_from_account_id} fullWidth variant="outlined" placeholder="Select account" sx={acSx(UI.brand)} />} />
                        </Field>
                        <Field label="Cash amount" htmlFor="cash_amount" required aside={
                          parseFloat(formData.exp_amount || 0) > 0 && (
                            <button type="button" className="exp-link-btn" style={{ color: UI.split }} onClick={() => { const t = parseFloat(formData.exp_amount || 0); const b = parseFloat(formData.bank_amount || 0); setFormData((prev) => ({ ...prev, cash_amount: Math.max(0, t - b).toString() })); }}>Fill balance</button>
                          )
                        }>
                          <input id="cash_amount" className="exp-input exp-input-num" type="number" step="0.01" min="0.01" name="cash_amount" value={formData.cash_amount || ''} onChange={handleInputChange} required placeholder="0.00" />
                        </Field>
                      </div>
                      {/* Bank portion */}
                      <div className="exp-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: UI.bank }}>
                          <Building2 style={{ width: 13, height: 13 }} /> Bank portion
                        </div>
                        <Field label="Bank account" required>
                          <Autocomplete options={bankAccountsList} getOptionLabel={(a) => a.cus_name}
                            value={bankAccountsList.find((a) => a.cus_id.toString() === formData.bank_account_id) || null}
                            onChange={(event, newValue) => setFormData((prev) => ({ ...prev, bank_account_id: newValue ? newValue.cus_id.toString() : '' }))}
                            isOptionEqualToValue={(option, value) => option.cus_id === value.cus_id}
                            sx={acPaperSx}
                            renderInput={(params) => <TextField {...params} size="small" required={!formData.bank_account_id} fullWidth variant="outlined" placeholder="Select account" sx={acSx(UI.brand)} />} />
                        </Field>
                        <Field label="Bank amount" htmlFor="bank_amount" required aside={
                          parseFloat(formData.exp_amount || 0) > 0 && (
                            <button type="button" className="exp-link-btn" style={{ color: UI.split }} onClick={() => { const t = parseFloat(formData.exp_amount || 0); const c = parseFloat(formData.cash_amount || 0); setFormData((prev) => ({ ...prev, bank_amount: Math.max(0, t - c).toString() })); }}>Fill balance</button>
                          )
                        }>
                          <input id="bank_amount" className="exp-input exp-input-num" type="number" step="0.01" min="0.01" name="bank_amount" value={formData.bank_amount || ''} onChange={handleInputChange} required placeholder="0.00" />
                        </Field>
                      </div>
                    </div>

                    {/* Split balance status */}
                    {splitTotal > 0 && (
                      <div role="status" style={{ padding: '10px 12px', borderRadius: 8, background: '#fff', border: `1px solid ${splitBalanced ? UI.cashLine : splitOver ? UI.dangerLine : UI.warnLine}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                          {splitBalanced
                            ? <span style={{ fontSize: 12, fontWeight: 600, color: UI.cash, display: 'inline-flex', alignItems: 'center', gap: 5 }}><CheckCircle2 style={{ width: 14, height: 14 }} /> Fully balanced</span>
                            : splitOver
                              ? <span style={{ fontSize: 12, fontWeight: 600, color: UI.danger, display: 'inline-flex', alignItems: 'center', gap: 5 }}><AlertCircle style={{ width: 14, height: 14 }} /> Over-allocated by Rs. {fmtAmt(Math.abs(splitRemaining))}</span>
                              : <span style={{ fontSize: 12, fontWeight: 600, color: UI.warn, display: 'inline-flex', alignItems: 'center', gap: 5 }}><AlertCircle style={{ width: 14, height: 14 }} /> Remaining Rs. {fmtAmt(splitRemaining)}</span>}
                          <span style={{ fontSize: 12, fontWeight: 500, color: UI.muted, fontVariantNumeric: 'tabular-nums' }}>Rs. {fmtAmt(splitCash + splitBank)} / Rs. {fmtAmt(splitTotal)}</span>
                        </div>
                        <div className="exp-meter"><div style={{ width: `${splitPct}%`, background: splitBalanced ? UI.cash : splitOver ? UI.danger : '#f59e0b' }} /></div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>

            {/* Footer */}
            <div className="exp-modal-foot">
              <div style={{ fontSize: 12, color: UI.muted }}>
                Total outflow <strong style={{ marginLeft: 6, fontSize: 16, fontWeight: 600, color: UI.ink, fontVariantNumeric: 'tabular-nums' }}>Rs. {fmtAmt(formData.exp_amount || 0)}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="exp-btn exp-btn-secondary" onClick={() => setCurrentView('list')} style={btnSecondary}>Cancel</button>
                <button type="submit" form="expense-modal-form" className="exp-btn exp-btn-primary" style={btnPrimary}>
                  <Receipt style={{ width: 14, height: 14 }} />
                  {editingExpense ? 'Update expense' : 'Save expense'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════ VIEW VOUCHER MODAL (RECEIPT) ═══════════════════════════ */}
      {viewingVoucher && (
        <div className="exp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setViewingVoucher(null); }}>
          <div className="exp-modal" role="dialog" aria-modal="true" aria-labelledby="exp-voucher-title" style={{ maxWidth: 560, width: 'min(560px, 96vw)' }}>
            <div className="exp-receipt-scroll">
              <div id="printable-expense-voucher" className="exp-receipt">
                {/* Burgundy header band with Company Urdu Header */}
                <div className="exp-receipt-band">
                  <button type="button" className="exp-no-print exp-receipt-close" aria-label="Close" onClick={() => setViewingVoucher(null)}>
                    <X style={{ width: 16, height: 16 }} />
                  </button>
                  <div className="exp-receipt-company-ur nastaliq-text">{COMPANY.nameUr}</div>
                  <div className="exp-receipt-addr-ur nastaliq-text">{COMPANY.addressUr}</div>
                  <div className="exp-receipt-phone">Ph:- {COMPANY.phones.join(', ')}</div>
                  <div className="exp-receipt-divider" />
                  <h3 id="exp-voucher-title" className="exp-receipt-kicker">Expense Voucher</h3>
                  <div className="exp-receipt-sub">Official disbursement record</div>
                </div>
                <div className="exp-gold-line" />

                <div className="exp-receipt-paper">
                  {/* Amount */}
                  <div style={{ textAlign: 'center', position: 'relative', padding: '2px 0 10px' }}>
                    <div className="exp-receipt-label">Amount disbursed</div>
                    <div className="exp-receipt-amount"><span>Rs.</span>{fmtAmt(viewingVoucher.exp_amount)}</div>
                    <div className="exp-stamp">Paid</div>
                  </div>

                  {/* Voucher meta */}
                  <div className="exp-receipt-meta">
                    <div>
                      <div className="exp-receipt-label">Voucher no.</div>
                      <div className="exp-receipt-value">#{viewingVoucher.exp_id}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="exp-receipt-label">Date</div>
                      <div className="exp-receipt-value">{formatDatePK(viewingVoucher.payment_date || viewingVoucher.created_at)}</div>
                    </div>
                  </div>

                  <div className="exp-tear" />

                  {/* Details */}
                  {[
                    { label: 'Expense title', value: <strong style={{ color: UI.ink, textAlign: 'right' }}>{viewingVoucher.exp_title}</strong> },
                    { label: 'Category', value: (() => { const [cfg, cbg, cbd] = catTone(viewingVoucher.expense_title?.title || 'Uncategorized'); return <span style={badge(cfg, cbg, cbd)}>{viewingVoucher.expense_title?.title || 'Uncategorized'}</span>; })() },
                    { label: 'Timestamp', value: <span style={{ color: UI.ink, fontVariantNumeric: 'tabular-nums' }}>{formatDateTimePK(viewingVoucher.payment_date || viewingVoucher.created_at)}</span> },
                    ...(viewingVoucher.payment_reference ? [{ label: 'Reference', value: <span style={{ fontWeight: 500, color: UI.ink, background: UI.lineSoft, padding: '2px 8px', borderRadius: 6, border: `1px solid ${UI.line}`, fontVariantNumeric: 'tabular-nums' }}>{viewingVoucher.payment_reference}</span> }] : []),
                  ].map((row, i) => (
                    <div key={i} className="exp-voucher-row">
                      <span style={{ color: UI.muted }}>{row.label}</span>
                      {row.value}
                    </div>
                  ))}

                  {/* Payment lines */}
                  <div style={{ marginTop: 12 }}>
                    <div className="exp-receipt-label" style={{ marginBottom: 4 }}>Payment breakdown</div>
                    {(() => {
                      const cAmt = parseFloat(viewingVoucher.cash_amount || 0);
                      const bAmt = parseFloat(viewingVoucher.bank_amount || 0);
                      const line = (fg, tag, name, amt) => (
                        <div className="exp-pay-line">
                          <span style={{ color: fg, fontWeight: 600 }}>{tag}</span>
                          <span className="exp-pay-name">{name}</span>
                          <span className="exp-pay-dots" />
                          <span style={{ fontVariantNumeric: 'tabular-nums', color: UI.ink, fontWeight: 500 }}>Rs. {fmtAmt(amt)}</span>
                        </div>
                      );
                      if (cAmt > 0 && bAmt > 0) return (
                        <>
                          {line(UI.cash, 'Cash', viewingVoucher.paid_from_account?.cus_name || 'Cash', cAmt)}
                          {line(UI.bank, 'Bank', viewingVoucher.bank_account?.cus_name || 'Bank', bAmt)}
                        </>
                      );
                      if (bAmt > 0 || viewingVoucher.paid_from_account?.cus_name?.toLowerCase().includes('bank')) return line(UI.bank, 'Bank', viewingVoucher.bank_account?.cus_name || viewingVoucher.paid_from_account?.cus_name, viewingVoucher.exp_amount);
                      return line(UI.cash, 'Cash', viewingVoucher.paid_from_account?.cus_name || 'Cash in Hand', viewingVoucher.exp_amount);
                    })()}
                    <div className="exp-total-line">
                      <span>Total paid</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>Rs. {fmtAmt(viewingVoucher.exp_amount)}</span>
                    </div>
                  </div>

                  {viewingVoucher.exp_detail && (
                    <div style={{ marginTop: 18 }}>
                      <div className="exp-receipt-label" style={{ marginBottom: 6 }}>Particulars / remarks</div>
                      <p className="exp-remarks">{viewingVoucher.exp_detail}</p>
                    </div>
                  )}

                  {/* Signatures */}
                  <div className="exp-sign-row">
                    <div>
                      <div className="exp-estamp-wrap">
                        <div className="exp-estamp">
                          <span className="exp-estamp-tag">★ E-Verified ★</span>
                          <span className="exp-estamp-name">
                            {(() => {
                              if (viewingVoucher.updated_by_user?.full_name) return viewingVoucher.updated_by_user.full_name;
                              try {
                                const u = JSON.parse(localStorage.getItem('user') || '{}');
                                if (u?.full_name) return u.full_name;
                              } catch {}
                              return 'Authorized Staff';
                            })()}
                          </span>
                          <span className="exp-estamp-date">{formatDatePK(viewingVoucher.payment_date || viewingVoucher.created_at)}</span>
                        </div>
                      </div>
                      <div className="exp-sign-line" />
                      Prepared by
                    </div>
                    <div>
                      <div className="exp-sign-line" />
                      Approved by
                    </div>
                  </div>
                  <div className="exp-receipt-foot">Generated from the Expense Register</div>
                </div>
              </div>
            </div>

            <div className="exp-modal-foot">
              <button type="button" className="exp-btn exp-btn-secondary" onClick={() => window.print()} style={btnSecondary}>
                <Printer style={{ width: 14, height: 14 }} /> Print A5
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="exp-btn exp-btn-secondary" onClick={() => { const toEdit = viewingVoucher; setViewingVoucher(null); handleEdit(toEdit); }} style={btnSecondary}>
                  <Edit style={{ width: 14, height: 14, color: UI.brand }} /> Edit
                </button>
                <button type="button" className="exp-btn exp-btn-primary" onClick={() => setViewingVoucher(null)} style={btnPrimary}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════ ADD CATEGORY DIALOG ═══════════════════════ */}
      <Dialog open={showTypeDialog} onClose={() => setShowTypeDialog(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: '14px', overflow: 'hidden', boxShadow: '0 24px 64px rgba(15,23,42,0.22)' } }}>
        <DialogTitle sx={{ m: 0, p: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${UI.lineSoft}` }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <span style={{ width: 32, height: 32, borderRadius: 8, background: 'linear-gradient(135deg, #e11d48, #9f1239)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <Tag style={{ color: '#fff', width: 15, height: 15 }} />
            </span>
            <Typography component="span" sx={{ fontWeight: 600, fontSize: '0.95rem', color: UI.ink }}>Add expense category</Typography>
          </Box>
          <IconButton onClick={() => setShowTypeDialog(false)} size="small" aria-label="Close"><X size={16} color={UI.muted} /></IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: '20px !important' }}>
          <TextField fullWidth autoFocus label="Category title *" value={newTypeName} onChange={(e) => setNewTypeName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateType(); } }}
            placeholder="e.g., Office Rent, Electricity, Fuel" size="small" variant="outlined"
            helperText="Press Enter to save"
            sx={{ mt: 0.5, '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: 13, '& fieldset': { borderColor: UI.line }, '&.Mui-focused fieldset': { borderColor: UI.ink, borderWidth: 1 } }, '& .MuiInputLabel-root.Mui-focused': { color: UI.ink } }} />
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${UI.lineSoft}`, background: UI.canvas, gap: 1 }}>
          <Button onClick={() => setShowTypeDialog(false)} size="small" variant="outlined"
            sx={{ height: 36, borderRadius: '8px', fontSize: 13, textTransform: 'none', fontWeight: 500, borderColor: UI.line, color: UI.text, background: '#fff', '&:hover': { borderColor: '#cbd5e1', background: UI.canvas } }}>Cancel</Button>
          <Button onClick={handleCreateType} disabled={isSubmittingType || !newTypeName.trim()} size="small" variant="contained" disableElevation
            sx={{ height: 36, borderRadius: '8px', fontSize: 13, textTransform: 'none', fontWeight: 500, background: UI.brand, '&:hover': { background: UI.brandHover } }}>
            {isSubmittingType ? 'Saving...' : 'Save category'}
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}