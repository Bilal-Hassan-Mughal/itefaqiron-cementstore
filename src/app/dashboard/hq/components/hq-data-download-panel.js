'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Grid,
  LinearProgress,
  Paper,
  Skeleton,
  Typography,
} from '@mui/material';
import {
  CheckCircle2,
  Clock3,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Layers,
  Server,
} from 'lucide-react';
import { branchFetch } from '@/lib/branch-client';
import { HQ_BRAND, HQ_GRADIENTS } from '@/lib/brand-theme';

const EMPTY_PREVIEW = null;

const EXPORT_STEPS = [
  { id: 'analyze', label: 'Analyze' },
  { id: 'build', label: 'Build' },
  { id: 'download', label: 'Download' },
  { id: 'save', label: 'Save' },
];

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins < 60) return secs ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins ? `${hours}h ${remMins}m` : `${hours}h`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getActiveStep(phase) {
  if (phase === 'connecting') return 0;
  if (phase === 'building') return 1;
  if (phase === 'downloading') return 2;
  if (phase === 'saving' || phase === 'done') return 3;
  return 0;
}

const KPI_THEMES = {
  tables: {
    topBorder: '#4f46e5',
    iconBg: 'bg-indigo-50 text-indigo-600',
    badge: 'bg-indigo-50 text-indigo-600',
    badgeText: 'SCHEMA',
  },
  rows: {
    topBorder: '#7c3aed',
    iconBg: 'bg-violet-50 text-violet-600',
    badge: 'bg-violet-50 text-violet-600',
    badgeText: 'RECORDS',
  },
  size: {
    topBorder: '#0ea5e9',
    iconBg: 'bg-sky-50 text-sky-600',
    badge: 'bg-sky-50 text-sky-600',
    badgeText: 'VOLUME',
  },
  time: {
    topBorder: '#f59e0b',
    iconBg: 'bg-amber-50 text-amber-600',
    badge: 'bg-amber-50 text-amber-700',
    badgeText: 'DURATION',
  },
};

