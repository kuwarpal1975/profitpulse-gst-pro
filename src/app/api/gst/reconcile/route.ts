// POST /api/gst/reconcile
// Accepts multipart/form-data with purchase_register and gstr_2b files

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { prisma } from '@/lib/utils/prisma';
import { parsePurchaseRegister, parseGSTR2B } from '@/lib/gst/excel-parser';
import { reconcileGST } from '@/lib/gst/reconciliation-engine';
import { ApiResponse, PLAN_CONFIG } from '@/types';

export const runtime = 'nodejs';
export const maxDuration = 120; // 2 min timeout for large files

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const planConfig = PLAN_CONFIG[user.organization.plan];

    // Check reconciliation quota
    if (planConfig.features.maxReconciliations !== -1) {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const monthlyCount = await prisma.reconciliation.count({
        where: {
          organizationId: user.organizationId,
          createdAt: { gte: monthStart },
          status: { in: ['COMPLETED', 'PROCESSING'] },
        },
      });

      if (monthlyCount >= planConfig.features.maxReconciliations) {
        return NextResponse.json<ApiResponse>(
          {
            success: false,
            error: `Monthly limit of ${planConfig.features.maxReconciliations} reconciliations reached. Upgrade your plan.`,
          },
          { status: 403 }
        );
      }
    }

    // Parse multipart form data
    const formData = await req.formData();
    const prFile = formData.get('purchase_register') as File | null;
    const gstr2bFile = formData.get('gstr_2b') as File | null;
    const taxPeriod = formData.get('tax_period') as string;
    const name = formData.get('name') as string;

    if (!prFile || !gstr2bFile) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Both Purchase Register and GSTR-2B files are required' },
        { status: 400 }
      );
    }

    if (!taxPeriod || !taxPeriod.match(/^\d{4}-\d{2}$/)) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Tax period must be in YYYY-MM format (e.g., 2024-03)' },
        { status: 400 }
      );
    }

    // Create pending reconciliation record
    const reconciliation = await prisma.reconciliation.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        name: name || `Reconciliation ${taxPeriod}`,
        taxPeriod,
        status: 'PROCESSING',
      },
    });

    // Parse files
    const prBuffer = Buffer.from(await prFile.arrayBuffer());
    const gstr2bBuffer = Buffer.from(await gstr2bFile.arrayBuffer());

    const prResult = parsePurchaseRegister(prBuffer);
    const gstr2bParseResult = parseGSTR2B(gstr2bBuffer);

    if (prResult.validRows === 0) {
      await prisma.reconciliation.update({
        where: { id: reconciliation.id },
        data: { status: 'FAILED', errorMessage: 'No valid rows in Purchase Register' },
      });
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'No valid rows found in Purchase Register file' },
        { status: 400 }
      );
    }

    // Check invoice limit
    const maxInvoices = planConfig.features.maxInvoicesPerRecon;
    if (maxInvoices !== -1 && prResult.validRows > maxInvoices) {
      await prisma.reconciliation.update({
        where: { id: reconciliation.id },
        data: { status: 'FAILED', errorMessage: 'Invoice limit exceeded' },
      });
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: `Your plan supports up to ${maxInvoices} invoices per reconciliation. Found ${prResult.validRows}.`,
        },
        { status: 403 }
      );
    }

    // Run reconciliation engine
    const startTime = Date.now();
    const result = await reconcileGST(prResult.rows, gstr2bParseResult.rows);
    const processingTime = Date.now() - startTime;

    // Build invoice DB records
    const invoiceRecords: Parameters<typeof prisma.invoice.createMany>[0]['data'] = [];

    // Matched invoices
    for (const m of result.matched) {
      invoiceRecords.push({
        reconciliationId: reconciliation.id,
        organizationId: user.organizationId,
        supplierGstin: m.prInvoice.supplierGstin,
        supplierName: m.prInvoice.supplierName,
        invoiceNumber: m.prInvoice.invoiceNumber,
        invoiceDate: new Date(m.prInvoice.invoiceDate) || new Date(),
        invoiceType: m.prInvoice.invoiceType,
        taxableAmount: m.prInvoice.taxableAmount,
        igst: m.prInvoice.igst,
        cgst: m.prInvoice.cgst,
        sgst: m.prInvoice.sgst,
        cess: m.prInvoice.cess,
        totalAmount: m.prInvoice.totalAmount,
        matchStatus: m.differences ? 'AMOUNT_MISMATCH' : 'MATCHED',
        source: 'BOTH',
        prInvoiceNumber: m.prInvoice.invoiceNumber,
        gstr2bInvoiceNumber: m.gstr2bInvoice.invoiceNumber,
        taxableDiff: m.differences?.taxableAmount || null,
        igstDiff: m.differences?.igst || null,
        cgstDiff: m.differences?.cgst || null,
        sgstDiff: m.differences?.sgst || null,
        mismatchReasons: m.differences ? Object.keys(m.differences) : null,
      });
    }

    // Missing in 2B
    for (const inv of result.missingIn2B) {
      invoiceRecords.push({
        reconciliationId: reconciliation.id,
        organizationId: user.organizationId,
        supplierGstin: inv.supplierGstin,
        supplierName: inv.supplierName,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: new Date(inv.invoiceDate) || new Date(),
        invoiceType: inv.invoiceType,
        taxableAmount: inv.taxableAmount,
        igst: inv.igst,
        cgst: inv.cgst,
        sgst: inv.sgst,
        cess: inv.cess,
        totalAmount: inv.totalAmount,
        matchStatus: 'MISSING_IN_2B',
        source: 'PR',
      });
    }

    // Missing in PR
    for (const inv of result.missingInPR) {
      invoiceRecords.push({
        reconciliationId: reconciliation.id,
        organizationId: user.organizationId,
        supplierGstin: inv.supplierGstin,
        supplierName: inv.supplierName,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: new Date(inv.invoiceDate) || new Date(),
        invoiceType: inv.invoiceType,
        taxableAmount: inv.taxableAmount,
        igst: inv.igst,
        cgst: inv.cgst,
        sgst: inv.sgst,
        cess: inv.cess,
        totalAmount: inv.totalAmount,
        matchStatus: 'MISSING_IN_PR',
        source: '2B',
        itcEligible: inv.itcEligible,
      });
    }

    // Save all invoices and update reconciliation
    await prisma.$transaction([
      prisma.invoice.createMany({ data: invoiceRecords }),
      prisma.reconciliation.update({
        where: { id: reconciliation.id },
        data: {
          status: 'COMPLETED',
          totalPRInvoices: result.summary.totalPRInvoices,
          total2BInvoices: result.summary.total2BInvoices,
          matchedCount: result.summary.matchedCount,
          missingIn2BCount: result.summary.missingIn2BCount,
          missingInPRCount: result.summary.missingInPRCount,
          mismatchCount: result.summary.amountMismatchCount + result.summary.gstinMismatchCount,
          duplicateCount: result.summary.duplicateCount,
          totalITCClaimed: result.summary.totalITCInPR,
          totalITCAvailable: result.summary.totalITCIn2B,
          itcDifference: result.summary.itcDifference,
          processingTime,
        },
      }),
      prisma.reconciliationReport.create({
        data: {
          reconciliationId: reconciliation.id,
          summary: result.summary as object,
          mismatches: {
            gstinMismatches: result.gstinMismatches,
            amountMismatches: result.amountMismatches,
          },
          recommendations: generateRecommendations(result.summary),
          generatedAt: new Date(),
        },
      }),
    ]);

    return NextResponse.json<ApiResponse>({
      success: true,
      data: {
        reconciliationId: reconciliation.id,
        summary: result.summary,
        parseErrors: {
          purchaseRegister: prResult.errors.slice(0, 10),
          gstr2b: gstr2bParseResult.errors.slice(0, 10),
        },
        processingTimeMs: processingTime,
      },
      message: 'Reconciliation completed successfully',
    });
  } catch (error) {
    console.error('[Reconcile]', error);
    return NextResponse.json<ApiResponse>(
      { success: false, error: 'Reconciliation failed. Please check your files and try again.' },
      { status: 500 }
    );
  }
}

