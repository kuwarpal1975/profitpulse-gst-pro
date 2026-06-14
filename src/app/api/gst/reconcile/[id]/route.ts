// GET /api/gst/reconcile/[id] — detailed results

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { prisma } from '@/lib/utils/prisma';
import { ApiResponse } from '@/types';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const skip = (page - 1) * limit;

  const reconciliation = await prisma.reconciliation.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
    include: { report: true },
  });

  if (!reconciliation) {
    return NextResponse.json<ApiResponse>(
      { success: false, error: 'Reconciliation not found' },
      { status: 404 }
    );
  }

  const whereClause = {
    reconciliationId: params.id,
    ...(status ? { matchStatus: status as string } : {}),
  };

  const [total, invoices] = await Promise.all([
    prisma.invoice.count({ where: whereClause }),
    prisma.invoice.findMany({
      where: whereClause,
      orderBy: [{ matchStatus: 'asc' }, { supplierName: 'asc' }],
      skip,
      take: limit,
    }),
  ]);

  return NextResponse.json<ApiResponse>({
    success: true,
    data: {
      reconciliation,
      invoices,
      report: reconciliation.report,
    },
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
