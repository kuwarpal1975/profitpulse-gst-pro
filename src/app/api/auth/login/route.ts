// POST /api/auth/login

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/utils/prisma';
import { verifyPassword, signToken, setAuthCookie, getUserFromToken } from '@/lib/auth/auth-service';
import { ApiResponse } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Email and password required' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        organization: {
          include: {
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'TRIAL'] } },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signToken({
      userId: user.id,
      organizationId: user.organizationId,
      email: user.email,
      role: user.role as 'BUSINESS',
    });

    const activeSub = user.organization.subscriptions[0];

    const response = NextResponse.json<ApiResponse>({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        organization: {
          id: user.organization.id,
          name: user.organization.name,
          gstin: user.organization.gstin,
          plan: activeSub?.plan || 'FREE',
        },
        token,
      },
    });

    setAuthCookie(response, token);
    return response;
  } catch (error) {
    console.error('[Login]', error);
    return NextResponse.json<ApiResponse>(
      { success: false, error: 'Login failed' },
      { status: 500 }
    );
  }
}
