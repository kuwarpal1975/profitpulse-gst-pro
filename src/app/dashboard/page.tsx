'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Upload,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  XCircle,
  FileText,
  ChevronRight,
  RefreshCw,
  IndianRupee,
  BarChart3,
  ShieldCheck,
  Clock,
} from 'lucide-react';

// ─── TYPES ───────────────────────────────────────────────────────────────────

interface ReconciliationRecord {
  id: string;
  name: string;
  taxPeriod: string;
  status: string;
  matchedCount: number;
  missingIn2BCount: number;
  missingInPRCount: number;
  mismatchCount: number;
  totalITCClaimed: number;
  totalITCAvailable: number;
  itcDifference: number;
  createdAt: string;
  user: { name: string };
}

interface DashboardStats {
  totalReconciliations: number;
  totalInvoicesProcessed: number;
  avgMatchRate: number;
  totalITCRecovered: number;
}

// ─── STAT CARD ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  trend,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  accent: string;
  trend?: { value: number; label: string };
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</span>
        <span className={`p-2 rounded-lg ${accent}`}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      </div>
      {trend && (
        <div className={`flex items-center gap-1 text-xs font-medium ${trend.value >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
          <TrendingUp className="w-3 h-3" />
          {trend.value >= 0 ? '+' : ''}{trend.value}% {trend.label}
        </div>
      )}
    </div>
  );
}

// ─── STATUS BADGE ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    COMPLETED: { label: 'Completed', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    PROCESSING: { label: 'Processing', className: 'bg-blue-50 text-blue-700 border-blue-200' },
    PENDING: { label: 'Pending', className: 'bg-amber-50 text-amber-700 border-amber-200' },
    FAILED: { label: 'Failed', className: 'bg-red-50 text-red-700 border-red-200' },
  };
  const cfg = config[status] || config.PENDING;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

// ─── MATCH RATE BAR ───────────────────────────────────────────────────────────

function MatchRateBar({ matched, total }: { matched: number; total: number }) {
  const pct = total > 0 ? Math.round((matched / total) * 100) : 0;
  const color = pct >= 90 ? 'bg-emerald-500' : pct >= 70 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-slate-100 rounded-full h-1.5">
        <div className={`${color} h-1.5 rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold text-slate-600 tabular-nums w-8">{pct}%</span>
    </div>
  );
}

// ─── MAIN DASHBOARD ───────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [reconciliations, setReconciliations] = useState<ReconciliationRecord[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const res = await fetch('/api/gst/reconcile?limit=10');
      const json = await res.json();
      if (json.success) {
        const recons: ReconciliationRecord[] = json.data;
        setReconciliations(recons);

        // Compute dashboard stats from list
        const completed = recons.filter((r) => r.status === 'COMPLETED');
        const totalInvoices = completed.reduce((s, r) => s + r.matchedCount + r.missingIn2BCount + r.missingInPRCount, 0);
        const avgMatch = completed.length > 0
          ? completed.reduce((s, r) => {
              const total = r.matchedCount + r.missingIn2BCount;
              return s + (total > 0 ? (r.matchedCount / total) * 100 : 0);
            }, 0) / completed.length
          : 0;

        setStats({
          totalReconciliations: json.pagination?.total || recons.length,
          totalInvoicesProcessed: totalInvoices,
          avgMatchRate: Math.round(avgMatch),
          totalITCRecovered: completed.reduce((s, r) => s + Number(r.totalITCAvailable), 0),
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

  const formatPeriod = (p: string) => {
    if (!p) return p;
    const [y, m] = p.split('-');
    return new Date(parseInt(y), parseInt(m) - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ── Header ── */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-lg leading-none">ProfitPulse</span>
              <span className="block text-xs text-slate-500 leading-none mt-0.5">GST Pro</span>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-1">
            {['Dashboard', 'Reconciliations', 'Reports', 'Settings'].map((item) => (
              <Link
                key={item}
                href={`/${item.toLowerCase()}`}
                className="px-3 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                {item}
              </Link>
            ))}
          </nav>
          <Link
            href="/reconciliation/new"
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4" />
            New Reconciliation
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* ── Welcome ── */}
        <div>
          <h1 className="text-2xl font-bold text-slate-900">GST Reconciliation Dashboard</h1>
          <p className="text-slate-500 mt-1 text-sm">Match your Purchase Register against GSTR-2B and optimise ITC claims.</p>
        </div>

        {/* ── Stats Grid ── */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse">
                <div className="h-3 bg-slate-100 rounded w-24 mb-3" />
                <div className="h-7 bg-slate-100 rounded w-16" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Reconciliations"
              value={String(stats?.totalReconciliations || 0)}
              sub="All time"
              icon={BarChart3}
              accent="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              label="Invoices Processed"
              value={new Intl.NumberFormat('en-IN').format(stats?.totalInvoicesProcessed || 0)}
              sub="Across all runs"
              icon={FileText}
              accent="bg-violet-50 text-violet-600"
            />
            <StatCard
              label="Avg. Match Rate"
              value={`${stats?.avgMatchRate || 0}%`}
              sub="Higher is better"
              icon={CheckCircle2}
              accent="bg-emerald-50 text-emerald-600"
            />
            <StatCard
              label="ITC Available"
              value={formatCurrency(stats?.totalITCRecovered || 0)}
              sub="From GSTR-2B"
              icon={IndianRupee}
              accent="bg-amber-50 text-amber-600"
            />
          </div>
        )}

        {/* ── Quick Action Banner ── */}
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="text-white">
            <p className="font-semibold text-lg">Ready for March 2024 filing?</p>
            <p className="text-indigo-200 text-sm mt-0.5">Upload your Purchase Register and GSTR-2B to identify ITC gaps before the deadline.</p>
          </div>
          <Link
            href="/reconciliation/new"
            className="flex items-center gap-2 bg-white text-indigo-600 font-semibold text-sm px-5 py-2.5 rounded-lg hover:bg-indigo-50 transition-colors whitespace-nowrap"
          >
            Start Now
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {/* ── Reconciliation List ── */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Reconciliations</h2>
            <button
              onClick={fetchData}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="p-4 animate-pulse flex gap-4">
                  <div className="h-4 bg-slate-100 rounded flex-1" />
                  <div className="h-4 bg-slate-100 rounded w-24" />
                </div>
              ))}
            </div>
          ) : reconciliations.length === 0 ? (
            <div className="bg-white border border-slate-200 border-dashed rounded-xl p-12 text-center">
              <Upload className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="font-medium text-slate-600">No reconciliations yet</p>
              <p className="text-sm text-slate-400 mt-1">Upload your first Purchase Register to get started.</p>
              <Link
                href="/reconciliation/new"
                className="inline-flex items-center gap-2 mt-4 bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
              >
                <Upload className="w-4 h-4" />
                Upload Files
              </Link>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Period</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden md:table-cell">Name</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Match Rate</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden lg:table-cell">Issues</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden lg:table-cell">ITC Diff</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reconciliations.map((r) => {
                    const total = r.matchedCount + r.missingIn2BCount;
                    const issues = r.missingIn2BCount + r.missingInPRCount + r.mismatchCount;
                    const itcDiff = Number(r.itcDifference);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3.5 font-medium text-slate-900">{formatPeriod(r.taxPeriod)}</td>
                        <td className="px-4 py-3.5 text-slate-600 hidden md:table-cell max-w-xs truncate">{r.name}</td>
                        <td className="px-4 py-3.5 w-40">
                          <MatchRateBar matched={r.matchedCount} total={total} />
                        </td>
                        <td className="px-4 py-3.5 hidden lg:table-cell">
                          {issues > 0 ? (
                            <span className="flex items-center gap-1 text-amber-600 font-medium">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {issues}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-emerald-600">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 hidden lg:table-cell">
                          <span className={`font-semibold tabular-nums ${itcDiff > 0 ? 'text-red-600' : itcDiff < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                            {itcDiff !== 0 ? formatCurrency(Math.abs(itcDiff)) : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5"><StatusBadge status={r.status} /></td>
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/reconciliation/${r.id}`}
                            className="flex items-center gap-0.5 text-indigo-600 hover:text-indigo-800 font-medium text-xs"
                          >
                            View <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
