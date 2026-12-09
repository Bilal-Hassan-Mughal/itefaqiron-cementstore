'use client';

import { forwardRef } from 'react';
import { Box } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import {
  SALE_DROPDOWN_LINE,
  SALE_CUSTOMER_DROPDOWN_GRID,
  SALE_PRODUCT_DROPDOWN_GRID,
  saleDropdownRowStyle,
  saleDropdownCellStyle,
  saleDropdownHeaderCell,
} from './sale-utils';

const SALE_DROPDOWN_HEADER_RIGHT = new Set(['Balance', 'Sale rate', 'Cost']);

function headerCellStyle(label, i, total) {
  return {
    ...saleDropdownHeaderCell,
    borderRight: i === total - 1 ? 'none' : SALE_DROPDOWN_LINE,
    justifyContent: label === '#' ? 'center' : SALE_DROPDOWN_HEADER_RIGHT.has(label) ? 'flex-end' : 'flex-start',
    paddingRight: SALE_DROPDOWN_HEADER_RIGHT.has(label) ? 10 : 8,
  };
}

/**
 * Reusable tabular listbox for MUI Autocomplete dropdowns (product / customer).
 * Renders a sticky header row and a virtualised list of option rows.
 */
export function SaleDropdownListbox({ columns, headers, props, listRef, showCost = false, onToggleCost = null }) {
  const { children, ownerState, sx, className, style, slots, slotProps, ...other } = props;
  return (
    <ul
      ref={listRef}
      className={className}
      style={{
        listStyle: 'none',
        margin: 0,
        padding: 0,
        maxHeight: 320,
        overflow: 'auto',
        border: SALE_DROPDOWN_LINE,
        background: '#fff',
        ...style,
      }}
      {...other}
    >
      {headers.length > 0 && (
        <li
          role="presentation"
          aria-hidden
          style={{
            ...saleDropdownRowStyle(columns),
            position: 'sticky',
            top: 0,
            zIndex: 2,
            ...(onToggleCost ? {} : { pointerEvents: 'none' }),
            background: '#d9e2f3',
          }}
        >
          {headers.map((label, i) => (
            <span key={label || `h-${i}`} style={headerCellStyle(label, i, headers.length)}>
              {label === 'Cost' && onToggleCost ? (
                <Box
                  component="span"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleCost();
                  }}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    cursor: 'pointer',
                    pointerEvents: 'auto',
                    userSelect: 'none',
                    '&:hover': { color: '#0284c7' },
                  }}
                  title={showCost ? 'Hide Cost Rate' : 'Show Cost Rate'}
                >
                  <span>{label}</span>
                  {showCost ? (
                    <VisibilityIcon sx={{ fontSize: 13, color: '#1e3a5f' }} />
                  ) : (
                    <VisibilityOffIcon sx={{ fontSize: 13, color: '#64748b' }} />
                  )}
                </Box>
              ) : (
                label
              )}
            </span>
          ))}
        </li>
      )}
      {children}
    </ul>
  );
}

/**
 * Pre-configured tabular listbox for customer autocomplete.
 * Shows columns: #, Name, Phone, Address, Balance.
 */
export const SaleCustomerDropdownListbox = forwardRef(function SaleCustomerDropdownListbox(props, ref) {
  return (
    <SaleDropdownListbox
      listRef={ref}
      props={props}
      columns={SALE_CUSTOMER_DROPDOWN_GRID}
      headers={['#', 'Name', 'Phone', 'Address', 'Balance']}
    />
  );
});

export const SaleProductDropdownListbox = forwardRef(function SaleProductDropdownListbox(props, ref) {
  const { showCost, onToggleCost, ...restProps } = props;
  return (
    <SaleDropdownListbox
      listRef={ref}
      props={restProps}
      columns={SALE_PRODUCT_DROPDOWN_GRID}
      headers={['#', 'Product', 'Stock', 'Cost']}
      showCost={showCost}
      onToggleCost={onToggleCost}
    />
  );
});

