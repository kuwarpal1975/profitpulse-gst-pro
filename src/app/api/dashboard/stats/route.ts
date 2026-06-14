import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { prisma } from '@/lib/utils/prisma';

export async function GET(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  const orgId = user.organizationId;

  const [
    totalReconciliations,
    completedReconciliations,
    recentReconciliations,
    invoiceStats,
  ] = await Promise.all([
    prisma.reconciliation.count({ where: { organizationId: orgId } }),

    prisma.reconciliation.findMany({
      where: { organizationId: orgId, status: 'COMPLETED' },
      select: {
        matchedCount: true,
        missingIn2BCount: true,
        missingInPRCount: true,
        mismatchCount: true,
        totalITCClaimed: true,
        totalITCAvailable: true,
        itcDifference: true,
        taxPeriod: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 12, // last 12 months
    }),

    prisma.reconciliation.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        name: true,
        taxPeriod: true,
        status: true,
        matchedCount: true,
        missingIn2BCount: true,
        createdAt: true,
      },
    }),

    prisma.invoice.groupBy({
      by: ['matchStatus'],
      where: {
        organizationId: orgId,
        reconciliation: { status: 'COMPLETED' },
      },
      _count: { id: true },
    }),
  ]);

  const avgMatchRate =
    completedReconciliations.length > 0
      ? completedReconciliations.reduce((sum, r) => {
          const total = r.matchedCount + r.missingIn2BCount;
          return sum + (total > 0 ? (r.matchedCount / total) * 100 : 0);
        }, 0) / completedReconciliations.length
      : 0;

  const totalITCAvailable = completedReconciliations.reduce(
    (sum, r) => sum + Number(r.totalITCAvailable),
    0
  );
  const totalITCClaimed = completedReconciliations.reduce(
    (sum, r) => sum + Number(r.totalITCClaimed),
    0
  );

  // Build monthly trend chart data
  const monthlyTrend = completedReconciliations
    .slice()
    .reverse()
    .map((r) => ({
      period: r.taxPeriod,
      matchRate:
        r.matchedCount + r.missingIn2BCount > 0
          ? Math.round((r.matchedCount / (r.matchedCount + r.missingIn2BCount)) * 100)
          : 0,
      itcDiff: Number(r.itcDifference),
    }));

  const invoiceBreakdown = Object.fromEntries(
    invoiceStats.map((s) => [s.matchStatus, s._count.id])
  );

  return NextResponse.json({
    success: true,
    data: {
      summary: {
        totalReconciliations,
        avgMatchRate: Math.round(avgMatchRate),
        totalITCAvailable,
        totalITCClaimed,
        itcAtRisk: Math.max(0, totalITCClaimed - totalITCAvailable),
      },
      monthlyTrend,
      invoiceBreakdown,
      recentReconciliations,
    },
  });
}
