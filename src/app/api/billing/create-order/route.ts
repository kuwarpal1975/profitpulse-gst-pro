// POST /api/billing/create-order

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { createSubscriptionOrder } from '@/lib/billing/razorpay';
import { ApiResponse, SubscriptionPlan } from '@/types';

const PAID_PLANS: SubscriptionPlan[] = ['STARTER', 'PROFESSIONAL', 'ENTERPRISE'];

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await req.json();
    const { plan, isYearly = false } = body as { plan: SubscriptionPlan; isYearly?: boolean };

    if (!plan || !PAID_PLANS.includes(plan)) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Invalid plan. Must be STARTER, PROFESSIONAL, or ENTERPRISE.' },
        { status: 400 }
      );
    }

    const order = await createSubscriptionOrder(user.organizationId, plan, isYearly);

    return NextResponse.json<ApiResponse>({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error('[CreateOrder]', error);
    return NextResponse.json<ApiResponse>(
      { success: false, error: 'Failed to create payment order. Please try again.' },
      { status: 500 }
    );
  }
}
