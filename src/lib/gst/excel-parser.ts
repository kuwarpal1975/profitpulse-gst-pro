// ProfitPulse GST Pro — Excel File Parser
// Handles Purchase Register and GSTR-2B Excel formats

import * as XLSX from 'xlsx';
import { PurchaseRegisterRow, GSTR2BRow } from '@/types';
import { normalizeGSTIN, parseDate, validateGSTIN } from './reconciliation-engine';

// ─── COLUMN MAPPINGS ─────────────────────────────────────────────────────────

/**
 * Flexible column name matching — handles variations in Excel headers
 */
const PR_COLUMN_ALIASES: Record<string, string[]> = {
  supplierGstin: ['supplier gstin', 'gstin of supplier', 'gstin', 'supplier_gstin', 'vendor gstin', 'party gstin'],
  supplierName: ['supplier name', 'supplier_name', 'vendor name', 'party name', 'name'],
  invoiceNumber: ['invoice no', 'invoice number', 'bill no', 'bill number', 'voucher no', 'invoice_no'],
  invoiceDate: ['invoice date', 'bill date', 'invoice_date', 'date', 'voucher date'],
  invoiceType: ['invoice type', 'type', 'transaction type'],
  taxableAmount: ['taxable value', 'taxable amount', 'taxable_value', 'base amount', 'assessable value'],
  igst: ['igst amount', 'igst', 'integrated tax', 'igst paid'],
  cgst: ['cgst amount', 'cgst', 'central tax', 'cgst paid'],
  sgst: ['sgst amount', 'sgst', 'state tax', 'sgst paid', 'utgst'],
  cess: ['cess', 'cess amount', 'compensation cess'],
  totalAmount: ['total', 'total amount', 'invoice value', 'total_amount', 'grand total'],
};

const GSTR2B_COLUMN_ALIASES: Record<string, string[]> = {
  ...PR_COLUMN_ALIASES,
  itcEligible: ['itc eligible', 'eligible for itc', 'itc availability', 'itc_eligible'],
  amendmentDate: ['amendment date', 'amended on'],
};

// ─── COLUMN RESOLVER ─────────────────────────────────────────────────────────

function resolveColumn(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const idx = headers.findIndex(
      (h) => h?.toString().toLowerCase().trim() === alias.toLowerCase()
    );
    if (idx !== -1) return idx;
  }
  return -1;
}

function buildColumnMap(
  headers: string[],
  aliases: Record<string, string[]>
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const [field, fieldAliases] of Object.entries(aliases)) {
    map[field] = resolveColumn(headers, fieldAliases);
  }
  return map;
}

// ─── SAFE VALUE EXTRACTORS ───────────────────────────────────────────────────

function safeString(row: unknown[], colIdx: number): string {
  if (colIdx === -1 || colIdx >= row.length) return '';
  const val = row[colIdx];
  return val !== null && val !== undefined ? String(val).trim() : '';
}

