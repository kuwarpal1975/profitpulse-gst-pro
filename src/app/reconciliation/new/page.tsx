'use client';

import { useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Upload,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Info,
  Loader2,
} from 'lucide-react';

type FileState = { file: File; name: string } | null;

function FileDrop({
  label,
  hint,
  value,
  onChange,
  accept,
}: {
  label: string;
  hint: string;
  value: FileState;
  onChange: (f: FileState) => void;
  accept: string;
}) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) onChange({ file, name: file.name });
    },
    [onChange]
  );

  return (
    <div
      className={`relative rounded-xl border-2 border-dashed transition-all cursor-pointer
        ${dragging ? 'border-indigo-500 bg-indigo-50/60' : value ? 'border-emerald-400 bg-emerald-50/40' : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/30'}
      `}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => !value && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onChange({ file, name: file.name });
        }}
      />
      <div className="p-6 flex flex-col items-center gap-3 text-center">
        {value ? (
          <>
            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <p className="font-medium text-slate-900 text-sm">{value.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {(value.file.size / 1024).toFixed(0)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onChange(null); }}
              className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded-lg hover:bg-red-50"
            >
              <X className="w-3 h-3" /> Remove
            </button>
          </>
        ) : (
          <>
            <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center">
              <FileSpreadsheet className="w-6 h-6 text-slate-400" />
            </div>
            <div>
              <p className="font-semibold text-slate-700 text-sm">{label}</p>
              <p className="text-xs text-slate-400 mt-0.5">{hint}</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-indigo-600 font-medium">
              <Upload className="w-3.5 h-3.5" />
              Drop file or click to browse
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function NewReconciliationPage() {
  const router = useRouter();
  const [prFile, setPrFile] = useState<FileState>(null);
  const [gstr2bFile, setGstr2bFile] = useState<FileState>(null);
  const [taxPeriod, setTaxPeriod] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const currentYear = new Date().getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(currentYear, i);
    return {
      value: `${currentYear}-${String(i + 1).padStart(2, '0')}`,
      label: date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    };
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!prFile || !gstr2bFile || !taxPeriod) {
      setError('Please upload both files and select a tax period.');
      return;
    }

    setLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('purchase_register', prFile.file);
    formData.append('gstr_2b', gstr2bFile.file);
    formData.append('tax_period', taxPeriod);
    formData.append('name', name || `GST Recon – ${taxPeriod}`);

    try {
      const res = await fetch('/api/gst/reconcile', { method: 'POST', body: formData });
      const json = await res.json();

      if (json.success) {
        router.push(`/reconciliation/${json.data.reconciliationId}`);
      } else {
        setError(json.error || 'Reconciliation failed. Please check your files.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-6 py-4">
          <h1 className="font-bold text-slate-900 text-lg">New Reconciliation</h1>
          <p className="text-sm text-slate-500 mt-0.5">Match your Purchase Register against GSTR-2B</p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Tax Period */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-semibold text-slate-900 text-sm">1. Select Tax Period</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Tax Period *</label>
                <select
                  value={taxPeriod}
                  onChange={(e) => setTaxPeriod(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  required
                >
                  <option value="">Select month…</option>
                  {months.reverse().map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Reconciliation Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. March 2024 – Q4"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none placeholder:text-slate-400"
                />
              </div>
            </div>
          </div>

          {/* File Upload */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 text-sm">2. Upload Files</h2>
              <a href="#" className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800">
                <Info className="w-3.5 h-3.5" /> Format guide
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FileDrop
                label="Purchase Register"
                hint="Your internal purchase records (.xlsx, .xls)"
                value={prFile}
                onChange={setPrFile}
                accept=".xlsx,.xls,.csv"
              />
              <FileDrop
                label="GSTR-2B"
                hint="Downloaded from GST Portal (.xlsx, .xls)"
                value={gstr2bFile}
                onChange={setGstr2bFile}
                accept=".xlsx,.xls,.csv"
              />
            </div>

            {/* Column hint */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-slate-600 mb-1.5">Required columns in both files:</p>
              <div className="flex flex-wrap gap-1.5">
                {['Supplier GSTIN', 'Invoice No', 'Invoice Date', 'Taxable Value', 'IGST', 'CGST', 'SGST'].map((col) => (
                  <span key={col} className="bg-white border border-slate-200 text-slate-600 text-xs px-2 py-0.5 rounded-md font-mono">
                    {col}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !prFile || !gstr2bFile || !taxPeriod}
            className="w-full flex items-center justify-center gap-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold py-3.5 rounded-xl transition-colors text-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Reconciling invoices…
              </>
            ) : (
              <>
                Run Reconciliation
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
