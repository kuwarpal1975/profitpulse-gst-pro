'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';

type Mode = 'login' | 'register';

function Input({
  label, type = 'text', value, onChange, placeholder, required, autoComplete,
}: {
  label: string; type?: string; value: string;
  onChange: (v: string) => void; placeholder?: string;
  required?: boolean; autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';

  return (
    <div>
      <label className="block text-xs font-semibold text-slate-700 mb-1.5">{label}</label>
      <div className="relative">
        <input
          type={isPassword && show ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-shadow"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register extra fields
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [gstin, setGstin] = useState('');
  const [role, setRole] = useState('BUSINESS');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = mode === 'login'
        ? { email, password }
        : { email, password, name, organizationName: orgName, gstin, role };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const json = await res.json();

      if (json.success) {
        router.push('/dashboard');
      } else {
        setError(json.error || 'Something went wrong');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-violet-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-xl leading-none">ProfitPulse</p>
            <p className="text-xs text-slate-500 leading-none mt-0.5">GST Pro</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm shadow-slate-100 p-8">
          {/* Mode tabs */}
          <div className="flex bg-slate-100 rounded-xl p-1 mb-6">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <Input label="Your Name" value={name} onChange={setName} placeholder="Rajesh Kumar" required autoComplete="name" />
                <Input label="Organization Name" value={orgName} onChange={setOrgName} placeholder="Acme Traders Pvt Ltd" required />
                <Input label="GSTIN (optional)" value={gstin} onChange={setGstin} placeholder="27AAAAA0000A1Z5" autoComplete="off" />
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">I am a</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  >
                    <option value="BUSINESS">Business Owner</option>
                    <option value="ACCOUNTANT">Accountant</option>
                    <option value="CA_FIRM">CA / Firm</option>
                  </select>
                </div>
              </>
            )}

            <Input label="Email Address" type="email" value={email} onChange={setEmail} placeholder="rajesh@acme.com" required autoComplete="email" />
            <Input label="Password" type="password" value={password} onChange={setPassword} placeholder={mode === 'register' ? 'Min. 8 characters' : '••••••••'} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />

            {error && (
              <div className="flex items-center gap-2 bg-red-50 text-red-700 text-xs border border-red-200 rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 mt-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account — Free Trial'}
            </button>
          </form>

          {mode === 'register' && (
            <p className="text-xs text-slate-400 text-center mt-4">
              By signing up, you agree to our Terms of Service. 14-day free trial, no credit card required.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