function safeNumber(row: unknown[], colIdx: number): number {
  if (colIdx === -1 || colIdx >= row.length) return 0;
  const val = row[colIdx];
  if (val === null || val === undefined || val === '') return 0;
  const num = parseFloat(String(val).replace(/,/g, ''));
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function safeBoolean(row: unknown[], colIdx: number): boolean {
  if (colIdx === -1) return true; // Default eligible
  const val = safeString(row, colIdx).toLowerCase();
  return val !== 'n' && val !== 'no' && val !== 'false' && val !== '0' && val !== 'ineligible';
}

// ─── PARSERS ─────────────────────────────────────────────────────────────────

export interface ParseResult<T> {
  rows: T[];
  errors: ParseError[];
  totalRows: number;
  validRows: number;
}

export interface ParseError {
  row: number;
  field: string;
  message: string;
  value?: string;
}

export function parsePurchaseRegister(buffer: Buffer): ParseResult<PurchaseRegisterRow> {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });

  // Find the correct sheet (look for "Purchase" or use first sheet)
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('purchase')) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  const rawData: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawData.length < 2) {
    return { rows: [], errors: [{ row: 0, field: 'file', message: 'No data rows found' }], totalRows: 0, validRows: 0 };
  }

  // Find header row (scan first 5 rows)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, rawData.length); i++) {
    const row = rawData[i] as string[];
    if (row.some((cell) => cell?.toString().toLowerCase().includes('gstin'))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = (rawData[headerRowIdx] as string[]).map((h) => h?.toString().toLowerCase().trim());
  const colMap = buildColumnMap(headers, PR_COLUMN_ALIASES);

  const rows: PurchaseRegisterRow[] = [];
  const errors: ParseError[] = [];
  let totalRows = 0;

  for (let i = headerRowIdx + 1; i < rawData.length; i++) {
    const raw = rawData[i] as unknown[];
    if (!raw || raw.every((cell) => !cell)) continue; // skip empty rows
    totalRows++;

    const rowErrors: ParseError[] = [];

    const gstin = normalizeGSTIN(safeString(raw, colMap.supplierGstin));
    if (!gstin) {
      rowErrors.push({ row: i + 1, field: 'supplierGstin', message: 'GSTIN is required' });
    } else if (!validateGSTIN(gstin)) {
      rowErrors.push({ row: i + 1, field: 'supplierGstin', message: `Invalid GSTIN: ${gstin}`, value: gstin });
    }

    const invoiceNumber = safeString(raw, colMap.invoiceNumber);
    if (!invoiceNumber) {
      rowErrors.push({ row: i + 1, field: 'invoiceNumber', message: 'Invoice number is required' });
    }

    errors.push(...rowErrors);

    if (rowErrors.some((e) => e.field === 'supplierGstin' && e.message === 'GSTIN is required')) {
      continue; // Skip rows without GSTIN
    }

    const taxableAmount = safeNumber(raw, colMap.taxableAmount);
    const igst = safeNumber(raw, colMap.igst);
    const cgst = safeNumber(raw, colMap.cgst);
    const sgst = safeNumber(raw, colMap.sgst);
    const cess = safeNumber(raw, colMap.cess);

    rows.push({
      supplierGstin: gstin,
      supplierName: safeString(raw, colMap.supplierName),
      invoiceNumber,
      invoiceDate: safeString(raw, colMap.invoiceDate),
      invoiceType: safeString(raw, colMap.invoiceType) || 'B2B',
      taxableAmount,
      igst,
      cgst,
      sgst,
      cess,
      totalAmount: safeNumber(raw, colMap.totalAmount) || taxableAmount + igst + cgst + sgst + cess,
    });
  }

  return { rows, errors, totalRows, validRows: rows.length };
}

export function parseGSTR2B(buffer: Buffer): ParseResult<GSTR2BRow> {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });

  // GSTR-2B may have multiple sheets — find B2B sheet
  const sheetName =
    wb.SheetNames.find((n) => /b2b|gstr.?2b/i.test(n)) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  const rawData: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawData.length < 2) {
    return { rows: [], errors: [{ row: 0, field: 'file', message: 'No data rows found in GSTR-2B' }], totalRows: 0, validRows: 0 };
  }

  // Find header row
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(10, rawData.length); i++) {
    const row = rawData[i] as string[];
    if (row.some((cell) => cell?.toString().toLowerCase().includes('gstin'))) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = (rawData[headerRowIdx] as string[]).map((h) => h?.toString().toLowerCase().trim());
  const colMap = buildColumnMap(headers, GSTR2B_COLUMN_ALIASES);

  const rows: GSTR2BRow[] = [];
  const errors: ParseError[] = [];
  let totalRows = 0;

  for (let i = headerRowIdx + 1; i < rawData.length; i++) {
    const raw = rawData[i] as unknown[];
    if (!raw || raw.every((cell) => !cell)) continue;
    totalRows++;

    const gstin = normalizeGSTIN(safeString(raw, colMap.supplierGstin));
    if (!gstin) continue;

    if (!validateGSTIN(gstin)) {
      errors.push({ row: i + 1, field: 'supplierGstin', message: `Invalid GSTIN: ${gstin}`, value: gstin });
    }

    const invoiceNumber = safeString(raw, colMap.invoiceNumber);
    if (!invoiceNumber) {
      errors.push({ row: i + 1, field: 'invoiceNumber', message: 'Invoice number missing in GSTR-2B row' });
      continue;
    }

    const taxableAmount = safeNumber(raw, colMap.taxableAmount);
    const igst = safeNumber(raw, colMap.igst);
    const cgst = safeNumber(raw, colMap.cgst);
    const sgst = safeNumber(raw, colMap.sgst);
    const cess = safeNumber(raw, colMap.cess);

    rows.push({
      supplierGstin: gstin,
      supplierName: safeString(raw, colMap.supplierName),
      invoiceNumber,
      invoiceDate: safeString(raw, colMap.invoiceDate),
      invoiceType: safeString(raw, colMap.invoiceType) || 'B2B',
      taxableAmount,
      igst,
      cgst,
      sgst,
      cess,
      totalAmount: safeNumber(raw, colMap.totalAmount) || taxableAmount + igst + cgst + sgst + cess,
      itcEligible: safeBoolean(raw, colMap.itcEligible),
      amendmentDate: colMap.amendmentDate !== -1 ? safeString(raw, colMap.amendmentDate) : undefined,
    });
  }

  return { rows, errors, totalRows, validRows: rows.length };
}
