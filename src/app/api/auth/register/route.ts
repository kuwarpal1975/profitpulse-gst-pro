// POST /api/auth/register

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/utils/prisma';
import { hashPassword, signToken, setAuthCookie } from '@/lib/auth/auth-service';
import { ApiResponse } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password, name, organizationName, gstin, role } = body;

    // Validate required fields
    if (!email || !password || !name || !organizationName) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Password must be at least 8 characters' },
        { status: 400 }
      );
    }

    // Check existing user
    const existingUser = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existingUser) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Email already registered' },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const trialEnd = new Date();
    trialEnd.setDate(trialEnd.getDate() + 14); // 14-day trial

    // Create org + user + subscription in transaction
    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: organizationName,
          email: email.toLowerCase(),
          gstin: gstin?.toUpperCase() || null,
        },
      });

      const user = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          name,
          role: role || 'BUSINESS',
          organizationId: org.id,
        },
      });

      const now = new Date();
      const periodEnd = new Date(now);
      periodEnd.setMonth(periodEnd.getMonth() + 1);

      await tx.subscription.create({
        data: {
          organizationId: org.id,
          plan: 'FREE',
          status: 'TRIAL',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          trialEndsAt: trialEnd,
        },
      });

      return { org, user };
    });

    const token = await signToken({
      userId: result.user.id,
      organizationId: result.org.id,
      email: result.user.email,
      role: result.user.role as 'BUSINESS',
    });

    const response = NextResponse.json<ApiResponse>({
      success: true,
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          role: result.user.role,
        },
        organization: {
          id: result.org.id,
          name: result.org.name,
        },
        token,
      },
      message: 'Account created. 14-day trial activated.',
    });

    setAuthCookie(response, token);
    return response;
  } catch (error) {
    console.error('[Register]', error);
    return NextResponse.json<ApiResponse>(
      { success: false, error: 'Registration failed' },
      { status: 500 }
    );
  }
}
