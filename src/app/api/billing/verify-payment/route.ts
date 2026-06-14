// POST /api/billing/verify-payment

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/auth-service';
import { activateSubscription } from '@/lib/billing/razorpay';
import { ApiResponse } from '@/types';

export async function POST(req: NextRequest) {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;

  try {
    const body = await req.json();
    const { orderId, paymentId, signature } = body as {
      orderId: string;
      paymentId: string;
      signature: string;
    };

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Missing orderId, paymentId, or signature.' },
        { status: 400 }
      );
    }

    await activateSubscription(orderId, paymentId, signature);

    return NextResponse.json<ApiResponse>({
      success: true,
      message: 'Subscription activated successfully.',
    });
  } catch (error) {
    console.error('[VerifyPayment]', error);
    const message = error instanceof Error ? error.message : 'Payment verification failed.';
    return NextResponse.json<ApiResponse>(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
