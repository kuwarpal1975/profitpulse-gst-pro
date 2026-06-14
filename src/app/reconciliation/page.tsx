'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Filter,
  ChevronRight,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';

interface Reconciliation {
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

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  COMPLETED: { label: 'Completed', icon: CheckCircle2, className: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  PROCESSING: { label: 'Processing', icon: RefreshCw, className: 'text-blue-600 bg-blue-50 border-blue-200' },
  PENDING: { label: 'Pending', icon: Clock, className: 'text-amber-600 bg-amber-50 border-amber-200' },
  FAILED: { label: 'Failed', icon: XCircle, className: 'text-red-600 bg-red-50 border-red-200' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.PENDING;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${cfg.className}`}>
      <Icon className="w-3.5 h-3.5" />
      {cfg.label}
    </span>
  );
}

function MatchBar({ matched, total }: { matched: number; total: number }) {
  const pct = total > 0 ? Math.round((matched / total) * 100) : 0;
  const color = pct >= 90 ? 'bg-emerald-500' : pct >= 70 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 bg-slate-100 rounded-full h-1.5">
        <div className={`${color} h-1.5 rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold tabular-nums text-slate-600 w-9 text-right">{pct}%</span>
    </div>
  );
}

const formatINR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

const formatPeriod = (p: string) => {
  if (!p) return p;
  const [y, m] = p.split('-');
  return new Date(parseInt(y), parseInt(m) - 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

export default function ReconciliationsPage() {
  const [items, setItems] = useState<Reconciliation[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchReconciliations();
  }, [page, statusFilter]);

  async function fetchReconciliations() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      const res = await fetch(`/api/gst/reconcile?${params}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data);
        setPagination(json.pagination);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const filtered = search.trim()
    ? items.filter(
        (r) =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          r.taxPeriod.includes(search)
      )
    : items;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Reconciliations</h1>
            <p className="text-sm text-slate-500">
              {pagination ? `${pagination.total} total` : '—'}
            </p>
          </div>
          <Link
            href="/reconciliation/new"
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Reconciliation
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-4">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name or period…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="border border-slate-300 rounded-xl text-sm px-3 py-2.5 text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
            >
              <option value="">All statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="PROCESSING">Processing</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {loading ? (
            <div className="divide-y divide-slate-100">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="px-6 py-4 flex gap-4 animate-pulse">
                  <div className="h-4 bg-slate-100 rounded w-32" />
                  <div className="h-4 bg-slate-100 rounded flex-1" />
                  <div className="h-4 bg-slate-100 rounded w-24" />
                  <div className="h-4 bg-slate-100 rounded w-20" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 font-medium">No reconciliations found</p>
              <p className="text-slate-400 text-sm mt-1">
                {search ? 'Try a different search term.' : 'Create your first reconciliation to get started.'}
              </p>
              {!search && (
                <Link
                  href="/reconciliation/new"
                  className="inline-flex items-center gap-2 mt-4 bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  New Reconciliation
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {['Period', 'Name', 'Match Rate', 'Issues', 'ITC Difference', 'Created By', 'Status', ''].map((h) => (
                        <th
                          key={h}
                          className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((r) => {
                      const totalPR = r.matchedCount + r.missingIn2BCount;
                      const issues = r.missingIn2BCount + r.missingInPRCount + r.mismatchCount;
                      const itcDiff = Number(r.itcDifference);
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70 transition-colors group">
                          <td className="px-5 py-4 font-semibold text-slate-900 whitespace-nowrap">
                            {formatPeriod(r.taxPeriod)}
                          </td>
                          <td className="px-5 py-4 text-slate-600 max-w-xs">
                            <span className="truncate block">{r.name}</span>
                          </td>
                          <td className="px-5 py-4">
                            <MatchBar matched={r.matchedCount} total={totalPR} />
                          </td>
                          <td className="px-5 py-4">
                            {issues > 0 ? (
                              <span className="flex items-center gap-1.5 text-amber-600 font-semibold text-xs">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {issues} issue{issues !== 1 ? 's' : ''}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1.5 text-emerald-600 font-semibold text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Clean
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 tabular-nums font-medium">
                            <span className={itcDiff > 100 ? 'text-red-600' : itcDiff < -100 ? 'text-emerald-600' : 'text-slate-400'}>
                              {Math.abs(itcDiff) > 0 ? formatINR(Math.abs(itcDiff)) : '—'}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-slate-500 text-xs">{r.user?.name}</td>
                          <td className="px-5 py-4">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="px-5 py-4">
                            <Link
                              href={`/reconciliation/${r.id}`}
                              className="flex items-center gap-0.5 text-indigo-600 hover:text-indigo-800 font-semibold text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              Open <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pagination && pagination.totalPages > 1 && (
                <div className="border-t border-slate-200 px-5 py-3.5 flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, pagination.total)} of {pagination.total}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setPage(Math.max(1, page - 1))}
                      disabled={page === 1}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 font-medium"
                    >
                      Previous
                    </button>
                    {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                      const p = Math.max(1, Math.min(pagination.totalPages - 4, page - 2)) + i;
                      return (
                        <button
                          key={p}
                          onClick={() => setPage(p)}
                          className={`w-8 h-8 text-xs rounded-lg font-medium transition-colors ${
                            p === page
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-300 hover:bg-slate-50 text-slate-600'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => setPage(Math.min(pagination.totalPages, page + 1))}
                      disabled={page === pagination.totalPages}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 font-medium"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
