// ProfitPulse GST Pro — GST Reconciliation Engine
// Production-grade reconciliation algorithm

import {
  PurchaseRegisterRow,
  GSTR2BRow,
  ReconciliationResult,
  MatchedInvoice,
  GSTINMismatch,
  AmountMismatch,
  DuplicateInvoice,
  InvoiceDifferences,
  ReconciliationSummary,
} from '@/types';

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

/** Tolerance for floating point tax amount comparisons (₹ 1.00) */
const AMOUNT_TOLERANCE = 1.0;

/** GSTIN validation regex (India standard) */
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

// ─── UTILITIES ───────────────────────────────────────────────────────────────

export function normalizeGSTIN(gstin: string): string {
  return gstin.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizeInvoiceNumber(invNo: string): string {
  return invNo.trim().toUpperCase().replace(/[-/\s]/g, '');
}

export function validateGSTIN(gstin: string): boolean {
  return GSTIN_REGEX.test(normalizeGSTIN(gstin));
}

export function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  // Handle DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD
  const formats = [
    /^(\d{2})[/-](\d{2})[/-](\d{4})$/,
    /^(\d{4})-(\d{2})-(\d{2})$/,
  ];
  for (const fmt of formats) {
    const match = dateStr.match(fmt);
    if (match) {
      if (fmt === formats[0]) {
        return new Date(`${match[3]}-${match[2]}-${match[1]}`);
      }
      return new Date(dateStr);
    }
  }
  return null;
}

function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}

function totalTax(row: PurchaseRegisterRow | GSTR2BRow): number {
  return roundToTwo(row.igst + row.cgst + row.sgst + row.cess);
}

function isAmountMatch(a: number, b: number): boolean {
  return Math.abs(roundToTwo(a) - roundToTwo(b)) <= AMOUNT_TOLERANCE;
}

// ─── DUPLICATE DETECTION ─────────────────────────────────────────────────────

function detectDuplicates(
  prRows: PurchaseRegisterRow[],
  gstr2bRows: GSTR2BRow[]
): DuplicateInvoice[] {
  const duplicates: DuplicateInvoice[] = [];

  // Check duplicates within PR
  const prMap = new Map<string, PurchaseRegisterRow[]>();
  for (const row of prRows) {
    const key = `${normalizeGSTIN(row.supplierGstin)}__${normalizeInvoiceNumber(row.invoiceNumber)}`;
    if (!prMap.has(key)) prMap.set(key, []);
    prMap.get(key)!.push(row);
  }
  for (const [, entries] of prMap) {
    if (entries.length > 1) {
      duplicates.push({
        invoiceNumber: entries[0].invoiceNumber,
        supplierGstin: entries[0].supplierGstin,
        occurrences: entries,
        source: 'PR',
      });
    }
  }

  // Check duplicates within 2B
  const gstr2bMap = new Map<string, GSTR2BRow[]>();
  for (const row of gstr2bRows) {
    const key = `${normalizeGSTIN(row.supplierGstin)}__${normalizeInvoiceNumber(row.invoiceNumber)}`;
    if (!gstr2bMap.has(key)) gstr2bMap.set(key, []);
    gstr2bMap.get(key)!.push(row);
  }
  for (const [, entries] of gstr2bMap) {
    if (entries.length > 1) {
      duplicates.push({
        invoiceNumber: entries[0].invoiceNumber,
        supplierGstin: entries[0].supplierGstin,
        occurrences: entries,
        source: '2B',
      });
    }
  }

  return duplicates;
}

// ─── CORE MATCHING ALGORITHM ─────────────────────────────────────────────────

/**
 * Fuzzy match score between a PR row and a 2B row.
 * Score 0–100; >70 = likely match.
 */
function computeMatchScore(
  pr: PurchaseRegisterRow,
  gstr2b: GSTR2BRow
): number {
  let score = 0;

  // GSTIN exact match: 40 pts
  if (normalizeGSTIN(pr.supplierGstin) === normalizeGSTIN(gstr2b.supplierGstin)) {
    score += 40;
  }

  // Invoice number exact match: 30 pts, normalized match: 20 pts
  const prInv = normalizeInvoiceNumber(pr.invoiceNumber);
  const gbInv = normalizeInvoiceNumber(gstr2b.invoiceNumber);
  if (prInv === gbInv) {
    score += 30;
  } else if (prInv.includes(gbInv) || gbInv.includes(prInv)) {
    score += 20;
  }

  // Total tax amount match: 20 pts, within tolerance: 10 pts
  const prTax = totalTax(pr);
  const gbTax = totalTax(gstr2b);
  if (isAmountMatch(prTax, gbTax)) {
    score += isAmountMatch(prTax, gbTax) ? 20 : 10;
  }

  // Taxable amount: 10 pts
  if (isAmountMatch(pr.taxableAmount, gstr2b.taxableAmount)) {
    score += 10;
  }

  return score;
}