/**
 * Tabular product row — #, Product, Stock, Cost (with eye toggle), matching Purchase page dropdown.
 */
export function createSaleProductRenderOption({
  visibleCrates,
  toggleVisibleCrate,
  fmtRateQty,
  selectedStoreId = null,
  showAllCost = false,
}) {
  return function renderSaleProductOption(props, option, { index } = {}) {
    const { key, ownerState, ...optionProps } = props;
    const rawUnit = option.pro_unit ? String(option.pro_unit).trim() : '';
    const cleanUnit =
      rawUnit && rawUnit.toLowerCase() !== 'null' && rawUnit.toLowerCase() !== 'undefined'
        ? rawUnit
        : '';

    const storeIdNum = selectedStoreId ? parseInt(selectedStoreId, 10) : null;
    const storeStockEntry = storeIdNum
      ? option.store_stocks?.find((s) => Number(s.store_id) === storeIdNum)
      : null;
    const stockQty =
      storeStockEntry != null
        ? parseFloat(storeStockEntry.stock_quantity || 0)
        : option.store_stocks?.length
          ? option.store_stocks.reduce((sum, s) => sum + parseFloat(s.stock_quantity || 0), 0)
          : option.pro_stock_qnty != null
            ? parseFloat(option.pro_stock_qnty || 0)
            : 0;
    const formattedQty = Number.isFinite(stockQty)
      ? Math.abs(stockQty) < 0.001
        ? 0
        : stockQty % 1 === 0
          ? stockQty
          : parseFloat(stockQty.toFixed(2))
      : 0;
    const stockLabel = `${formattedQty.toLocaleString()}${cleanUnit ? ` ${cleanUnit}` : ''}`;

    const isCostVisible = showAllCost || visibleCrates.includes(option.pro_id);
    const costText =
      option.pro_cost_price !== undefined && option.pro_cost_price !== null && option.pro_cost_price !== ''
        ? fmtRateQty(option.pro_cost_price)
        : '0';

    return (
      <li
        key={option.pro_id ?? key}
        {...optionProps}
        style={{ ...saleDropdownRowStyle(SALE_PRODUCT_DROPDOWN_GRID), ...optionProps.style }}
      >
        <span style={{ ...saleDropdownCellStyle, justifyContent: 'center', color: '#64748b', fontSize: 12, fontWeight: 700 }}>
          {(index ?? 0) + 1}
        </span>
        <span title={option.pro_title || ''} style={{ ...saleDropdownCellStyle, fontWeight: 600, color: '#111827' }}>
          {option.pro_title || ''}
        </span>
        <span
          title={stockLabel}
          style={{
            ...saleDropdownCellStyle,
            fontVariantNumeric: 'tabular-nums',
            justifyContent: 'flex-end',
            fontWeight: 600,
            color: stockQty > 0 ? '#15803d' : '#64748b',
          }}
        >
          {stockLabel}
        </span>
        <span
          style={{
            ...saleDropdownCellStyle,
            borderRight: 'none',
            justifyContent: 'flex-end',
            fontVariantNumeric: 'tabular-nums',
            fontSize: 12,
            fontWeight: 600,
            gap: 4,
          }}
        >
          <span>{isCostVisible ? costText : '••••••'}</span>
          <Box
            component="span"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleVisibleCrate(option.pro_id);
            }}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              cursor: 'pointer',
              pointerEvents: 'auto',
              p: 0.25,
              borderRadius: 0.5,
              color: isCostVisible ? '#0284c7' : '#94a3b8',
              '&:hover': { color: '#0284c7', bgcolor: 'rgba(2, 132, 199, 0.12)' },
            }}
            title={isCostVisible ? 'Hide Cost' : 'Show Cost'}
          >
            {isCostVisible ? (
              <VisibilityIcon sx={{ fontSize: 13 }} />
            ) : (
              <VisibilityOffIcon sx={{ fontSize: 13 }} />
            )}
          </Box>
        </span>
      </li>
    );
  };
}

export default SaleDropdownListbox;
