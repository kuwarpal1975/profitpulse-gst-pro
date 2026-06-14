// ProfitPulse GST Pro — Excel Export Service
// Generates formatted Excel workbooks for reconciliation reports

import ExcelJS from 'exceljs';
import { prisma } from '@/lib/utils/prisma';

// ─── STYLES ──────────────────────────────────────────────────────────────────

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF4F46E5' }, // indigo-600
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  color: { argb: 'FFFFFFFF' },
  bold: true,
  size: 10,
};

const STATUS_COLORS: Record<string, string> = {
  MATCHED: 'FFD1FAE5',          // emerald-100
  MISSING_IN_2B: 'FFFEF3C7',   // amber-100
  MISSING_IN_PR: 'FFDBEAFE',   // blue-100
  AMOUNT_MISMATCH: 'FFFFEDD5', // orange-100
  GSTIN_MISMATCH: 'FFFEE2E2',  // red-100
  DUPLICATE: 'FFEDE9FE',       // violet-100
};

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF4338CA' } },
    };
  });
  row.height = 28;
}

function addInvoiceSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  invoices: {
    supplierGstin: string;
    supplierName: string | null;
    invoiceNumber: string;
    invoiceDate: Date;
    invoiceType: string;
    taxableAmount: number | { toNumber(): number };
    igst: number | { toNumber(): number };
    cgst: number | { toNumber(): number };
    sgst: number | { toNumber(): number };
    cess: number | { toNumber(): number };
    totalAmount: number | { toNumber(): number };
    matchStatus: string;
    taxableDiff: number | { toNumber(): number } | null;
    igstDiff: number | { toNumber(): number } | null;
    cgstDiff: number | { toNumber(): number } | null;
    sgstDiff: number | { toNumber(): number } | null;
    mismatchReasons: unknown;
  }[],
  includeDiff = false
) {
  const ws = wb.addWorksheet(sheetName, {
    sheetView: { showGridLines: true },
    pageSetup: { orientation: 'landscape', fitToPage: true },
  });

  const columns: ExcelJS.Column[] = [
    { header: 'Supplier GSTIN', key: 'gstin', width: 20 },
    { header: 'Supplier Name', key: 'name', width: 28 },
    { header: 'Invoice No', key: 'invNo', width: 18 },
    { header: 'Invoice Date', key: 'date', width: 14 },
    { header: 'Type', key: 'type', width: 8 },
    { header: 'Taxable Value (₹)', key: 'taxable', width: 18 },
    { header: 'IGST (₹)', key: 'igst', width: 14 },
    { header: 'CGST (₹)', key: 'cgst', width: 14 },
    { header: 'SGST (₹)', key: 'sgst', width: 14 },
    { header: 'Cess (₹)', key: 'cess', width: 12 },
    { header: 'Total (₹)', key: 'total', width: 16 },
    { header: 'Status', key: 'status', width: 18 },
  ];

  if (includeDiff) {
    columns.push(
      { header: 'Taxable Diff (₹)', key: 'taxDiff', width: 16 },
      { header: 'IGST Diff (₹)', key: 'igstDiff', width: 14 },
      { header: 'CGST Diff (₹)', key: 'cgstDiff', width: 14 },
      { header: 'SGST Diff (₹)', key: 'sgstDiff', width: 14 },
      { header: 'Mismatch Reasons', key: 'reasons', width: 30 },
    );
  }

  ws.columns = columns;
  styleHeaderRow(ws.getRow(1));

  const numFmt = '₹#,##0.00';
  const toNum = (v: number | { toNumber(): number } | null) =>
    v == null ? 0 : typeof v === 'object' ? v.toNumber() : Number(v);

  invoices.forEach((inv) => {
    const row = ws.addRow({
      gstin: inv.supplierGstin,
      name: inv.supplierName || '',
      invNo: inv.invoiceNumber,
      date: inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '',
      type: inv.invoiceType,
      taxable: toNum(inv.taxableAmount),
      igst: toNum(inv.igst),
      cgst: toNum(inv.cgst),
      sgst: toNum(inv.sgst),
      cess: toNum(inv.cess),
      total: toNum(inv.totalAmount),
      status: inv.matchStatus.replace(/_/g, ' '),
      ...(includeDiff && {
        taxDiff: toNum(inv.taxableDiff),
        igstDiff: toNum(inv.igstDiff),
        cgstDiff: toNum(inv.cgstDiff),
        sgstDiff: toNum(inv.sgstDiff),
        reasons: Array.isArray(inv.mismatchReasons) ? inv.mismatchReasons.join(', ') : '',
      }),
    });

    // Color-code by status
    const color = STATUS_COLORS[inv.matchStatus];
    if (color) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      });
    }

    // Format currency cells
    ['taxable', 'igst', 'cgst', 'sgst', 'cess', 'total'].forEach((key) => {
      const cell = row.getCell(key);
      cell.numFmt = numFmt;
      cell.alignment = { horizontal: 'right' };
    });

    if (includeDiff) {
      ['taxDiff', 'igstDiff', 'cgstDiff', 'sgstDiff'].forEach((key) => {
        const cell = row.getCell(key);
        cell.numFmt = numFmt;
        cell.alignment = { horizontal: 'right' };
        if (typeof cell.value === 'number' && Math.abs(cell.value) > 0) {
          cell.font = { color: { argb: cell.value > 0 ? 'FFDC2626' : 'FF16A34A' }, bold: true };
        }
      });
    }

    row.height = 18;
  });

  // Auto-filter
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  // Freeze header row
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

