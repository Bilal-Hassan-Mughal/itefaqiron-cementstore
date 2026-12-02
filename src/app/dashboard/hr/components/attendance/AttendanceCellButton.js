'use client';

import { Box, Typography, Tooltip } from '@mui/material';
import { KeyboardArrowDown } from '@mui/icons-material';
import { PRIMARY } from './attendanceSheetShared';

export default function AttendanceCellButton({
  meta, edited, clickable, isTodayCol, isPastCol, onClick,
  status, absentNote,
}) {
  const isEmptyCell = clickable && (meta.label === '-' || meta.label === '—');
  const isAbsent = status === 'ABSENT';
  const noteText = String(absentNote || '').trim();
  const hasAbsentNote = isAbsent && noteText.length > 0;

  const cell = (
    <Box
      component={clickable ? 'button' : 'span'}
      type={clickable ? 'button' : undefined}
      onClick={clickable ? (e) => { e.stopPropagation(); onClick?.(e); } : undefined}
      sx={{
        width: 42,
        height: hasAbsentNote ? 38 : 34,
        mx: 'auto',
        borderRadius: '8px',
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        p: 0,
        bgcolor: isEmptyCell ? '#fff' : meta.bg,
        color: meta.color,
        border: edited
          ? `2px solid ${PRIMARY}`
          : isEmptyCell
            ? meta.beforeJoin
              ? '1px dashed #cbd5e1'
              : isPastCol
                ? '1px dashed #94a3b8'
                : '1px dashed #64748b'
            : hasAbsentNote
              ? '1px solid #fca5a5'
              : '1px solid transparent',
        transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: clickable ? 'pointer' : 'default',
        font: 'inherit',
        outline: 'none',
        pointerEvents: clickable ? 'auto' : 'none',
        position: 'relative',
        zIndex: 1,
        ...(clickable && {
          '&:hover': {
            borderColor: isTodayCol ? PRIMARY : '#94a3b8',
            transform: 'scale(1.06)',
            boxShadow: '0 4px 12px rgba(15,23,42,0.12)',
          },
          '&:active': { transform: 'scale(0.98)' },
        }),
      }}
    >
      {hasAbsentNote && (
        <Box
          sx={{
            position: 'absolute',
            top: 3,
            right: 4,
            width: 5,
            height: 5,
            borderRadius: '50%',
            bgcolor: '#dc2626',
            boxShadow: '0 0 0 1px #fff',
          }}
        />
      )}
      <Typography component="span" sx={{ fontSize: '0.78rem', fontWeight: 800, lineHeight: 1 }}>
        {meta.label}
      </Typography>
      {clickable && (
        <KeyboardArrowDown sx={{ fontSize: 13, opacity: hasAbsentNote ? 0.55 : 0.35, mt: -0.1 }} />
      )}
    </Box>
  );

  if (hasAbsentNote) {
    return (
      <Tooltip
        title={(
          <Box sx={{ maxWidth: 260 }}>
            <Typography sx={{ fontSize: '0.7rem', fontWeight: 800, mb: 0.35 }}>Absent — reason</Typography>
            <Typography sx={{ fontSize: '0.75rem', lineHeight: 1.4 }}>{noteText}</Typography>
            <Typography sx={{ fontSize: '0.65rem', color: '#cbd5e1', mt: 0.5 }}>Click to edit</Typography>
          </Box>
        )}
        arrow
        placement="top"
        enterDelay={280}
      >
        {cell}
      </Tooltip>
    );
  }

  if (isAbsent && clickable) {
    return (
      <Tooltip title="Absent — click to add reason" arrow placement="top" enterDelay={400}>
        {cell}
      </Tooltip>
    );
  }

  return cell;
}