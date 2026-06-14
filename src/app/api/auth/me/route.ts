import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { prisma } from '@/lib/utils/prisma';

export async function GET(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  // Fetch fresh subscription info
  const subscription = await prisma.subscription.findFirst({
    where: {
      organizationId: user.organizationId,
      status: { in: ['ACTIVE', 'TRIAL'] },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({
    success: true,
    data: {
      ...user,
      subscription: subscription
        ? {
            plan: subscription.plan,
            status: subscription.status,
            trialEndsAt: subscription.trialEndsAt,
            currentPeriodEnd: subscription.currentPeriodEnd,
          }
        : null,
    },
  });
}
