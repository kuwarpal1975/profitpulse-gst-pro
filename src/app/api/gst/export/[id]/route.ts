// GET /api/gst/export/[id] — Download reconciliation as Excel

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { generateReconciliationExcel } from '@/lib/gst/excel-export';
import { PLAN_CONFIG } from '@/types';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  // Check plan allows export
  const planConfig = PLAN_CONFIG[user.organization.plan];
  if (!planConfig.features.excelExport) {
    return NextResponse.json(
      { success: false, error: 'Excel export requires Starter plan or above. Please upgrade.' },
      { status: 403 }
    );
  }

  try {
    const buffer = await generateReconciliationExcel(params.id, user.organizationId);

    const filename = `profitpulse-recon-${params.id}-${new Date().toISOString().split('T')[0]}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[Export]', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate export' },
      { status: 500 }
    );
  }
}
