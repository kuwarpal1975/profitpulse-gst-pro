// ProfitPulse GST Pro - Central Type Definitions

export type UserRole = 'ACCOUNTANT' | 'CA_FIRM' | 'BUSINESS' | 'ADMIN';
export type SubscriptionPlan = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
export type SubscriptionStatus = 'ACTIVE' | 'INACTIVE' | 'TRIAL' | 'EXPIRED' | 'CANCELLED';
export type ReconciliationStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type InvoiceMatchStatus =
  | 'MATCHED'
  | 'MISSING_IN_2B'
  | 'MISSING_IN_PR'
  | 'GSTIN_MISMATCH'
  | 'AMOUNT_MISMATCH'
  | 'DUPLICATE'
  | 'PARTIAL_MATCH';

// ─── AUTH ────────────────────────────────────────────────────────────────────

export interface JWTPayload {
  userId: string;
  organizationId: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    gstin?: string;
    plan: SubscriptionPlan;
  };
}

// ─── GST / RECONCILIATION ────────────────────────────────────────────────────

export interface PurchaseRegisterRow {
  supplierGstin: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceType: string;
  taxableAmount: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalAmount: number;
}

export interface GSTR2BRow {
  supplierGstin: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceType: string;
  taxableAmount: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalAmount: number;
  itcEligible: boolean;
  amendmentDate?: string;
}

export interface ReconciliationResult {
  matched: MatchedInvoice[];
  missingIn2B: PurchaseRegisterRow[];
  missingInPR: GSTR2BRow[];
  gstinMismatches: GSTINMismatch[];
  amountMismatches: AmountMismatch[];
  duplicates: DuplicateInvoice[];
  summary: ReconciliationSummary;
}

export interface MatchedInvoice {
  prInvoice: PurchaseRegisterRow;
  gstr2bInvoice: GSTR2BRow;
  differences: InvoiceDifferences | null;
  matchScore: number;
}

export interface InvoiceDifferences {
  taxableAmount?: number;
  igst?: number;
  cgst?: number;
  sgst?: number;
  cess?: number;
  invoiceDate?: boolean;
  invoiceNumber?: boolean;
}

export interface GSTINMismatch {
  prGstin: string;
  gstr2bGstin: string;
  invoiceNumber: string;
  supplierName?: string;
  taxableAmount: number;
  totalTax: number;
}

export interface AmountMismatch {
  supplierGstin: string;
  supplierName?: string;
  invoiceNumber: string;
  invoiceDate: string;
  prTaxable: number;
  gstr2bTaxable: number;
  prTax: number;
  gstr2bTax: number;
  difference: number;
}

export interface DuplicateInvoice {
  invoiceNumber: string;
  supplierGstin: string;
  occurrences: (PurchaseRegisterRow | GSTR2BRow)[];
  source: 'PR' | '2B' | 'BOTH';
}

export interface ReconciliationSummary {
  totalPRInvoices: number;
  total2BInvoices: number;
  matchedCount: number;
  missingIn2BCount: number;
  missingInPRCount: number;
  gstinMismatchCount: number;
  amountMismatchCount: number;
  duplicateCount: number;
  totalITCInPR: number;
  totalITCIn2B: number;
  eligibleITC: number;
  itcDifference: number;
  matchRate: number;
}

// ─── SUBSCRIPTION PLANS ──────────────────────────────────────────────────────

export interface PlanFeatures {
  maxReconciliations: number;
  maxInvoicesPerRecon: number;
  excelExport: boolean;
  pdfExport: boolean;
  apiAccess: boolean;
  multiUser: boolean;
  maxUsers: number;
  prioritySupport: boolean;
  whiteLabel: boolean;
  bulkProcessing: boolean;
}

export const PLAN_CONFIG: Record<SubscriptionPlan, {
  name: string;
  price: number;
  yearlyPrice: number;
  features: PlanFeatures;
  razorpayPlanId?: string;
}> = {
  FREE: {
    name: 'Free',
    price: 0,
    yearlyPrice: 0,
    features: {
      maxReconciliations: 3,
      maxInvoicesPerRecon: 100,
      excelExport: false,
      pdfExport: false,
      apiAccess: false,
      multiUser: false,
      maxUsers: 1,
      prioritySupport: false,
      whiteLabel: false,
      bulkProcessing: false,
    },
  },
  STARTER: {
    name: 'Starter',
    price: 999,
    yearlyPrice: 9990,
    features: {
      maxReconciliations: 25,
      maxInvoicesPerRecon: 5000,
      excelExport: true,
      pdfExport: true,
      apiAccess: false,
      multiUser: false,
      maxUsers: 2,
      prioritySupport: false,
      whiteLabel: false,
      bulkProcessing: false,
    },
  },
  PROFESSIONAL: {
    name: 'Professional',
    price: 2999,
    yearlyPrice: 29990,
    features: {
      maxReconciliations: -1, // unlimited
      maxInvoicesPerRecon: 50000,
      excelExport: true,
      pdfExport: true,
      apiAccess: true,
      multiUser: true,
      maxUsers: 10,
      prioritySupport: true,
      whiteLabel: false,
      bulkProcessing: true,
    },
  },
  ENTERPRISE: {
    name: 'Enterprise',
    price: 9999,
    yearlyPrice: 99990,
    features: {
      maxReconciliations: -1,
      maxInvoicesPerRecon: -1,
      excelExport: true,
      pdfExport: true,
      apiAccess: true,
      multiUser: true,
      maxUsers: -1,
      prioritySupport: true,
      whiteLabel: true,
      bulkProcessing: true,
    },
  },
};

// ─── API RESPONSE ────────────────────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
