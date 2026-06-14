import { NextResponse } from 'next/server';
import { prisma } from '@/lib/utils/prisma';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: { database: 'ok' },
    });
  } catch {
    return NextResponse.json(
      { status: 'error', services: { database: 'unreachable' } },
      { status: 503 }
    );
  }
}
