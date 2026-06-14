'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileText,
  Download,
  ArrowLeft,
  Copy,
  ChevronDown,
  Loader2,
  IndianRupee,
  RefreshCw,
} from 'lucide-react';

type TabKey = 'ALL' | 'MATCHED' | 'MISSING_IN_2B' | 'MISSING_IN_PR' | 'AMOUNT_MISMATCH' | 'GSTIN_MISMATCH' | 'DUPLICATE';

const TAB_CONFIG: { key: TabKey; label: string; color: string; icon: React.ElementType }[] = [
  { key: 'ALL', label: 'All', color: 'text-slate-600', icon: FileText },
  { key: 'MATCHED', label: 'Matched', color: 'text-emerald-600', icon: CheckCircle2 },
  { key: 'MISSING_IN_2B', label: 'Missing in 2B', color: 'text-amber-600', icon: AlertTriangle },
  { key: 'MISSING_IN_PR', label: 'Missing in PR', color: 'text-blue-600', icon: AlertTriangle },
  { key: 'AMOUNT_MISMATCH', label: 'Amount Mismatch', color: 'text-orange-600', icon: XCircle },
  { key: 'GSTIN_MISMATCH', label: 'GSTIN Mismatch', color: 'text-red-600', icon: XCircle },
];

interface Invoice {
  id: string;
  supplierGstin: string;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxableAmount: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalAmount: number;
  matchStatus: TabKey;
  mismatchReasons: string[] | null;
  taxableDiff: number | null;
  igstDiff: number | null;
  cgstDiff: number | null;
  sgstDiff: number | null;
}

interface ReconDetail {
  id: string;
  name: string;
  taxPeriod: string;
  status: string;
  matchedCount: number;
  missingIn2BCount: number;
  missingInPRCount: number;
  mismatchCount: number;
  duplicateCount: number;
  totalITCClaimed: number;
  totalITCAvailable: number;
  itcDifference: number;
  processingTime: number;
  report: { summary: Record<string, number>; recommendations: { items: string[] } } | null;
}

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
}

function MatchChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    MATCHED: 'bg-emerald-50 text-emerald-700',
    MISSING_IN_2B: 'bg-amber-50 text-amber-700',
    MISSING_IN_PR: 'bg-blue-50 text-blue-700',
    AMOUNT_MISMATCH: 'bg-orange-50 text-orange-700',
    GSTIN_MISMATCH: 'bg-red-50 text-red-700',
    DUPLICATE: 'bg-purple-50 text-purple-700',
    PARTIAL_MATCH: 'bg-yellow-50 text-yellow-700',
  };
  const label = status.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${map[status] || 'bg-slate-100 text-slate-600'}`}>
      {label}
    </span>
  );
}

export default function ReconciliationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [detail, setDetail] = useState<ReconDetail | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('ALL');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    fetchDetail();
  }, [id, activeTab, page]);

  async function fetchDetail() {
    setLoading(true);
    try {
      const statusParam = activeTab !== 'ALL' ? `&status=${activeTab}` : '';
      const res = await fetch(`/api/gst/reconcile/${id}?page=${page}&limit=50${statusParam}`);
      const json = await res.json();
      if (json.success) {
        setDetail(json.data.reconciliation);
        setInvoices(json.data.invoices);
        setTotalPages(json.pagination?.totalPages || 1);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  if (!detail && !loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-600 font-medium">Reconciliation not found</p>
          <button onClick={() => router.push('/dashboard')} className="mt-3 text-indigo-600 text-sm hover:underline">
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  const summary = detail?.report?.summary;
  const recs = detail?.report?.recommendations?.items || [];

  const tabCounts: Partial<Record<TabKey, number>> = {
    MATCHED: detail?.matchedCount || 0,
    MISSING_IN_2B: detail?.missingIn2BCount || 0,
    MISSING_IN_PR: detail?.missingInPRCount || 0,
    AMOUNT_MISMATCH: detail?.mismatchCount || 0,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={() => router.push('/dashboard')} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="font-bold text-slate-900 text-base leading-none">
                  {detail?.name || 'Loading…'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">{detail?.taxPeriod}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50 transition-colors">
                <Download className="w-4 h-4" />
                Export Excel
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Summary Cards */}
        {detail && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Matched', value: detail.matchedCount, color: 'text-emerald-600 bg-emerald-50' },
              { label: 'Missing in 2B', value: detail.missingIn2BCount, color: 'text-amber-600 bg-amber-50' },
              { label: 'Missing in PR', value: detail.missingInPRCount, color: 'text-blue-600 bg-blue-50' },
              { label: 'Mismatches', value: detail.mismatchCount, color: 'text-orange-600 bg-orange-50' },
              { label: 'Duplicates', value: detail.duplicateCount, color: 'text-purple-600 bg-purple-50' },
              { label: 'ITC Diff', value: formatINR(Number(detail.itcDifference)), color: Number(detail.itcDifference) !== 0 ? 'text-red-600 bg-red-50' : 'text-emerald-600 bg-emerald-50', isStr: true },
            ].map((s) => (
              <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-3.5 text-center">
                <p className={`text-xl font-bold ${s.color.split(' ')[0]} tabular-nums`}>
                  {s.value}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* ITC Summary */}
        {detail && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-indigo-600" />
              ITC Analysis
            </h3>
            <div className="grid grid-cols-3 gap-6">
              <div>
                <p className="text-xs text-slate-500 mb-1">ITC Claimed (PR)</p>
                <p className="text-lg font-bold text-slate-900 tabular-nums">{formatINR(Number(detail.totalITCClaimed))}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">ITC Available (2B)</p>
                <p className="text-lg font-bold text-slate-900 tabular-nums">{formatINR(Number(detail.totalITCAvailable))}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Difference</p>
                <p className={`text-lg font-bold tabular-nums ${Number(detail.itcDifference) > 0 ? 'text-red-600' : Number(detail.itcDifference) < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {Number(detail.itcDifference) !== 0 ? formatINR(Number(detail.itcDifference)) : '₹ 0 — Balanced'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Recommendations */}
        {recs.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
            <p className="text-sm font-semibold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Action Items
            </p>
            {recs.map((rec, i) => (
              <p key={i} className="text-xs text-amber-800 pl-6">{i + 1}. {rec}</p>
            ))}
          </div>
        )}

        {/* Invoice Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Tabs */}
          <div className="border-b border-slate-200 flex overflow-x-auto">
            {TAB_CONFIG.map((tab) => {
              const count = tabCounts[tab.key];
              return (
                <button
                  key={tab.key}
                  onClick={() => { setActiveTab(tab.key); setPage(1); }}
                  className={`flex items-center gap-1.5 px-4 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors
                    ${activeTab === tab.key
                      ? `border-indigo-600 ${tab.color} bg-slate-50`
                      : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                  {count !== undefined && count > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                      activeTab === tab.key ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No invoices in this category</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left px-4 py-2.5 font-semibold text-slate-500">Supplier GSTIN</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-slate-500">Name</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-slate-500">Invoice No</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-slate-500">Date</th>
                    <th className="text-right px-4 py-2.5 font-semibold text-slate-500">Taxable</th>
                    <th className="text-right px-4 py-2.5 font-semibold text-slate-500">IGST</th>
                    <th className="text-right px-4 py-2.5 font-semibold text-slate-500">CGST</th>
                    <th className="text-right px-4 py-2.5 font-semibold text-slate-500">SGST</th>
                    <th className="text-left px-4 py-2.5 font-semibold text-slate-500">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-slate-700">{inv.supplierGstin}</td>
                      <td className="px-4 py-2.5 text-slate-700 max-w-xs truncate">{inv.supplierName || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{inv.invoiceNumber}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-800 font-medium">
                        {formatINR(Number(inv.taxableAmount))}
                        {inv.taxableDiff && Math.abs(Number(inv.taxableDiff)) > 0 && (
                          <span className="block text-red-500 text-xs">Δ {formatINR(Number(inv.taxableDiff))}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{formatINR(Number(inv.igst))}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{formatINR(Number(inv.cgst))}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{formatINR(Number(inv.sgst))}</td>
                      <td className="px-4 py-2.5"><MatchChip status={inv.matchStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="border-t border-slate-200 px-4 py-3 flex items-center justify-between">
              <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
                >
                  Prev
                </button>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