// ─── MAIN EXPORT FUNCTION ────────────────────────────────────────────────────

export async function generateReconciliationExcel(
  reconciliationId: string,
  organizationId: string
): Promise<Buffer> {
  const reconciliation = await prisma.reconciliation.findFirst({
    where: { id: reconciliationId, organizationId },
    include: { report: true },
  });

  if (!reconciliation) throw new Error('Reconciliation not found');

  const invoices = await prisma.invoice.findMany({
    where: { reconciliationId },
    orderBy: [{ matchStatus: 'asc' }, { supplierName: 'asc' }],
  });

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ProfitPulse GST Pro';
  wb.created = new Date();
  wb.modified = new Date();
  wb.properties.date1904 = false;

  // ── Sheet 1: Summary ──────────────────────────────────────────────────────
  const summaryWs = wb.addWorksheet('Summary', {
    sheetView: { showGridLines: false },
  });

  summaryWs.getColumn('A').width = 35;
  summaryWs.getColumn('B').width = 22;

  const title = summaryWs.addRow(['ProfitPulse GST Pro — Reconciliation Report']);
  title.getCell(1).font = { bold: true, size: 14, color: { argb: 'FF4F46E5' } };
  summaryWs.addRow([]);

  const metaRows = [
    ['Reconciliation Name', reconciliation.name],
    ['Tax Period', reconciliation.taxPeriod],
    ['Generated On', new Date().toLocaleDateString('en-IN', { dateStyle: 'long' })],
    ['Status', reconciliation.status],
    [''],
    ['── Invoice Summary ──', ''],
    ['Total PR Invoices', reconciliation.totalPRInvoices],
    ['Total GSTR-2B Invoices', reconciliation.total2BInvoices],
    ['Matched', reconciliation.matchedCount],
    ['Missing in GSTR-2B', reconciliation.missingIn2BCount],
    ['Missing in Purchase Register', reconciliation.missingInPRCount],
    ['Mismatches', reconciliation.mismatchCount],
    ['Duplicates', reconciliation.duplicateCount],
    [''],
    ['── ITC Analysis ──', ''],
    ['ITC Claimed (Purchase Register)', Number(reconciliation.totalITCClaimed)],
    ['ITC Available (GSTR-2B)', Number(reconciliation.totalITCAvailable)],
    ['ITC Difference', Number(reconciliation.itcDifference)],
  ];

  metaRows.forEach(([label, value]) => {
    const row = summaryWs.addRow([label, value]);
    if (String(label).startsWith('──')) {
      row.getCell(1).font = { bold: true, color: { argb: 'FF4338CA' } };
    }
    if (typeof value === 'number') {
      row.getCell(2).numFmt = '₹#,##0.00';
      row.getCell(2).alignment = { horizontal: 'right' };
    }
  });

  // ── Sheet 2: All Invoices ─────────────────────────────────────────────────
  addInvoiceSheet(wb, 'All Invoices', invoices as Parameters<typeof addInvoiceSheet>[2], true);

  // ── Sheet 3: Matched ──────────────────────────────────────────────────────
  const matched = invoices.filter((i) => i.matchStatus === 'MATCHED');
  if (matched.length > 0) addInvoiceSheet(wb, `Matched (${matched.length})`, matched as Parameters<typeof addInvoiceSheet>[2]);

  // ── Sheet 4: Missing in 2B ────────────────────────────────────────────────
  const missing2B = invoices.filter((i) => i.matchStatus === 'MISSING_IN_2B');
  if (missing2B.length > 0) addInvoiceSheet(wb, `Missing in 2B (${missing2B.length})`, missing2B as Parameters<typeof addInvoiceSheet>[2]);

  // ── Sheet 5: Missing in PR ────────────────────────────────────────────────
  const missingPR = invoices.filter((i) => i.matchStatus === 'MISSING_IN_PR');
  if (missingPR.length > 0) addInvoiceSheet(wb, `Missing in PR (${missingPR.length})`, missingPR as Parameters<typeof addInvoiceSheet>[2]);

  // ── Sheet 6: Mismatches ───────────────────────────────────────────────────
  const mismatches = invoices.filter((i) =>
    ['AMOUNT_MISMATCH', 'GSTIN_MISMATCH'].includes(i.matchStatus)
  );
  if (mismatches.length > 0) addInvoiceSheet(wb, `Mismatches (${mismatches.length})`, mismatches as Parameters<typeof addInvoiceSheet>[2], true);

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
