// ProfitPulse GST Pro — Database Seed Script
// Run with: npm run db:seed

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding ProfitPulse GST Pro database...\n');

  // ── Demo Organization ────────────────────────────────────────────────────
  const orgEmail = 'demo@acmetraders.com';
  const existingOrg = await prisma.organization.findUnique({ where: { email: orgEmail } });

  let org = existingOrg;
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: 'Acme Traders Pvt Ltd',
        gstin: '27AAAAA0000A1Z5',
        pan: 'AAAAA0000A',
        email: orgEmail,
        phone: '+91 98765 43210',
        address: '42, MG Road, Andheri West',
        state: 'Maharashtra',
        stateCode: '27',
      },
    });
    console.log('✅ Created demo organization:', org.name);
  } else {
    console.log('ℹ️  Demo organization already exists');
  }

  // ── Demo Users ───────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('Demo@1234', 12);

  const demoUsers = [
    { email: 'admin@acmetraders.com', name: 'Rajesh Kumar', role: 'BUSINESS' as const },
    { email: 'ca@acmetraders.com', name: 'Priya Sharma CA', role: 'CA_FIRM' as const },
    { email: 'accountant@acmetraders.com', name: 'Amit Patel', role: 'ACCOUNTANT' as const },
  ];

  for (const u of demoUsers) {
    const exists = await prisma.user.findUnique({ where: { email: u.email } });
    if (!exists) {
      await prisma.user.create({
        data: {
          ...u,
          passwordHash,
          organizationId: org.id,
          isEmailVerified: true,
        },
      });
      console.log(`✅ Created user: ${u.email} (${u.role})`);
    }
  }

  // ── Subscription ─────────────────────────────────────────────────────────
  const existingSub = await prisma.subscription.findFirst({
    where: { organizationId: org.id },
  });

  if (!existingSub) {
    const now = new Date();
    const trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + 14);
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    await prisma.subscription.create({
      data: {
        organizationId: org.id,
        plan: 'PROFESSIONAL',
        status: 'TRIAL',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        trialEndsAt: trialEnd,
      },
    });
    console.log('✅ Created Professional trial subscription');
  }

  // ── Sample Reconciliation ─────────────────────────────────────────────────
  const adminUser = await prisma.user.findUnique({
    where: { email: 'admin@acmetraders.com' },
  });

  const existingRecon = await prisma.reconciliation.findFirst({
    where: { organizationId: org.id },
  });

  if (!existingRecon && adminUser) {
    const recon = await prisma.reconciliation.create({
      data: {
        organizationId: org.id,
        userId: adminUser.id,
        name: 'March 2024 – Q4 Reconciliation',
        taxPeriod: '2024-03',
        status: 'COMPLETED',
        totalPRInvoices: 142,
        total2BInvoices: 138,
        matchedCount: 125,
        missingIn2BCount: 10,
        missingInPRCount: 7,
        mismatchCount: 6,
        duplicateCount: 2,
        totalITCClaimed: 485230.50,
        totalITCAvailable: 471890.25,
        itcDifference: 13340.25,
        processingTime: 1840,
      },
    });

    // Sample invoices
    const sampleInvoices = [
      {
        supplierGstin: '27AABCU9603R1ZX',
        supplierName: 'Global Supplies Ltd',
        invoiceNumber: 'INV/2024/001',
        invoiceDate: new Date('2024-03-05'),
        invoiceType: 'B2B',
        taxableAmount: 50000,
        igst: 9000,
        cgst: 0,
        sgst: 0,
        cess: 0,
        totalAmount: 59000,
        matchStatus: 'MATCHED' as const,
        source: 'BOTH',
      },
      {
        supplierGstin: '29AAGCM9170N1ZX',
        supplierName: 'Tech Components Pvt Ltd',
        invoiceNumber: 'TC/24/0892',
        invoiceDate: new Date('2024-03-12'),
        invoiceType: 'B2B',
        taxableAmount: 125000,
        igst: 22500,
        cgst: 0,
        sgst: 0,
        cess: 0,
        totalAmount: 147500,
        matchStatus: 'MATCHED' as const,
        source: 'BOTH',
      },
      {
        supplierGstin: '07AAACR5055K1ZK',
        supplierName: 'Office Essentials Delhi',
        invoiceNumber: 'OE-2024-445',
        invoiceDate: new Date('2024-03-18'),
        invoiceType: 'B2B',
        taxableAmount: 18000,
        igst: 0,
        cgst: 1620,
        sgst: 1620,
        cess: 0,
        totalAmount: 21240,
        matchStatus: 'MISSING_IN_2B' as const,
        source: 'PR',
      },
      {
        supplierGstin: '33AAECS8722B1ZR',
        supplierName: 'Southern Traders',
        invoiceNumber: 'ST/MAR/2024/112',
        invoiceDate: new Date('2024-03-22'),
        invoiceType: 'B2B',
        taxableAmount: 75000,
        igst: 13500,
        cgst: 0,
        sgst: 0,
        cess: 0,
        totalAmount: 88500,
        matchStatus: 'AMOUNT_MISMATCH' as const,
        source: 'BOTH',
        taxableDiff: 2500,
        igstDiff: 450,
        mismatchReasons: ['taxableAmount', 'igst'],
      },
    ];

    await prisma.invoice.createMany({
      data: sampleInvoices.map((inv) => ({
        ...inv,
        reconciliationId: recon.id,
        organizationId: org.id,
      })),
    });

    await prisma.reconciliationReport.create({
      data: {
        reconciliationId: recon.id,
        summary: {
          totalPRInvoices: 142,
          total2BInvoices: 138,
          matchedCount: 125,
          missingIn2BCount: 10,
          missingInPRCount: 7,
          amountMismatchCount: 4,
          gstinMismatchCount: 2,
          duplicateCount: 2,
          matchRate: 88,
          totalITCInPR: 485230.50,
          totalITCIn2B: 471890.25,
          eligibleITC: 460000,
          itcDifference: 13340.25,
        },
        recommendations: {
          items: [
            '10 invoices in your Purchase Register are not in GSTR-2B. Follow up with these suppliers to file their GSTR-1.',
            '4 invoices have tax amount discrepancies totalling ₹13,340. Raise credit/debit notes.',
            '2 duplicate invoices detected. Review before filing GSTR-3B.',
          ],
          generatedAt: new Date(),
        },
        generatedAt: new Date(),
      },
    });

    console.log('✅ Created sample reconciliation with invoices');
  }

  console.log('\n🎉 Seed complete!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Demo Credentials:');
  console.log('  Email   : admin@acmetraders.com');
  console.log('  Password: Demo@1234');
  console.log('  URL     : http://localhost:3000');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
