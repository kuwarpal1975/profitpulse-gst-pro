// ProfitPulse GST Pro — Razorpay Billing Service

import Razorpay from 'razorpay';
import crypto from 'crypto';
import { prisma } from '@/lib/utils/prisma';
import { PLAN_CONFIG, SubscriptionPlan } from '@/types';

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// ─── ORDER CREATION ───────────────────────────────────────────────────────────

export async function createSubscriptionOrder(
  organizationId: string,
  plan: SubscriptionPlan,
  isYearly = false
): Promise<{
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
}> {
  const planConfig = PLAN_CONFIG[plan];
  const amount = isYearly ? planConfig.yearlyPrice : planConfig.price;

  if (amount === 0) throw new Error('Cannot create order for free plan');

  const order = await razorpay.orders.create({
    amount: amount * 100, // paise
    currency: 'INR',
    receipt: `pp_${organizationId}_${Date.now()}`,
    notes: {
      organizationId,
      plan,
      billing: isYearly ? 'yearly' : 'monthly',
    },
  });

  // Store pending payment
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  if (!org || !org.subscriptions[0]) throw new Error('Subscription not found');

  const now = new Date();
  const periodEnd = new Date(now);
  isYearly ? periodEnd.setFullYear(periodEnd.getFullYear() + 1) : periodEnd.setMonth(periodEnd.getMonth() + 1);

  await prisma.payment.create({
    data: {
      subscriptionId: org.subscriptions[0].id,
      razorpayOrderId: order.id,
      amount,
      currency: 'INR',
      status: 'PENDING',
      plan,
      billingPeriodStart: now,
      billingPeriodEnd: periodEnd,
      metadata: { isYearly },
    },
  });

  return {
    orderId: order.id,
    amount,
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID!,
  };
}

// ─── PAYMENT VERIFICATION ─────────────────────────────────────────────────────

export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const body = orderId + '|' + paymentId;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest('hex');
  return expectedSignature === signature;
}

export async function activateSubscription(
  orderId: string,
  paymentId: string,
  signature: string
): Promise<void> {
  if (!verifyPaymentSignature(orderId, paymentId, signature)) {
    throw new Error('Invalid payment signature');
  }

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: orderId },
    include: { subscription: true },
  });

  if (!payment) throw new Error('Payment record not found');

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'CAPTURED', razorpayPaymentId: paymentId },
    }),
    prisma.subscription.update({
      where: { id: payment.subscriptionId },
      data: {
        plan: payment.plan,
        status: 'ACTIVE',
        currentPeriodStart: payment.billingPeriodStart,
        currentPeriodEnd: payment.billingPeriodEnd,
      },
    }),
  ]);
}

// ─── WEBHOOK HANDLER ─────────────────────────────────────────────────────────

export function verifyWebhookSignature(body: string, signature: string): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(body)
    .digest('hex');
  return expectedSignature === signature;
}

export async function handleWebhookEvent(event: {
  event: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  switch (event.event) {
    case 'payment.captured': {
      const payment = event.payload.payment as { entity: { order_id: string; id: string } };
      await prisma.payment.updateMany({
        where: { razorpayOrderId: payment.entity.order_id },
        data: { status: 'CAPTURED', razorpayPaymentId: payment.entity.id },
      });
      break;
    }
    case 'payment.failed': {
      const payment = event.payload.payment as { entity: { order_id: string } };
      await prisma.payment.updateMany({
        where: { razorpayOrderId: payment.entity.order_id },
        data: { status: 'FAILED' },
      });
      break;
    }
    case 'subscription.cancelled': {
      const sub = event.payload.subscription as { entity: { id: string } };
      await prisma.subscription.updateMany({
        where: { razorpaySubId: sub.entity.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      break;
    }
  }
}