function calculateDifferences(
  pr: PurchaseRegisterRow,
  gstr2b: GSTR2BRow
): InvoiceDifferences | null {
  const diffs: InvoiceDifferences = {};
  let hasDiff = false;

  const fields: (keyof Pick<
    PurchaseRegisterRow,
    'taxableAmount' | 'igst' | 'cgst' | 'sgst' | 'cess'
  >)[] = ['taxableAmount', 'igst', 'cgst', 'sgst', 'cess'];

  for (const field of fields) {
    const diff = roundToTwo(pr[field] - gstr2b[field]);
    if (Math.abs(diff) > AMOUNT_TOLERANCE) {
      (diffs as Record<string, number>)[field] = diff;
      hasDiff = true;
    }
  }

  // Invoice number difference
  if (normalizeInvoiceNumber(pr.invoiceNumber) !== normalizeInvoiceNumber(gstr2b.invoiceNumber)) {
    diffs.invoiceNumber = true;
    hasDiff = true;
  }

  return hasDiff ? diffs : null;
}

// ─── MAIN RECONCILIATION ENGINE ──────────────────────────────────────────────

export async function reconcileGST(
  prRows: PurchaseRegisterRow[],
  gstr2bRows: GSTR2BRow[]
): Promise<ReconciliationResult> {
  const startTime = Date.now();

  // Phase 1: Detect duplicates before matching
  const duplicates = detectDuplicates(prRows, gstr2bRows);

  // De-duplicate for matching (keep first occurrence)
  const prDeduped = deduplicateRows(prRows);
  const gstr2bDeduped = deduplicateRows(gstr2bRows);

  // Phase 2: Build lookup maps for O(1) access
  // Primary key: GSTIN + normalized invoice number
  const gstr2bMap = new Map<string, GSTR2BRow>();
  const gstr2bGstinMap = new Map<string, GSTR2BRow[]>();

  for (const row of gstr2bDeduped) {
    const primaryKey = `${normalizeGSTIN(row.supplierGstin)}__${normalizeInvoiceNumber(row.invoiceNumber)}`;
    gstr2bMap.set(primaryKey, row);

    const gstinKey = normalizeGSTIN(row.supplierGstin);
    if (!gstr2bGstinMap.has(gstinKey)) gstr2bGstinMap.set(gstinKey, []);
    gstr2bGstinMap.get(gstinKey)!.push(row);
  }

  // Phase 3: Match PR against 2B
  const matched: MatchedInvoice[] = [];
  const missingIn2B: PurchaseRegisterRow[] = [];
  const gstinMismatches: GSTINMismatch[] = [];
  const amountMismatches: AmountMismatch[] = [];
  const matchedGstr2bKeys = new Set<string>();

  for (const prRow of prDeduped) {
    const prGstin = normalizeGSTIN(prRow.supplierGstin);
    const prInvNorm = normalizeInvoiceNumber(prRow.invoiceNumber);
    const primaryKey = `${prGstin}__${prInvNorm}`;

    // Attempt 1: Exact match (GSTIN + invoice number)
    if (gstr2bMap.has(primaryKey)) {
      const gstr2bRow = gstr2bMap.get(primaryKey)!;
      const diffs = calculateDifferences(prRow, gstr2bRow);
      const score = computeMatchScore(prRow, gstr2bRow);

      matchedGstr2bKeys.add(primaryKey);

      if (diffs && (diffs.taxableAmount || diffs.igst || diffs.cgst || diffs.sgst)) {
        // Amounts mismatch — still matched but flag it
        amountMismatches.push({
          supplierGstin: prRow.supplierGstin,
          supplierName: prRow.supplierName,
          invoiceNumber: prRow.invoiceNumber,
          invoiceDate: prRow.invoiceDate,
          prTaxable: prRow.taxableAmount,
          gstr2bTaxable: gstr2bRow.taxableAmount,
          prTax: totalTax(prRow),
          gstr2bTax: totalTax(gstr2bRow),
          difference: roundToTwo(totalTax(prRow) - totalTax(gstr2bRow)),
        });
        matched.push({ prInvoice: prRow, gstr2bInvoice: gstr2bRow, differences: diffs, matchScore: score });
      } else {
        matched.push({ prInvoice: prRow, gstr2bInvoice: gstr2bRow, differences: null, matchScore: score });
      }
      continue;
    }

    // Attempt 2: Fuzzy match — same invoice number, different GSTIN (GSTIN mismatch)
    let foundGstinMismatch = false;
    for (const [, gstr2bRows2] of gstr2bGstinMap) {
      for (const gstr2bRow of gstr2bRows2) {
        if (normalizeInvoiceNumber(gstr2bRow.invoiceNumber) === prInvNorm &&
          isAmountMatch(prRow.taxableAmount, gstr2bRow.taxableAmount)) {
          const gstr2bKey = `${normalizeGSTIN(gstr2bRow.supplierGstin)}__${prInvNorm}`;
          if (!matchedGstr2bKeys.has(gstr2bKey)) {
            gstinMismatches.push({
              prGstin: prRow.supplierGstin,
              gstr2bGstin: gstr2bRow.supplierGstin,
              invoiceNumber: prRow.invoiceNumber,
              supplierName: prRow.supplierName || gstr2bRow.supplierName,
              taxableAmount: prRow.taxableAmount,
              totalTax: totalTax(prRow),
            });
            matchedGstr2bKeys.add(gstr2bKey);
            foundGstinMismatch = true;
            break;
          }
        }
      }
      if (foundGstinMismatch) break;
    }

    if (!foundGstinMismatch) {
      // Phase 4: Try fuzzy matching by score
      let bestMatch: GSTR2BRow | null = null;
      let bestScore = 0;

      const candidatePool = gstr2bGstinMap.get(prGstin) || [];
      for (const candidate of candidatePool) {
        const key = `${normalizeGSTIN(candidate.supplierGstin)}__${normalizeInvoiceNumber(candidate.invoiceNumber)}`;
        if (matchedGstr2bKeys.has(key)) continue;
        const score = computeMatchScore(prRow, candidate);
        if (score > bestScore && score >= 70) {
          bestScore = score;
          bestMatch = candidate;
        }
      }

      if (bestMatch) {
        const key = `${normalizeGSTIN(bestMatch.supplierGstin)}__${normalizeInvoiceNumber(bestMatch.invoiceNumber)}`;
        matchedGstr2bKeys.add(key);
        const diffs = calculateDifferences(prRow, bestMatch);
        matched.push({ prInvoice: prRow, gstr2bInvoice: bestMatch, differences: diffs, matchScore: bestScore });
      } else {
        missingIn2B.push(prRow);
      }
    }
  }

  // Phase 5: Find invoices in 2B but not in PR
  const missingInPR: GSTR2BRow[] = [];
  for (const row of gstr2bDeduped) {
    const key = `${normalizeGSTIN(row.supplierGstin)}__${normalizeInvoiceNumber(row.invoiceNumber)}`;
    if (!matchedGstr2bKeys.has(key)) {
      missingInPR.push(row);
    }
  }

  // Phase 6: Calculate ITC summary
  const totalITCInPR = prDeduped.reduce((sum, r) => sum + totalTax(r), 0);
  const totalITCIn2B = gstr2bDeduped
    .filter((r) => r.itcEligible)
    .reduce((sum, r) => sum + totalTax(r), 0);

  const eligibleITC = matched
    .filter((m) => m.gstr2bInvoice.itcEligible)
    .reduce((sum, m) => sum + totalTax(m.gstr2bInvoice), 0);

  const summary: ReconciliationSummary = {
    totalPRInvoices: prDeduped.length,
    total2BInvoices: gstr2bDeduped.length,
    matchedCount: matched.length,
    missingIn2BCount: missingIn2B.length,
    missingInPRCount: missingInPR.length,
    gstinMismatchCount: gstinMismatches.length,
    amountMismatchCount: amountMismatches.length,
    duplicateCount: duplicates.length,
    totalITCInPR: roundToTwo(totalITCInPR),
    totalITCIn2B: roundToTwo(totalITCIn2B),
    eligibleITC: roundToTwo(eligibleITC),
    itcDifference: roundToTwo(totalITCInPR - totalITCIn2B),
    matchRate: prDeduped.length > 0
      ? roundToTwo((matched.length / prDeduped.length) * 100)
      : 0,
  };

  console.log(`[Reconciliation] Completed in ${Date.now() - startTime}ms`);

  return {
    matched,
    missingIn2B,
    missingInPR,
    gstinMismatches,
    amountMismatches,
    duplicates,
    summary,
  };
}

function deduplicateRows<T extends PurchaseRegisterRow | GSTR2BRow>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = `${normalizeGSTIN(row.supplierGstin)}__${normalizeInvoiceNumber(row.invoiceNumber)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
