# ProfitPulse GST Pro

Production-ready GST Reconciliation SaaS built with Next.js 15, TypeScript, PostgreSQL, Prisma, Tailwind CSS, and Razorpay.

## Quick Start (Vercel + Neon — Free)

### 1. Install dependencies
```bash
npm install
```

### 2. Setup environment
```bash
cp .env.example .env
# Fill in your values in .env
```

### 3. Setup database
```bash
npx prisma migrate deploy
npm run db:seed
```

### 4. Run locally
```bash
npm run dev
# Open http://localhost:3000
```

### Demo Login
- Email: `admin@acmetraders.com`
- Password: `Demo@1234`

## Tech Stack
- **Frontend**: Next.js 15, React 19, Tailwind CSS, Lucide Icons
- **Backend**: Next.js API Routes, Node.js
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: JWT (jose) + bcryptjs
- **Payments**: Razorpay
- **Excel**: SheetJS (parsing) + ExcelJS (export)

## Modules
- GST Reconciliation Engine (5-phase matching algorithm)
- Purchase Register vs GSTR-2B matching
- ITC Analysis & Recommendations
- Subscription Plans (Free/Starter/Professional/Enterprise)
- Razorpay Payment Integration
- Excel Export (multi-sheet, color-coded)

## Deploy to Vercel
1. Push to GitHub
2. Import on vercel.com
3. Add environment variables
4. Deploy

See `DEPLOYMENT.md` for full guide.

## Environment Variables
```
DATABASE_URL=postgresql://...
JWT_SECRET=your-secret
NEXT_PUBLIC_APP_URL=https://app.profitpulseglobal.com
RAZORPAY_KEY_ID=rzp_live_xxx
RAZORPAY_KEY_SECRET=xxx
RAZORPAY_WEBHOOK_SECRET=xxx
```