function StatCard({ icon: Icon, label, value, loading, paletteKey }) {
  const theme = KPI_THEMES[paletteKey] || KPI_THEMES.tables;
  return (
    <div
      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_14px_rgba(15,23,42,0.04)] p-4 md:p-5 relative overflow-hidden"
      style={{ borderTop: `3px solid ${theme.topBorder}` }}
    >
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className={`w-10 h-10 rounded-xl ${theme.iconBg} flex items-center justify-center shrink-0`}>
          <Icon className="w-5 h-5" strokeWidth={2} />
        </div>
        <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${theme.badge}`}>
          {theme.badgeText}
        </span>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
        {label}
      </p>
      {loading ? (
        <Skeleton width="65%" height={36} sx={{ borderRadius: 1, mt: 0.5 }} />
      ) : (
        <p className="text-2xl md:text-[1.7rem] font-extrabold text-slate-900 tracking-tight leading-tight mt-1 tabular-nums">
          {value}
        </p>
      )}
    </div>
  );
}

function FormatCard({ active, disabled, icon: Icon, title, subtitle, tags, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={`w-full text-left rounded-2xl p-4 md:p-5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
        active
          ? 'border-2 border-indigo-500 bg-indigo-50/20 shadow-[0_4px_18px_rgba(79,70,229,0.1)]'
          : 'border border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/50'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            active
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm md:text-base font-extrabold text-slate-900 leading-tight">
                {title}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            </div>
            <span className="shrink-0 mt-0.5">
              {active ? (
                <CheckCircle2 className="w-5 h-5 text-indigo-600" />
              ) : (
                <span className="block w-5 h-5 rounded-full border-2 border-slate-300" />
              )}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 mt-3">
            {tags.map((tag) => (
              <span
                key={tag}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                  active
                    ? 'bg-white border-indigo-200/80 text-indigo-700'
                    : 'bg-slate-50 border-slate-200/80 text-slate-600'
                }`}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </button>
  );
}

export default function HqDataDownloadPanel({ user }) {
  const [exportFormat, setExportFormat] = useState('sql');
  const [preview, setPreview] = useState(EMPTY_PREVIEW);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [progress, setProgress] = useState(null);
  const previewAbortRef = useRef(null);
  const tickRef = useRef(null);

  const scopeLabel =
    preview?.scopeLabel ||
    (preview?.database
      ? `Complete database (${preview.database}) — all branches & HQ`
      : 'Complete database — all branches & HQ');

  const loadPreview = useCallback(async () => {
    if (!user) return;

    previewAbortRef.current?.abort();
    const ac = new AbortController();
    previewAbortRef.current = ac;

    setPreviewLoading(true);
    setPreviewError('');

    try {
      const params = new URLSearchParams({
        preview: 'true',
        format: exportFormat,
      });
      const res = await branchFetch(user, `/api/hq/data-export?${params.toString()}`, {
        signal: ac.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze database');
      if (!ac.signal.aborted) setPreview(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (!ac.signal.aborted) {
        setPreview(EMPTY_PREVIEW);
        setPreviewError(err.message || 'Failed to analyze database');
      }
    } finally {
      if (!ac.signal.aborted) setPreviewLoading(false);
    }
  }, [user, exportFormat]);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(loadPreview, 250);
    return () => clearTimeout(t);
  }, [user, loadPreview]);

  useEffect(() => {
    if (!exporting || !progress?.startedAt) return;

    tickRef.current = setInterval(() => {
      setProgress((prev) => {
        if (!prev?.startedAt) return prev;
        const elapsed = (Date.now() - prev.startedAt) / 1000;
        const estimated = prev.estimatedSeconds || 60;
        let eta = prev.eta;

        if (prev.phase === 'building' || (prev.phase === 'downloading' && !prev.received)) {
          eta = Math.max(0, estimated - elapsed);
        }

        let percent = prev.percent;
        if (prev.phase === 'building' && !prev.received) {
          percent = Math.min(35, 5 + (elapsed / estimated) * 30);
        }

        return { ...prev, elapsed, eta, percent };
      });
    }, 250);

    return () => clearInterval(tickRef.current);
  }, [exporting, progress?.startedAt]);

  const handleDownloadData = async () => {
    if (!user || exporting) return;

    setExportError('');
    setExportSuccess('');
    setExporting(true);

    const estimatedSeconds = preview?.estimatedSeconds || 60;
    const estimatedBytes = preview?.estimatedBytes || 0;
    const startedAt = Date.now();

    setProgress({
      phase: 'connecting',
      percent: 3,
      elapsed: 0,
      eta: estimatedSeconds,
      received: 0,
      total: estimatedBytes,
      estimatedSeconds,
      startedAt,
      filename: '',
    });

    try {
      const params = new URLSearchParams({ format: exportFormat });

      setProgress((prev) => ({ ...prev, phase: 'building', percent: 8 }));

      const res = await branchFetch(user, `/api/hq/data-export?${params.toString()}`);

      if (!res.ok) {
        let message = 'Export failed';
        try {
          const data = await res.json();
          message = data.error || message;
        } catch {
          message = res.statusText || message;
        }
        throw new Error(message);
      }

      const headerTotal = Number(res.headers.get('Content-Length')) || 0;
      const headerEstimate = Number(res.headers.get('X-Estimated-Bytes')) || estimatedBytes;
      const totalBytes = headerTotal || headerEstimate;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/i);
      const fallbackExt = exportFormat === 'excel' ? 'xlsx' : 'sql';
      const dbName = preview?.database?.toLowerCase() || 'database';
      const filename =
        match?.[1] || `ittefaq-${dbName}-${new Date().toISOString().slice(0, 10)}.${fallbackExt}`;

      setProgress((prev) => ({
        ...prev,
        phase: 'downloading',
        filename,
        total: totalBytes,
        percent: 12,
      }));

      const reader = res.body?.getReader();
      let blob;

      if (reader) {
        const chunks = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          chunks.push(value);
          received += value.length;
          const elapsed = (Date.now() - startedAt) / 1000;
          const speed = received / Math.max(elapsed, 0.1);
          let percent = 12;

          if (totalBytes > 0) {
            percent = Math.min(98, 12 + (received / totalBytes) * 86);
          } else {
            percent = Math.min(95, 12 + (elapsed / estimatedSeconds) * 83);
          }

          const eta =
            totalBytes > received && speed > 0
              ? (totalBytes - received) / speed
              : Math.max(0, estimatedSeconds - elapsed);

          setProgress((prev) => ({
            ...prev,
            phase: 'downloading',
            percent,
            elapsed,
            eta,
            received,
            total: totalBytes || Math.max(received, prev.total),
            filename,
          }));
        }

        setProgress((prev) => ({ ...prev, phase: 'saving', percent: 99 }));
        blob = new Blob(chunks, {
          type: res.headers.get('Content-Type') || 'application/octet-stream',
        });
      } else {
        blob = await res.blob();
        const elapsed = (Date.now() - startedAt) / 1000;
        setProgress((prev) => ({
          ...prev,
          phase: 'saving',
          percent: 99,
          elapsed,
          received: blob.size,
          total: blob.size || totalBytes,
          filename,
        }));
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      const elapsed = (Date.now() - startedAt) / 1000;
      setProgress({
        phase: 'done',
        percent: 100,
        elapsed,
        eta: 0,
        received: blob.size,
        total: blob.size,
        filename,
        estimatedSeconds,
        startedAt,
      });
      setExportSuccess(`Download complete: ${filename} (${formatBytes(blob.size)})`);
    } catch (err) {
      setExportError(err.message || 'Export failed');
      setProgress(null);
    } finally {
      setExporting(false);
    }
  };

  const activeStep = progress ? getActiveStep(progress.phase) : -1;
  const showProgress = exporting || progress?.phase === 'done';
  const controlsDisabled = exporting || previewLoading;

  const dbSlug = (preview?.database || 'database').toLowerCase();
  const todayStr = new Date().toISOString().slice(0, 10);
  const ext = exportFormat === 'excel' ? 'xlsx' : 'sql';
  const previewFilename = `${dbSlug}_backup_${todayStr}.${ext}`;

  return (
    <div className="space-y-5">
      {exportError && (
        <Alert severity="error" sx={{ borderRadius: 2.5 }} onClose={() => setExportError('')}>
          {exportError}
        </Alert>
      )}
      {exportSuccess && !exporting && (
        <Alert severity="success" sx={{ borderRadius: 2.5 }} onClose={() => setExportSuccess('')}>
          {exportSuccess}
        </Alert>
      )}
      {previewError && !exporting && (
        <Alert severity="warning" sx={{ borderRadius: 2.5 }} onClose={() => setPreviewError('')}>
          {previewError}
        </Alert>
      )}

      {/* Top 4 KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Layers}
          label="Tables"
          value={preview?.tableCount?.toLocaleString() || '—'}
          loading={previewLoading && !preview}
          paletteKey="tables"
        />
        <StatCard
          icon={Database}
          label="Approx. Rows"
          value={preview?.totalRows?.toLocaleString() || '—'}
          loading={previewLoading && !preview}
          paletteKey="rows"
        />
        <StatCard
          icon={HardDrive}
          label="Est. File Size"
          value={preview?.estimatedSizeLabel || '—'}
          loading={previewLoading && !preview}
          paletteKey="size"
        />
        <StatCard
          icon={Clock3}
          label="Est. Time"
          value={preview?.estimatedTimeLabel || '—'}
          loading={previewLoading && !preview}
          paletteKey="time"
        />
      </div>

      {/* Main 2-Column Layout: Select Export Format + Execution Console */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5 items-stretch">
        {/* Left: Select Export Format */}
        <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-6 flex flex-col">
          <div className="pb-4 mb-5 border-b border-slate-100">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
              Select Export Format
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose how your complete database snapshot should be packaged
            </p>
          </div>

          <div className="space-y-3.5 flex-1">
            <FormatCard
              active={exportFormat === 'sql'}
              disabled={controlsDisabled}
              icon={Server}
              title="SQL (.sql)"
              subtitle="Full backup, restore ready"
              tags={['Schema + Data', 'Point-in-Time Restore', 'MySQL / MariaDB Compatible']}
              onClick={() => setExportFormat('sql')}
            />

            <FormatCard
              active={exportFormat === 'excel'}
              disabled={controlsDisabled}
              icon={FileSpreadsheet}
              title="Excel (.xlsx)"
              subtitle="One sheet per table"
              tags={[
                `${preview?.tableCount ?? 'All'} Worksheets`,
                'Audit & Reporting Ready',
                'Microsoft Excel',
              ]}
              onClick={() => setExportFormat('excel')}
            />
          </div>
        </div>

        {/* Right: Execution Console */}
        <div className="bg-white rounded-[1.25rem] border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)] p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                Execution Console
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                <span
                  className={`w-2 h-2 rounded-full ${
                    exporting || previewLoading ? 'bg-indigo-500 animate-pulse' : 'bg-emerald-500'
                  }`}
                />
                {exporting ? 'Exporting' : previewLoading ? 'Analyzing' : 'Ready'}
              </span>
            </div>

            {/* Export Scope Box */}
            <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-4 mb-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-indigo-600">
                Export Scope
              </p>
              <p className="text-xs md:text-sm font-bold text-slate-900 mt-1 leading-snug">
                {scopeLabel}
              </p>
            </div>

            {/* Metadata Box */}
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 font-medium">Selected Format</span>
                <span className="font-extrabold text-indigo-700">
                  {exportFormat === 'excel' ? 'Excel (.xlsx)' : 'SQL (.sql)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 font-medium">Output Filename</span>
                <span className="font-mono font-bold text-slate-800 truncate max-w-[210px]" title={previewFilename}>
                  {previewFilename}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 font-medium">Estimated Duration</span>
                <span className="font-extrabold text-slate-900">
                  {preview?.estimatedTimeLabel ? `~${preview.estimatedTimeLabel}` : '—'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={controlsDisabled || !preview?.tableCount}
            onClick={handleDownloadData}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl text-sm font-bold text-white shadow-[0_8px_22px_rgba(79,70,229,0.3)] hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}
          >
            {exporting ? (
              <CircularProgress size={18} color="inherit" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {exporting ? 'Exporting…' : 'Download Data'}
          </button>
        </div>
      </div>

      {/* Live Export Progress Panel */}
      {showProgress && progress && (
        <Paper
          elevation={0}
          sx={{
            borderRadius: '1.25rem',
            overflow: 'hidden',
            border: `1px solid ${HQ_BRAND.tintSoft}`,
            boxShadow: '0 4px 20px rgba(67,56,202,0.1)',
          }}
        >
          <Box
            sx={{
              px: 2.5,
              py: 1.75,
              background: HQ_GRADIENTS.activeNav,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
              {progress.phase === 'done' ? (
                <CheckCircle2 size={22} color="#86efac" />
              ) : (
                <CircularProgress size={22} thickness={4} sx={{ color: '#fff' }} />
              )}
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" fontWeight={800} sx={{ color: '#fff' }}>
                  {progress.phase === 'done'
                    ? 'Export finished successfully'
                    : progress.phase === 'saving'
                      ? 'Saving file to your device…'
                      : progress.phase === 'downloading'
                        ? 'Downloading export file…'
                        : progress.phase === 'building'
                          ? 'Building export on server…'
                          : 'Connecting to database…'}
                </Typography>
                {progress.filename && (
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'rgba(255,255,255,0.82)',
                      fontFamily: 'ui-monospace, monospace',
                      display: 'block',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {progress.filename}
                  </Typography>
                )}
              </Box>
            </Box>
            <Typography variant="h5" fontWeight={900} sx={{ color: '#fff', flexShrink: 0 }}>
              {Math.round(progress.percent)}%
            </Typography>
          </Box>

          <Box sx={{ p: 2.5, bgcolor: 'white' }}>
            <LinearProgress
              variant="determinate"
              value={Math.min(100, Math.max(0, progress.percent))}
              sx={{
                height: 8,
                borderRadius: 99,
                mb: 2.5,
                bgcolor: HQ_BRAND.tint,
                '& .MuiLinearProgress-bar': {
                  borderRadius: 99,
                  background: HQ_GRADIENTS.headerAccent,
                },
              }}
            />

            <Grid container spacing={2} sx={{ mb: 2.5 }}>
              {[
                { label: 'Elapsed', value: formatDuration(progress.elapsed || 0) },
                {
                  label: 'Remaining',
                  value: progress.phase === 'done' ? '0s' : formatDuration(progress.eta || 0),
                },
                {
                  label: 'Downloaded',
                  value: progress.received
                    ? `${formatBytes(progress.received)}${progress.total ? ` / ${formatBytes(progress.total)}` : ''}`
                    : '—',
                },
              ].map((item) => (
                <Grid item xs={4} key={item.label}>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: 1.5,
                      bgcolor: '#f8fafc',
                      border: '1px solid #eef1f6',
                      textAlign: 'center',
                    }}
                  >
                    <Typography
                      variant="caption"
                      sx={{
                        color: '#94a3b8',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {item.label}
                    </Typography>
                    <Typography variant="body1" fontWeight={800} sx={{ color: '#0f172a', mt: 0.35 }}>
                      {item.value}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {EXPORT_STEPS.map((step, index) => {
                const done = index < activeStep || progress.phase === 'done';
                const active = index === activeStep && progress.phase !== 'done';
                return (
                  <Chip
                    key={step.id}
                    size="small"
                    label={step.label}
                    icon={
                      done ? (
                        <CheckCircle2 size={14} />
                      ) : active ? (
                        <CircularProgress size={12} thickness={6} sx={{ color: 'inherit !important' }} />
                      ) : undefined
                    }
                    sx={{
                      fontWeight: 700,
                      height: 28,
                      bgcolor: done ? '#ecfdf5' : active ? HQ_BRAND.tint : '#f1f5f9',
                      color: done ? '#047857' : active ? HQ_BRAND.primary : '#94a3b8',
                      border: `1px solid ${done ? '#a7f3d0' : active ? HQ_BRAND.tintSoft : '#e2e8f0'}`,
                      '& .MuiChip-icon': { color: 'inherit' },
                    }}
                  />
                );
              })}
            </Box>
          </Box>
        </Paper>
      )}
    </div>
  );
}