// GET /api/gst/reconcile — list reconciliations
export async function GET(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '20');
  const skip = (page - 1) * limit;

  const [total, reconciliations] = await Promise.all([
    prisma.reconciliation.count({ where: { organizationId: user.organizationId } }),
    prisma.reconciliation.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        name: true,
        taxPeriod: true,
        status: true,
        matchedCount: true,
        missingIn2BCount: true,
        missingInPRCount: true,
        mismatchCount: true,
        totalITCClaimed: true,
        totalITCAvailable: true,
        itcDifference: true,
        createdAt: true,
        processingTime: true,
        user: { select: { name: true } },
      },
    }),
  ]);

  return NextResponse.json<ApiResponse>({
    success: true,
    data: reconciliations,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

function generateRecommendations(summary: Record<string, number>): object {
  const recs: string[] = [];

  if (summary.missingIn2BCount > 0) {
    recs.push(`${summary.missingIn2BCount} invoices in your Purchase Register are not in GSTR-2B. Follow up with these suppliers to file their GSTR-1.`);
  }
  if (summary.missingInPRCount > 0) {
    recs.push(`${summary.missingInPRCount} invoices exist in GSTR-2B but not in your Purchase Register. Verify if these purchases were recorded.`);
  }
  if (summary.amountMismatchCount > 0) {
    recs.push(`${summary.amountMismatchCount} invoices have tax amount discrepancies. Raise credit/debit notes or correct entries.`);
  }
  if (summary.duplicateCount > 0) {
    recs.push(`${summary.duplicateCount} duplicate invoices detected. Review and remove duplicates before filing.`);
  }
  if (summary.itcDifference > 0) {
    recs.push(`You have claimed ₹${summary.itcDifference.toFixed(2)} more ITC than available in GSTR-2B. This may trigger scrutiny.`);
  }

  return { items: recs, generatedAt: new Date() };
}
