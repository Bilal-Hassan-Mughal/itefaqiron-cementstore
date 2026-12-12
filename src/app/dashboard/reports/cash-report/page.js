'use client';

import { TailwindDateInput } from '../../components/date-filter-input';
import { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  Download,
  Printer,
  Search,
  Banknote,
  TrendingUp,
  TrendingDown,
  Calendar,
  ArrowUpDown,
  Filter,
  PlusCircle,
  MinusCircle,
  FileText,
  DollarSign,
  Star,
  X,
  UserCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import DashboardLayout from '../../components/dashboard-layout';
import { openAccountLedgerTab, FINANCE_LEDGER_PATH } from '@/lib/ledger-tabs';
import {
  collectBoldAccountTerms,
  buildAccountTermCustomerMap,
} from '@/lib/report-account-links';

const fmtAmt = (val) => {
  const n = parseFloat(val || 0);
  if (n % 1 === 0) return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatUserRoleLabel = (role) => {
  if (!role) return '';
  return String(role)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

const getPostedBySearchText = (entry) => {
  const u = entry?.updated_by_user;
  if (!u) return '';
  const role = formatUserRoleLabel(u.role);
  return `${u.full_name || ''} ${role}`.trim().toLowerCase();
};

// Map ledger amounts to correct debit/credit columns based on entry values
const getLedgerEntryDisplayAmounts = (entry) => {
  return {
    debit: parseFloat(entry.debit_amount || 0),
    credit: parseFloat(entry.credit_amount || 0)
  };
};

function excludeMemoFromBankCashSummary(entries) {
  return entries.filter((e) => {
    const det = e.details || '';
    if (!det.includes('no receivable change')) return true;
    const d = parseFloat(e.debit_amount || 0);
    const c = parseFloat(e.credit_amount || 0);
    if (d > 0 && c > 0 && Math.abs(d - c) < 0.02) return false;
    return true;
  });
}

export default function CashReport() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);
  const today = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' (newest first) or 'asc' (oldest first)
  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL', 'DEBIT', 'CREDIT'
  const [postedByFilter, setPostedByFilter] = useState('ALL'); // ALL | user_id | none
  const [highlightedRowIds, setHighlightedRowIds] = useState(new Set());
  const [onlyHighlighted, setOnlyHighlighted] = useState(false);
  const [selectedEntryId, setSelectedEntryId] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const listContainerRef = useRef(null);
  const rowRefs = useRef({});
  const userCarouselRef = useRef(null);

  const scrollUserCarousel = (direction) => {
    const el = userCarouselRef.current;
    if (!el) return;
    const step = Math.max(280, Math.floor(el.clientWidth * 0.75));
    el.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        setCurrentUser(u);
      } catch (e) {}
    }
  }, []);

  useEffect(() => {
    fetch('/api/customers?dropdown=true')
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => setCustomers(Array.isArray(data) ? data : []))
      .catch(() => setCustomers([]));
  }, []);

  // Auto-fetch report when dates are set
  useEffect(() => {
    if (startDate && endDate) {
      fetchReport();
    }
  }, [startDate, endDate]);

  const fetchReport = async () => {
    if (!startDate || !endDate) return;
    try {
      setLoading(true);
      const response = await fetch(`/api/reports?type=cash-report&startDate=${startDate}&endDate=${endDate}`);
      const data = await response.json();
      if (response.ok) {
        let filteredData = { ...data };
        if (filteredData.ledgerEntries && Array.isArray(filteredData.ledgerEntries)) {
          filteredData.ledgerEntries = [...filteredData.ledgerEntries].sort((a, b) => {
            const timeDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            if (timeDiff !== 0) return timeDiff;
            const billA = parseInt(String(a.bill_no || '').replace(/\D/g, '')) || 0;
            const billB = parseInt(String(b.bill_no || '').replace(/\D/g, '')) || 0;
            if (billA !== billB) return billA - billB;
            return a.l_id - b.l_id;
          });
        }
        setReportData(filteredData);
        setPostedByFilter('ALL');
      }
    } catch (error) {
      console.error('Error fetching cash report:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => window.print();

  const formatCurrency = (amount) => {
    const num = parseFloat(amount) || 0;
    return num.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });
  };

  const setDatePreset = (preset) => {
    const now = new Date();
    if (preset === 'today') {
      const d = now.toISOString().split('T')[0];
      setStartDate(d);
      setEndDate(d);
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const d = y.toISOString().split('T')[0];
      setStartDate(d);
      setEndDate(d);
    } else if (preset === 'thisWeek') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(now.setDate(diff)).toISOString().split('T')[0];
      setStartDate(monday);
      setEndDate(today);
    } else if (preset === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(firstDay);
      setEndDate(today);
    }
  };

  const handleExport = () => {
    if (!reportData) return;
    let csv = 'CASH BOOK REPORT\n';
    csv += `Period: ${formatDate(startDate)} to ${formatDate(endDate)}\n\n`;
    csv += 'S.No,Date,Type,Account Title,Posted By,Role,Description,Bill No,Debit (Cash In),Credit (Cash Out),Running Balance\n';
    (reportData.ledgerEntries || []).forEach((entry, i) => {
      const displayAmts = getLedgerEntryDisplayAmounts(entry);
      const isDebit = displayAmts.debit > 0;
      const poster = entry.updated_by_user?.full_name || '-';
      const role = entry.updated_by_user?.role ? formatUserRoleLabel(entry.updated_by_user.role) : '-';
      csv += `${i + 1},${formatDate(entry.created_at)},${isDebit ? 'Cash In' : 'Cash Out'},"${entry.customer?.cus_name || '-'}","${poster}","${role}","${entry.details || '-'}","${entry.bill_no || '-'}","${formatCurrency(displayAmts.debit)}","${formatCurrency(displayAmts.credit)}","${formatCurrency(entry.closing_balance)}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cash-book-${startDate}-to-${endDate}.csv`;
    a.click();
  };

  const openingBalance = reportData?.summary?.openingBalance !== undefined
    ? parseFloat(reportData.summary.openingBalance || 0)
    : (reportData?.ledgerEntries?.[0] ? parseFloat(reportData.ledgerEntries[0].opening_balance || 0) : 0);

  const closingBalance = reportData?.summary?.closingBalance !== undefined
    ? parseFloat(reportData.summary.closingBalance || 0)
    : (reportData?.ledgerEntries?.length > 0
        ? parseFloat(reportData.ledgerEntries[reportData.ledgerEntries.length - 1].closing_balance || 0)
        : openingBalance);

  const totalDebit = parseFloat(reportData?.summary?.totalLedgerDebit || 0);
  const totalCredit = parseFloat(reportData?.summary?.totalLedgerCredit || 0);
  const netCashFlow = totalDebit - totalCredit;

  const ensureVisibleInContainer = (el) => {
    const container = listContainerRef.current;
    if (!container || !el) return;
    const elTop = el.offsetTop;
    const elBottom = elTop + el.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = container.scrollTop + container.clientHeight;
    if (elTop < viewTop) {
      container.scrollTop = elTop - 8;
    } else if (elBottom > viewBottom) {
      container.scrollTop = elBottom - container.clientHeight + 8;
    }
  };

  const toggleHighlightRow = (l_id, e) => {
    if (e) e.stopPropagation();
    setHighlightedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(l_id)) {
        next.delete(l_id);
      } else {
        next.add(l_id);
      }
      return next;
    });
  };

  const clearHighlights = () => {
    setHighlightedRowIds(new Set());
    setOnlyHighlighted(false);
  };

  const renderHighlightedText = (text, query) => {
    if (text === null || text === undefined || text === '') return '-';
    const str = String(text);
    if (!query) return str;
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = str.split(new RegExp(`(${escapedQuery})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={i} className="bg-amber-200 text-amber-950 font-bold px-1 py-0.5 rounded shadow-2xs">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const handleOpenAccountLedger = (cusId, cusName, e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!openAccountLedgerTab(cusId, cusName)) return;
    router.push(FINANCE_LEDGER_PATH);
  };

  const renderAccountLink = (customer, content, key) => {
    if (!customer?.cus_id) {
      return (
        <strong key={key} className="font-extrabold text-slate-900">
          {content}
        </strong>
      );
    }
    return (
      <button
        key={key}
        type="button"
        onClick={(e) => handleOpenAccountLedger(customer.cus_id, customer.cus_name, e)}
        className="font-extrabold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer bg-transparent border-0 p-0 inline text-left"
        title={`Open ledger: ${customer.cus_name}`}
      >
        {content}
      </button>
    );
  };

  const renderDescriptionWithBoldAccounts = (entry, query) => {
    const text = entry.details;
    if (text === null || text === undefined || text === '') return '-';

    const str = String(text);
    const terms = collectBoldAccountTerms(entry);
    if (!terms.length) return renderHighlightedText(str, query);

    const termMap = buildAccountTermCustomerMap(entry, customers);
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const parts = str.split(new RegExp(`(${escaped.join('|')})`, 'gi'));

    return parts.map((part, i) => {
      if (!part) return null;
      const isAccount = terms.some((t) => t.toLowerCase() === part.toLowerCase());
      const content = query ? renderHighlightedText(part, query) : part;
      if (!isAccount) return <span key={i}>{content}</span>;
      const customer = termMap.get(part.toLowerCase());
      return renderAccountLink(customer, content, i);
    });
  };

  const renderAccountTitleCell = (entry) => {
    const title = entry.customer?.cus_name || 'General Cash';
    const content = renderHighlightedText(title, searchQuery);
    if (!entry.customer?.cus_id) {
      return <span className="font-bold text-slate-900">{content}</span>;
    }
    return renderAccountLink(entry.customer, content, `title-${entry.l_id}`);
  };

  const renderPostedByCell = (entry) => {
    const u = entry.updated_by_user;
    if (!u?.full_name) {
      return <span className="text-slate-400">—</span>;
    }
    const roleLabel = formatUserRoleLabel(u.role);
    return (
      <div className="min-w-[6.5rem] max-w-[9rem]">
        <div className="text-[13px] font-semibold text-slate-900 leading-snug">
          {renderHighlightedText(u.full_name, searchQuery)}
        </div>
        {roleLabel ? (
          <div className="text-[9px] font-extrabold uppercase tracking-widest text-violet-600 mt-1">
            {renderHighlightedText(roleLabel, searchQuery)}
          </div>
        ) : null}
      </div>
    );
  };

  // Screen entries ordering & filtering
  const allEntries = reportData?.ledgerEntries || [];

  const postedByOptions = useMemo(() => {
    const map = new Map();
    for (const entry of allEntries) {
      const u = entry.updated_by_user;
      const key = u?.user_id != null ? String(u.user_id) : 'none';
      if (!map.has(key)) {
        map.set(key, {
          key,
          full_name: u?.full_name || 'Unknown / Not recorded',
          role: u?.role || null,
          count: 0,
        });
      }
      map.get(key).count += 1;
    }
    return Array.from(map.values()).sort((a, b) =>
      a.full_name.localeCompare(b.full_name, undefined, { sensitivity: 'base' })
    );
  }, [allEntries]);

  const entryMatchesPostedByFilter = (entry) => {
    if (postedByFilter === 'ALL') return true;
    const uid = entry.updated_by_user?.user_id;
    if (postedByFilter === 'none') return uid == null;
    return uid != null && String(uid) === postedByFilter;
  };

  const filteredEntries = allEntries.filter((entry) => {
    const displayAmts = getLedgerEntryDisplayAmounts(entry);
    const matchesSearch =
      !searchQuery ||
      (entry.customer?.cus_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.details || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.bill_no || '').toString().toLowerCase().includes(searchQuery.toLowerCase()) ||
      getPostedBySearchText(entry).includes(searchQuery.toLowerCase());

    const isDebit = displayAmts.debit > 0;
    const matchesType =
      typeFilter === 'ALL' ||
      (typeFilter === 'DEBIT' && isDebit) ||
      (typeFilter === 'CREDIT' && !isDebit);

    const matchesHighlight = !onlyHighlighted || highlightedRowIds.has(entry.l_id);
    const matchesPostedBy = entryMatchesPostedByFilter(entry);

    return matchesSearch && matchesType && matchesHighlight && matchesPostedBy;
  });

  const displayedEntries = sortOrder === 'desc' ? [...filteredEntries].reverse() : filteredEntries;

  const sumEntriesDebit = (entries) =>
    entries.reduce((acc, e) => acc + getLedgerEntryDisplayAmounts(e).debit, 0);
  const sumEntriesCredit = (entries) =>
    entries.reduce((acc, e) => acc + getLedgerEntryDisplayAmounts(e).credit, 0);

  const selectedPosterOption =
    postedByFilter === 'ALL'
      ? null
      : postedByOptions.find((o) => o.key === postedByFilter) || null;

  const postedByPersonEntries = useMemo(() => {
    if (postedByFilter === 'ALL') return [];
    return allEntries.filter((e) => entryMatchesPostedByFilter(e));
  }, [allEntries, postedByFilter]);

  const personCashIn = sumEntriesDebit(postedByPersonEntries);
  const personCashOut = sumEntriesCredit(postedByPersonEntries);
  const personNetFlow = personCashIn - personCashOut;

  const statsCashIn = postedByFilter !== 'ALL' ? personCashIn : totalDebit;
  const statsCashOut = postedByFilter !== 'ALL' ? personCashOut : totalCredit;
  const statsNetFlow = postedByFilter !== 'ALL' ? personNetFlow : netCashFlow;

  const visibleCashIn = sumEntriesDebit(displayedEntries);
  const visibleCashOut = sumEntriesCredit(displayedEntries);

  // User-wise cash collection summary — respects selected date range & active report filters
  const userWiseCashSummary = useMemo(() => {
    const sourceEntries = excludeMemoFromBankCashSummary(filteredEntries);
    const map = new Map();

    for (const entry of sourceEntries) {
      const u = entry.updated_by_user;
      const key = u?.user_id != null ? String(u.user_id) : 'none';
      const { debit, credit } = getLedgerEntryDisplayAmounts(entry);

      if (!map.has(key)) {
        map.set(key, {
          key,
          userId: u?.user_id ?? null,
          full_name: u?.full_name || 'Unassigned / Not Recorded',
          role: u?.role || null,
          cashIn: 0,
          cashOut: 0,
          netCash: 0,
          inCount: 0,
          outCount: 0,
          entryCount: 0,
        });
      }

      const rec = map.get(key);
      rec.cashIn += debit;
      rec.cashOut += credit;
      rec.netCash = rec.cashIn - rec.cashOut;
      if (debit > 0) rec.inCount += 1;
      if (credit > 0) rec.outCount += 1;
      rec.entryCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.cashIn !== a.cashIn) return b.cashIn - a.cashIn;
      if (b.entryCount !== a.entryCount) return b.entryCount - a.entryCount;
      return a.full_name.localeCompare(b.full_name, undefined, { sensitivity: 'base' });
    });
  }, [filteredEntries]);

  const userWiseTotalCashIn = useMemo(
    () => userWiseCashSummary.reduce((sum, u) => sum + u.cashIn, 0),
    [userWiseCashSummary]
  );
  const userWiseTotalCashOut = useMemo(
    () => userWiseCashSummary.reduce((sum, u) => sum + u.cashOut, 0),
    [userWiseCashSummary]
  );
  const userWiseTotalInHand = userWiseTotalCashIn - userWiseTotalCashOut;
  const hasExtraTableFilters = Boolean(searchQuery) || typeFilter !== 'ALL' || onlyHighlighted;
  const footerCashIn =
    postedByFilter !== 'ALL' && !hasExtraTableFilters ? personCashIn : visibleCashIn;
  const footerCashOut =
    postedByFilter !== 'ALL' && !hasExtraTableFilters ? personCashOut : visibleCashOut;

  const posterStatsSubtitle =
    selectedPosterOption != null
      ? `${selectedPosterOption.full_name}${
          selectedPosterOption.role ? ` (${formatUserRoleLabel(selectedPosterOption.role)})` : ''
        } · ${postedByPersonEntries.length} entries in period`
      : '';

  useEffect(() => {
    if (selectedEntryId && !displayedEntries.some((e) => e.l_id === selectedEntryId)) {
      setSelectedEntryId(null);
    }
  }, [displayedEntries, selectedEntryId]);

  const handleListKeyDown = (e) => {
    if (!displayedEntries.length) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();

    const currentIdx = selectedEntryId
      ? displayedEntries.findIndex((entry) => entry.l_id === selectedEntryId)
      : -1;

    let nextIdx = currentIdx;
    if (e.key === 'ArrowDown') {
      nextIdx = currentIdx < 0 ? 0 : Math.min(currentIdx + 1, displayedEntries.length - 1);
    } else {
      nextIdx = currentIdx < 0 ? displayedEntries.length - 1 : Math.max(currentIdx - 1, 0);
    }

    const entry = displayedEntries[nextIdx];
    if (!entry) return;

    setSelectedEntryId(entry.l_id);
    const el = rowRefs.current[entry.l_id];
    if (el?.focus) {
      el.focus({ preventScroll: true });
      ensureVisibleInContainer(el);
    }
  };

  const selectEntry = (l_id) => {
    setSelectedEntryId(l_id);
    listContainerRef.current?.focus({ preventScroll: true });
  };

  return (
    <DashboardLayout>
      <div className="h-full flex flex-col bg-[#eef2f6] print:bg-white overflow-hidden">
        {/* Screen Header */}
        <div className="flex-shrink-0 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white px-4 sm:px-6 py-4 shadow-md border-b border-white/5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => router.push('/dashboard/reports')}
                className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl transition-all duration-200 border border-white/10"
              >
                <ArrowLeft className="w-5 h-5 text-white" />
              </button>
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-white/15 rounded-2xl backdrop-blur-md border border-white/10 shadow-inner">
                  <Banknote className="w-6 h-6 text-emerald-200" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">Cash Book Report</h1>
                  <p className="text-slate-300 text-[11px] font-medium mt-0.5">Cash inflows, outflows, and running balance</p>
                </div>
              </div>
            </div>
            {reportData && (
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleExport}
                  className="flex items-center px-4 py-2.5 bg-emerald-600/80 hover:bg-emerald-600 rounded-xl text-xs font-semibold tracking-wide transition-all shadow-sm border border-emerald-400/30"
                >
                  <Download className="w-4 h-4 mr-2" /> Export CSV
                </button>
                <button
                  onClick={handlePrint}
                  className="flex items-center px-4 py-2.5 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-semibold tracking-wide transition-all shadow-sm border border-white/20"
                >
                  <Printer className="w-4 h-4 mr-2" /> Print Cash Book
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filters & Control Toolbar */}
        <div className="flex-shrink-0 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 py-3.5 shadow-sm print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-[100%]">
            {/* Left: Date Selector & Quick Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-50 border border-slate-300 rounded-xl p-1.5 shadow-inner">
                <div className="flex items-center px-2">
                  <Calendar className="w-4 h-4 text-slate-400 mr-2" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Dates:</span>
                </div>
                <TailwindDateInput value={startDate} onChange={setStartDate} />
                <span className="text-slate-400 text-xs px-1.5 font-medium">to</span>
                <TailwindDateInput value={endDate} onChange={setEndDate} />
              </div>

              {/* Quick Presets */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  onClick={() => setDatePreset('today')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${startDate === today && endDate === today ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                  Today
                </button>
                <button
                  onClick={() => setDatePreset('yesterday')}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg transition-all"
                >
                  Yesterday
                </button>
                <button
                  onClick={() => setDatePreset('thisWeek')}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg transition-all"
                >
                  This Week
                </button>
                <button
                  onClick={() => setDatePreset('thisMonth')}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg transition-all"
                >
                  This Month
                </button>
              </div>

              <button
                onClick={fetchReport}
                disabled={loading}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2"
              >
                {loading ? 'Fetching...' : 'Generate Report'}
              </button>
            </div>

            {/* Right: Search & View Options */}
            {reportData && (
              <div className="flex items-center gap-2.5">
                {/* Type & Highlight Filters */}
                <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs gap-0.5">
                  <button
                    onClick={() => { setTypeFilter('ALL'); setOnlyHighlighted(false); }}
                    className={`px-3 py-1 font-semibold rounded-lg transition-all ${typeFilter === 'ALL' && !onlyHighlighted ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => { setTypeFilter('DEBIT'); setOnlyHighlighted(false); }}
                    className={`px-3 py-1 font-semibold rounded-lg transition-all ${typeFilter === 'DEBIT' && !onlyHighlighted ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-50'}`}
                  >
                    Cash In
                  </button>
                  <button
                    onClick={() => { setTypeFilter('CREDIT'); setOnlyHighlighted(false); }}
                    className={`px-3 py-1 font-semibold rounded-lg transition-all ${typeFilter === 'CREDIT' && !onlyHighlighted ? 'bg-rose-600 text-white shadow-xs' : 'text-rose-700 hover:bg-rose-50'}`}
                  >
                    Cash Out
                  </button>
                  <button
                    onClick={() => setOnlyHighlighted(prev => !prev)}
                    className={`px-3 py-1 font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                      onlyHighlighted
                        ? 'bg-amber-500 text-white shadow-xs'
                        : highlightedRowIds.size > 0
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${onlyHighlighted ? 'fill-white text-white' : highlightedRowIds.size > 0 ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                    <span>Starred ({highlightedRowIds.size})</span>
                  </button>
                </div>

                {highlightedRowIds.size > 0 && (
                  <button
                    onClick={clearHighlights}
                    title="Clear all highlighted rows"
                    className="px-2.5 py-1 text-xs font-semibold text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg border border-amber-200 transition-all flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear Highlights</span>
                  </button>
                )}

                <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl pl-2 pr-1 py-0.5 shadow-xs max-w-[min(100%,16rem)]">
                  <UserCircle className="w-4 h-4 text-violet-600 shrink-0" aria-hidden />
                  <select
                    value={postedByFilter}
                    onChange={(e) => setPostedByFilter(e.target.value)}
                    title="Filter by staff who posted this cash entry"
                    className="w-full min-w-0 bg-transparent border-0 text-xs font-semibold text-slate-800 py-1 pr-6 focus:ring-0 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">Posted by: All staff</option>
                    {postedByOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.full_name}
                        {opt.role ? ` (${formatUserRoleLabel(opt.role)})` : ''}
                        {' — '}
                        {opt.count} {opt.count === 1 ? 'entry' : 'entries'}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sort Order Toggle */}
                <button
                  onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                  title={`Click to sort ${sortOrder === 'desc' ? 'Oldest First' : 'Newest First'}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 transition-all"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                  <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Report Body (Full Width Container) */}
        {reportData ? (
          <div className="flex-1 overflow-auto p-4 sm:p-5 lg:p-6 print:p-0 print:overflow-visible">
            <div className="w-full max-w-[1920px] mx-auto space-y-4 sm:space-y-5">

              {/* Print Only Header */}
              <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
                <div className="text-center">
                  <h1 className="text-2xl font-black tracking-wider text-slate-900 uppercase">ITTEFAQ IRON STORE</h1>
                  <p className="text-xs text-slate-600 font-medium">Parianwali, Pakistan | Tel: +92 346 7560306</p>
                  <div className="mt-2 py-1.5 bg-slate-900 text-white">
                    <h2 className="text-sm font-bold tracking-widest uppercase">CASH BOOK REPORT</h2>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    <span>Period:</span> {formatDate(startDate)} to {formatDate(endDate)}
                  </p>
                </div>
              </div>

              {postedByFilter !== 'ALL' && selectedPosterOption && (
                <div className="print:hidden rounded-2xl border border-violet-200/90 bg-white shadow-sm ring-1 ring-violet-100/80 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-violet-100/80 shrink-0">
                      <UserCircle className="w-5 h-5 text-violet-700" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-violet-500">Posted by</p>
                      <p className="text-sm font-bold text-violet-950 truncate">{posterStatsSubtitle}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold tabular-nums sm:justify-end">
                    <span className="text-emerald-700">
                      Cash In{' '}
                      <span className="text-sm font-black text-emerald-800">Rs. {formatCurrency(personCashIn)}</span>
                    </span>
                    <span className="text-rose-700">
                      Cash Out{' '}
                      <span className="text-sm font-black text-rose-800">Rs. {formatCurrency(personCashOut)}</span>
                    </span>
                    <span className="text-violet-800">
                      Net{' '}
                      <span className="text-sm font-black text-violet-900">
                        {personNetFlow >= 0 ? '+' : ''}Rs. {formatCurrency(personNetFlow)}
                      </span>
                    </span>
                  </div>
                </div>
              )}

              {/* 5 Stats Summary Cards (Screen View) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-3.5 print:hidden">
                {/* 1. Opening Balance */}
                <div className="rounded-2xl p-4 shadow-sm border border-sky-200/70 bg-gradient-to-br from-sky-50 via-white to-sky-100/50 ring-1 ring-sky-100/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-sky-600/90">Opening Balance (b/f)</p>
                    <div className="p-1.5 rounded-lg bg-sky-100/90 text-sky-700">
                      <Banknote className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-black tracking-tight mt-2.5 tabular-nums text-slate-900">
                    <span className="text-sm font-bold text-slate-500 mr-1">Rs.</span>
                    {formatCurrency(openingBalance)}
                  </p>
                  <p className="text-[10px] text-sky-600/80 mt-1.5 font-semibold">Starting Balance</p>
                </div>

                {/* 2. Total Cash Receipts */}
                <div className="rounded-2xl p-4 shadow-sm border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-emerald-100/40 ring-1 ring-emerald-100/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700/90">Total Cash In (Debit)</p>
                    <div className="p-1.5 rounded-lg bg-emerald-100/90 text-emerald-700">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-black tracking-tight mt-2.5 tabular-nums text-emerald-900">
                    <span className="text-sm font-bold text-emerald-600/80 mr-1">Rs.</span>
                    {formatCurrency(statsCashIn)}
                  </p>
                  <p className="text-[10px] text-emerald-700/75 mt-1.5 font-semibold">
                    {postedByFilter !== 'ALL' ? 'Selected staff cash in' : 'Receipts & Inflows'}
                  </p>
                </div>

                {/* 3. Total Cash Payments */}
                <div className="rounded-2xl p-4 shadow-sm border border-rose-200/70 bg-gradient-to-br from-rose-50 via-white to-rose-100/40 ring-1 ring-rose-100/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-rose-700/90">Total Cash Out (Credit)</p>
                    <div className="p-1.5 rounded-lg bg-rose-100/90 text-rose-700">
                      <TrendingDown className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-black tracking-tight mt-2.5 tabular-nums text-rose-900">
                    <span className="text-sm font-bold text-rose-600/80 mr-1">Rs.</span>
                    {formatCurrency(statsCashOut)}
                  </p>
                  <p className="text-[10px] text-rose-700/75 mt-1.5 font-semibold">
                    {postedByFilter !== 'ALL' ? 'Selected staff cash out' : 'Payments & Outflows'}
                  </p>
                </div>

                {/* 4. Net Cash Flow */}
                <div className="rounded-2xl p-4 shadow-sm border border-violet-200/70 bg-gradient-to-br from-violet-50 via-white to-violet-100/40 ring-1 ring-violet-100/60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-violet-700/90">Net Cash Flow</p>
                    <div className="p-1.5 rounded-lg bg-violet-100/90 text-violet-700">
                      <DollarSign className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-black tracking-tight mt-2.5 tabular-nums text-violet-950">
                    <span className="text-sm font-bold text-violet-600/80 mr-1">{statsNetFlow >= 0 ? '+' : ''}Rs.</span>
                    {formatCurrency(statsNetFlow)}
                  </p>
                  <p className="text-[10px] text-violet-700/75 mt-1.5 font-semibold">
                    {postedByFilter !== 'ALL' ? 'Selected staff net flow' : 'Receipts − Payments'}
                  </p>
                </div>

                {/* 5. Closing Balance */}
                <div
                  className={`rounded-2xl p-4 shadow-sm ring-1 ${
                    closingBalance >= 0
                      ? 'border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-100/80 ring-slate-200/50'
                      : 'border border-red-200/80 bg-gradient-to-br from-red-50 via-white to-red-100/40 ring-red-100/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[10px] font-extrabold uppercase tracking-widest ${closingBalance >= 0 ? 'text-slate-600' : 'text-red-600'}`}>
                      Closing Balance
                    </p>
                    <div className={`p-1.5 rounded-lg ${closingBalance >= 0 ? 'bg-slate-200/80 text-slate-700' : 'bg-red-100 text-red-700'}`}>
                      <Banknote className="w-4 h-4" />
                    </div>
                  </div>
                  <p className={`text-xl sm:text-2xl font-black tracking-tight mt-2.5 tabular-nums ${closingBalance >= 0 ? 'text-slate-900' : 'text-red-900'}`}>
                    <span className={`text-sm font-bold mr-1 ${closingBalance >= 0 ? 'text-slate-500' : 'text-red-600/80'}`}>Rs.</span>
                    {formatCurrency(closingBalance)}
                  </p>
                  <p className={`text-[10px] mt-1.5 font-semibold ${closingBalance >= 0 ? 'text-slate-500' : 'text-red-600/80'}`}>
                    {postedByFilter !== 'ALL' ? 'Whole cash book (unchanged)' : 'Net Running Balance'}
                  </p>
                </div>
              </div>

              {/* User-Wise Cash In Hand Summary */}
              {userWiseCashSummary.length > 0 && (
                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm overflow-hidden print:border-slate-900 print:rounded-none print:shadow-none print:mb-4">
                  {/* Section Header */}
                  <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex flex-wrap items-center justify-between gap-3 print:bg-slate-100 print:text-slate-900 print:border-b print:border-slate-900">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 print:hidden">
                        <UserCircle className="w-5 h-5 text-emerald-300" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white print:text-slate-900">
                          User-Wise Cash in Hand Summary
                        </h2>
                        <p className="text-[11px] text-slate-300 font-medium print:hidden">
                          Cash in hand per user after In &amp; Out for the active date &amp; filters (click any user to filter)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-100 font-bold border border-white/15 print:bg-slate-200 print:text-slate-800">
                        {userWiseCashSummary.length} {userWiseCashSummary.length === 1 ? 'User' : 'Users'}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 font-bold border border-emerald-400/30 tabular-nums print:bg-emerald-50 print:text-emerald-900">
                        In: Rs. {formatCurrency(userWiseTotalCashIn)}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold border border-rose-400/30 tabular-nums print:bg-rose-50 print:text-rose-900">
                        Out: Rs. {formatCurrency(userWiseTotalCashOut)}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-white text-slate-900 font-black tabular-nums shadow-xs">
                        In Hand: {userWiseTotalInHand >= 0 ? '' : '−'}Rs. {formatCurrency(Math.abs(userWiseTotalInHand))}
                      </span>

                      {userWiseCashSummary.length > 4 && (
                        <div className="flex items-center gap-1 ml-1 print:hidden">
                          <button
                            type="button"
                            onClick={() => scrollUserCarousel('left')}
                            title="Scroll left"
                            aria-label="Scroll users left"
                            className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => scrollUserCarousel('right')}
                            title="Scroll right"
                            aria-label="Scroll users right"
                            className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Screen Horizontal Carousel (4 visible on desktop, smooth L/R scroll if > 4) */}
                  <div className="relative p-3.5 sm:p-4 bg-slate-50/70 print:hidden">
                    <div
                      ref={userCarouselRef}
                      className={`flex gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-1 ${
                        userWiseCashSummary.length <= 4 ? 'xl:grid xl:grid-cols-4 xl:overflow-visible' : ''
                      }`}
                      style={{ scrollbarWidth: 'thin' }}
                    >
                      {userWiseCashSummary.map((u) => {
                        const isSelected = postedByFilter === u.key;
                        const roleLabel = formatUserRoleLabel(u.role);
                        const isPositive = u.netCash >= 0;
                        const initials = (u.full_name || 'U')
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase() || '')
                          .join('');

                        return (
                          <button
                            key={u.key}
                            type="button"
                            onClick={() => setPostedByFilter(isSelected ? 'ALL' : u.key)}
                            title={isSelected ? 'Click to show all users' : `Filter cash book by ${u.full_name}`}
                            className={`snap-start shrink-0 text-left rounded-xl bg-white border transition-all duration-150 cursor-pointer overflow-hidden flex flex-col justify-between ${
                              userWiseCashSummary.length > 4
                                ? 'w-[270px] sm:w-[290px] xl:w-[calc(25%-9px)] min-w-[260px]'
                                : 'w-[270px] sm:w-[290px] xl:w-auto'
                            } ${
                              isSelected
                                ? 'border-emerald-500 ring-2 ring-emerald-200 shadow-md -translate-y-0.5'
                                : 'border-slate-200/90 hover:border-emerald-300 hover:shadow-md hover:-translate-y-0.5'
                            }`}
                          >
                            {/* Top color bar */}
                            <div className={`h-1 w-full ${isPositive ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-rose-500 to-amber-400'}`} />

                            <div className="p-3.5">
                              {/* User Header */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                      isSelected
                                        ? 'bg-emerald-600 text-white'
                                        : isPositive
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    {initials || 'U'}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-sm font-extrabold text-slate-900 truncate leading-tight">
                                      {u.full_name}
                                    </p>
                                    <div className="flex items-center gap-1.5 mt-1">
                                      {roleLabel ? (
                                        <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">
                                          {roleLabel}
                                        </span>
                                      ) : (
                                        <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                          No User Linked
                                        </span>
                                      )}
                                      <span className="text-[10px] font-semibold text-slate-400">
                                        {u.entryCount} txn
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Hero Metric: Cash In Hand */}
                              <div
                                className={`mt-3 rounded-lg px-3 py-2.5 border ${
                                  isPositive
                                    ? 'bg-emerald-50/70 border-emerald-200/70'
                                    : 'bg-rose-50/70 border-rose-200/70'
                                }`}
                              >
                                <p
                                  className={`text-[9.5px] font-extrabold uppercase tracking-widest ${
                                    isPositive ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  Cash in Hand
                                </p>
                                <p
                                  className={`text-xl font-black tabular-nums leading-tight mt-0.5 ${
                                    isPositive ? 'text-emerald-900' : 'text-rose-900'
                                  }`}
                                >
                                  <span
                                    className={`text-xs font-bold mr-1 ${
                                      isPositive ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {isPositive ? 'Rs.' : '−Rs.'}
                                  </span>
                                  {formatCurrency(Math.abs(u.netCash))}
                                </p>
                              </div>

                              {/* Cash In & Cash Out Breakdown */}
                              <div className="mt-2.5 grid grid-cols-2 gap-2">
                                <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-2.5 py-1.5">
                                  <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-emerald-700">
                                    <span>Cash In</span>
                                    <span className="text-slate-400 font-semibold">{u.inCount}</span>
                                  </div>
                                  <p className="text-xs font-extrabold text-emerald-800 tabular-nums mt-0.5 truncate">
                                    Rs. {formatCurrency(u.cashIn)}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-2.5 py-1.5">
                                  <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-rose-700">
                                    <span>Cash Out</span>
                                    <span className="text-slate-400 font-semibold">{u.outCount}</span>
                                  </div>
                                  <p className="text-xs font-extrabold text-rose-800 tabular-nums mt-0.5 truncate">
                                    Rs. {formatCurrency(u.cashOut)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Print Table View */}
                  <div className="hidden print:block">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-900 bg-slate-50">
                          <th className="p-2 text-left font-bold border-r border-slate-300">User</th>
                          <th className="p-2 text-left font-bold border-r border-slate-300">Role</th>
                          <th className="p-2 text-center font-bold border-r border-slate-300">Entries</th>
                          <th className="p-2 text-right font-bold border-r border-slate-300">Cash In</th>
                          <th className="p-2 text-right font-bold border-r border-slate-300">Cash Out</th>
                          <th className="p-2 text-right font-bold">Cash in Hand</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userWiseCashSummary.map((u) => (
                          <tr key={u.key} className="border-b border-slate-300">
                            <td className="p-2 font-bold border-r border-slate-300">{u.full_name}</td>
                            <td className="p-2 border-r border-slate-300">{formatUserRoleLabel(u.role) || '—'}</td>
                            <td className="p-2 text-center border-r border-slate-300">{u.entryCount}</td>
                            <td className="p-2 text-right font-bold text-emerald-800 border-r border-slate-300 tabular-nums">
                              Rs. {formatCurrency(u.cashIn)}
                            </td>
                            <td className="p-2 text-right text-rose-700 border-r border-slate-300 tabular-nums">
                              Rs. {formatCurrency(u.cashOut)}
                            </td>
                            <td className="p-2 text-right font-black tabular-nums">
                              {u.netCash >= 0 ? '' : '−'}Rs. {formatCurrency(Math.abs(u.netCash))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Print Summary Table */}
              <div className="hidden print:block mb-4 border border-slate-900">
                <table className="w-full text-xs">
                  <tbody>
                    <tr className="border-b border-slate-900">
                      <td className="p-2 font-bold border-r border-slate-900 bg-slate-100 w-1/4">Opening Balance (b/f):</td>
                      <td className="p-2 text-right border-r border-slate-900 w-1/4 font-black">{formatCurrency(openingBalance)}</td>
                      <td className="p-2 font-bold border-r border-slate-900 bg-slate-100 w-1/4">Total Cash In (Debit):</td>
                      <td className="p-2 text-right w-1/4 font-black text-emerald-800">{formatCurrency(statsCashIn)}</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold border-r border-slate-900 bg-slate-100">Closing Balance:</td>
                      <td className="p-2 text-right border-r border-slate-900 font-black">{formatCurrency(closingBalance)}</td>
                      <td className="p-2 font-bold border-r border-slate-900 bg-slate-100">Total Cash Out (Credit):</td>
                      <td className="p-2 text-right font-black text-rose-800">{formatCurrency(statsCashOut)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* SCREEN CASH LEDGER LIST TABLE */}
              <div className="bg-white border border-slate-200/90 rounded-2xl shadow-md overflow-hidden ring-1 ring-slate-200/50 print:hidden">
                {/* Table Header Bar with Search & Counter */}
                <div className="bg-white px-4 sm:px-5 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center flex-wrap gap-2 min-w-0">
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                      <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
                        <FileText className="w-4 h-4" />
                      </span>
                      Cash Transactions List
                    </h2>
                    <span className="bg-emerald-600 text-white text-[11px] px-2.5 py-0.5 rounded-full font-bold shadow-sm">
                      {displayedEntries.length} {displayedEntries.length === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>

                  {/* Table Search Input */}
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search user, details, bill #..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 focus:bg-white transition-all"
                    />
                  </div>
                </div>

                {/* Table Grid */}
                <div
                  ref={listContainerRef}
                  tabIndex={0}
                  onKeyDown={handleListKeyDown}
                  className="overflow-x-auto max-h-[min(70vh,52rem)] outline-none focus:ring-2 focus:ring-emerald-500/30 focus:ring-inset"
                  title="Click a row to select. Use ↑ ↓ arrow keys to move between entries."
                >
                  <table className="w-full min-w-[1100px] text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0f172a] text-slate-50 font-bold uppercase tracking-wider text-[10px] sm:text-[11px]">
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-2 sm:px-3 py-3.5 w-10 text-center border-r border-slate-700/80" title="Click star only to mark entry">
                          <Star className="w-3.5 h-3.5 mx-auto text-amber-400" />
                        </th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-12 text-center border-r border-slate-700/80">#</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-[6.5rem] border-r border-slate-700/80 whitespace-nowrap">Date</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-28 text-center border-r border-slate-700/80">Type</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 min-w-[7rem] border-r border-slate-700/80">Account Title</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 min-w-[12rem] border-r border-slate-700/80">Description</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-32 border-r border-slate-700/80">Posted By</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-24 border-r border-slate-700/80">Bill / Ref</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-32 text-right border-r border-slate-700/80 text-emerald-300">Cash In (Dr)</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-32 text-right border-r border-slate-700/80 text-rose-300">Cash Out (Cr)</th>
                        <th className="sticky top-0 z-10 bg-[#0f172a] px-3 py-3.5 w-32 text-right text-sky-300">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100/90">

                      {/* Opening Balance Row at Top for Ascending View */}
                      {sortOrder === 'asc' && reportData.ledgerEntries && (
                        <tr className="bg-blue-50/60 font-semibold border-b-2 border-blue-200">
                          <td className="px-3 py-3 text-center border-r border-blue-100">—</td>
                          <td className="px-4 py-3 text-center text-blue-400 font-bold border-r border-blue-100">—</td>
                          <td className="px-4 py-3 text-blue-700 whitespace-nowrap border-r border-blue-100 font-bold">{formatDate(startDate)}</td>
                          <td className="px-4 py-3 text-center border-r border-blue-100">
                            <span className="bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded-full text-[10px] uppercase">
                              Opening
                            </span>
                          </td>
                          <td className="px-4 py-3 text-blue-900 font-bold border-r border-blue-100" colSpan={4}>
                            Opening Balance Brought Forward (b/f)
                          </td>
                          <td className="px-4 py-3 text-right border-r border-blue-100 text-slate-400">—</td>
                          <td className="px-4 py-3 text-right border-r border-blue-100 text-slate-400">—</td>
                          <td className={`px-4 py-3 text-right font-bold tabular-nums ${openingBalance >= 0 ? 'text-blue-900' : 'text-rose-700'}`}>
                            <span className="font-black text-base">Rs. {formatCurrency(openingBalance)}</span>
                          </td>
                        </tr>
                      )}

                      {/* List Entries */}
                      {displayedEntries.map((entry, index) => {
                        const displayAmts = getLedgerEntryDisplayAmounts(entry);
                        const balance = parseFloat(entry.closing_balance || 0);
                        const isDebit = displayAmts.debit > 0;
                        const sno = sortOrder === 'desc' ? reportData.ledgerEntries.length - index : index + 1;
                        const isHighlighted = highlightedRowIds.has(entry.l_id);
                        const isSelected = selectedEntryId === entry.l_id;

                        return (
                          <tr
                            key={entry.l_id}
                            ref={(el) => {
                              if (el) rowRefs.current[entry.l_id] = el;
                              else delete rowRefs.current[entry.l_id];
                            }}
                            tabIndex={-1}
                            onClick={() => selectEntry(entry.l_id)}
                            className={`cursor-pointer transition-colors outline-none ${
                              isSelected
                                ? 'ring-2 ring-inset ring-sky-400/80 bg-sky-50/95'
                                : isHighlighted
                                ? 'bg-amber-50 hover:bg-amber-100/90 border-l-[3px] border-l-amber-500'
                                : index % 2 === 0
                                ? 'bg-white hover:bg-slate-50'
                                : 'bg-slate-50/70 hover:bg-slate-100/60'
                            } ${isSelected && isHighlighted ? 'border-l-[3px] border-l-amber-500' : ''}`}
                          >
                            <td className="px-2 sm:px-3 py-3.5 text-center border-r border-slate-100/90">
                              <button
                                type="button"
                                onClick={(e) => toggleHighlightRow(entry.l_id, e)}
                                title={isHighlighted ? 'Remove star' : 'Star this entry'}
                                className="p-1 rounded-md hover:bg-amber-200/60 text-slate-400 hover:text-amber-600 transition-colors"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    isHighlighted ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            </td>
                            <td className="px-3 py-3.5 text-center text-[11px] font-semibold text-slate-500 border-r border-slate-100/90">{sno}</td>
                            <td className="px-3 py-3.5 text-slate-800 font-semibold whitespace-nowrap border-r border-slate-100/90">{formatDate(entry.created_at)}</td>
                            <td className="px-3 py-3.5 text-center border-r border-slate-100/90">
                              {isDebit ? (
                                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200/90 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide">
                                  <PlusCircle className="w-3 h-3 text-emerald-600 shrink-0" /> Cash In
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 border border-rose-200/90 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide">
                                  <MinusCircle className="w-3 h-3 text-rose-600 shrink-0" /> Cash Out
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-slate-900 font-bold border-r border-slate-100/90">
                              {renderAccountTitleCell(entry)}
                            </td>
                            <td className="px-3 py-3.5 text-slate-600 text-[11px] sm:text-xs border-r border-slate-100/90 max-w-md leading-relaxed" title={entry.details || '-'}>
                              {renderDescriptionWithBoldAccounts(entry, searchQuery)}
                            </td>
                            <td className="px-3 py-3.5 border-r border-slate-100/90 align-top">
                              {renderPostedByCell(entry)}
                            </td>
                            <td className="px-3 py-3.5 border-r border-slate-100/90 font-medium align-top">
                              {entry.bill_no ? (
                                <span className="inline-block bg-slate-100/90 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200/90 font-mono text-[10px]">
                                  #{renderHighlightedText(entry.bill_no, searchQuery)}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-right border-r border-slate-100/90 tabular-nums align-top">
                              {displayAmts.debit > 0 ? (
                                <span className="text-emerald-700 font-black text-sm sm:text-base whitespace-nowrap">
                                  Rs. {formatCurrency(displayAmts.debit)}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-right border-r border-slate-100/90 tabular-nums align-top">
                              {displayAmts.credit > 0 ? (
                                <span className="text-rose-700 font-black text-sm sm:text-base whitespace-nowrap">
                                  Rs. {formatCurrency(displayAmts.credit)}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-right tabular-nums align-top">
                              <span className={`font-black text-sm sm:text-base whitespace-nowrap ${balance >= 0 ? 'text-sky-800' : 'text-rose-700'}`}>
                                Rs. {formatCurrency(balance)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Opening Balance Row at Bottom for Descending View */}
                      {sortOrder === 'desc' && reportData.ledgerEntries && (
                        <tr className="bg-blue-50/60 font-semibold border-t-2 border-blue-200">
                          <td className="px-3 py-3 text-center border-r border-blue-100">—</td>
                          <td className="px-4 py-3 text-center text-blue-400 font-bold border-r border-blue-100">—</td>
                          <td className="px-4 py-3 text-blue-700 whitespace-nowrap border-r border-blue-100 font-bold">{formatDate(startDate)}</td>
                          <td className="px-4 py-3 text-center border-r border-blue-100">
                            <span className="bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded-full text-[10px] uppercase">
                              Opening
                            </span>
                          </td>
                          <td className="px-4 py-3 text-blue-900 font-bold border-r border-blue-100" colSpan={4}>
                            Opening Balance Brought Forward (b/f)
                          </td>
                          <td className="px-4 py-3 text-right border-r border-blue-100 text-slate-400">—</td>
                          <td className="px-4 py-3 text-right border-r border-blue-100 text-slate-400">—</td>
                          <td className={`px-4 py-3 text-right font-bold tabular-nums ${openingBalance >= 0 ? 'text-blue-900' : 'text-rose-700'}`}>
                            <span className="font-black text-base">Rs. {formatCurrency(openingBalance)}</span>
                          </td>
                        </tr>
                      )}

                      {/* Empty State */}
                      {displayedEntries.length === 0 && (
                        <tr>
                          <td colSpan="11" className="px-6 py-12 text-center">
                            <div className="max-w-sm mx-auto">
                              <Search className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                              <p className="text-slate-700 font-bold">No Cash Transactions Found</p>
                              <p className="text-slate-400 text-xs mt-1">Try searching for a different term or change the date/highlight filter</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>

                    {/* Table Footer Totals */}
                    <tfoot>
                      <tr className="bg-[#0f172a] text-white font-extrabold text-[11px] border-t border-slate-700">
                        <td colSpan="8" className="px-4 py-3.5 text-right uppercase tracking-wider border-r border-slate-700/80 text-slate-300">
                          {postedByFilter !== 'ALL' && selectedPosterOption
                            ? `Staff totals: ${selectedPosterOption.full_name} (${displayedEntries.length} rows shown)`
                            : `Total Period Summary (${displayedEntries.length} Visible / ${reportData.ledgerEntries.length} Total)`}
                        </td>
                        <td className="px-4 py-3.5 text-right border-r border-slate-700/80 tabular-nums text-emerald-300 font-black text-sm sm:text-base">
                          Rs. {formatCurrency(footerCashIn)}
                        </td>
                        <td className="px-4 py-3.5 text-right border-r border-slate-700/80 tabular-nums text-rose-300 font-black text-sm sm:text-base">
                          Rs. {formatCurrency(footerCashOut)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-sky-300 font-black text-sm sm:text-base">
                          Rs. {formatCurrency(closingBalance)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* PRINT LEDGER TABLE */}
              <div className="hidden print:block bg-white border border-slate-900">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-200 text-slate-900 font-bold border-b border-slate-900">
                      <th className="px-2 py-2 text-center border-r border-slate-900 w-8">#</th>
                      <th className="px-2 py-2 text-left border-r border-slate-900 w-20">Date</th>
                      <th className="px-2 py-2 text-left border-r border-slate-900">Account Title</th>
                      <th className="px-2 py-2 text-left border-r border-slate-900">Description</th>
                      <th className="px-2 py-2 text-left border-r border-slate-900">Posted By</th>
                      <th className="px-2 py-2 text-left border-r border-slate-900 w-16">Bill</th>
                      <th className="px-2 py-2 text-right border-r border-slate-900 w-24">Debit (Dr)</th>
                      <th className="px-2 py-2 text-right border-r border-slate-900 w-24">Credit (Cr)</th>
                      <th className="px-2 py-2 text-right w-28">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {/* Opening Balance Row at Top for Print */}
                    <tr className="bg-slate-100 font-bold">
                      <td className="px-2 py-1.5 text-center border-r border-slate-900">—</td>
                      <td className="px-2 py-1.5 border-r border-slate-900 whitespace-nowrap">{formatDate(startDate)}</td>
                      <td className="px-2 py-1.5 border-r border-slate-900" colSpan={4}>
                        <span className="font-extrabold uppercase text-[10px]">Opening Balance (b/f)</span>
                      </td>
                      <td className="px-2 py-1.5 text-right border-r border-slate-900 text-slate-400">—</td>
                      <td className="px-2 py-1.5 text-right border-r border-slate-900 text-slate-400">—</td>
                      <td className="px-2 py-1.5 text-right font-black text-base tabular-nums text-blue-700">{formatCurrency(openingBalance)}</td>
                    </tr>

                    {/* Always Ascending Chronological List for Print (respects on-screen filters) */}
                    {filteredEntries.map((entry, index) => {
                      const displayAmts = getLedgerEntryDisplayAmounts(entry);
                      const balance = parseFloat(entry.closing_balance || 0);
                      return (
                        <tr key={entry.l_id} className="bg-white">
                          <td className="px-2 py-1.5 text-center border-r border-slate-900">{index + 1}</td>
                          <td className="px-2 py-1.5 border-r border-slate-900 whitespace-nowrap">{formatDate(entry.created_at)}</td>
                          <td className="px-2 py-1.5 border-r border-slate-900 font-semibold">{entry.customer?.cus_name || 'General Cash'}</td>
                          <td className="px-2 py-1.5 border-r border-slate-900 leading-relaxed">{renderDescriptionWithBoldAccounts(entry, '')}</td>
                          <td className="px-2 py-1.5 border-r border-slate-900">
                            {entry.updated_by_user?.full_name
                              ? `${entry.updated_by_user.full_name}${entry.updated_by_user.role ? ` (${formatUserRoleLabel(entry.updated_by_user.role)})` : ''}`
                              : '—'}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-900">{entry.bill_no ? `#${entry.bill_no}` : '-'}</td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-900 font-black text-base tabular-nums text-emerald-800">{displayAmts.debit > 0 ? formatCurrency(displayAmts.debit) : '-'}</td>
                          <td className="px-2 py-1.5 text-right border-r border-slate-900 font-black text-base tabular-nums text-rose-800">{displayAmts.credit > 0 ? formatCurrency(displayAmts.credit) : '-'}</td>
                          <td className={`px-2 py-1.5 text-right font-black text-base tabular-nums ${balance >= 0 ? 'text-blue-700' : 'text-rose-700'}`}>{formatCurrency(balance)}</td>
                        </tr>
                      );
                    })}

                    {filteredEntries.length === 0 && (
                      <tr>
                        <td colSpan="9" className="px-6 py-8 text-center text-slate-500 font-semibold">
                          No cash transactions found for the selected period
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200 text-slate-900 font-black border-t-2 border-slate-900">
                      <td colSpan="6" className="px-2 py-2 text-right uppercase tracking-wider border-r border-slate-900">Grand Total</td>
                      <td className="px-2 py-2 text-right border-r border-slate-900 tabular-nums font-black text-base text-emerald-800">{formatCurrency(statsCashIn)}</td>
                      <td className="px-2 py-2 text-right border-r border-slate-900 tabular-nums font-black text-base text-rose-800">{formatCurrency(statsCashOut)}</td>
                      <td className="px-2 py-2 text-right tabular-nums font-black text-base text-blue-700">{formatCurrency(closingBalance)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Print Footer */}
              <div className="hidden print:flex justify-between items-center mt-6 pt-4 border-t border-slate-900 text-[10px] text-slate-600 font-medium">
                <span>Printed: {new Date().toLocaleString('en-GB')} | Generated By: {currentUser ? `${currentUser.full_name || currentUser.name || 'Admin'}${currentUser.user_id ? ` (ID: ${currentUser.user_id})` : ''}` : 'Admin'}</span>
                <span className="font-bold text-slate-900">Ittefaq Iron & Cement Store — Cash Book</span>
                <span>Page 1 of 1</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center print:hidden">
            <div className="text-center p-8 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-md">
              <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                <Search className="w-8 h-8 text-emerald-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">No Cash Data Generated</h3>
              <p className="text-slate-500 text-xs mt-1">Select date range and click Generate Report to display cash book transactions</p>
            </div>
          </div>
        )}
      </div>

      <style jsx global>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          .no-print { display: none !important; }
          body { font-size: 10px !important; background: white !important; margin: 0 !important; padding: 0 !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          table { width: 100% !important; table-layout: fixed !important; border-collapse: collapse !important; font-size: 9px !important; }
          th, td { padding: 4px 6px !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }
          th { position: static !important; }
          tr { page-break-inside: avoid !important; }
          thead { display: table-header-group !important; }
          tfoot { display: table-footer-group !important; }
        }
      `}</style>
    </DashboardLayout>
  );
}

