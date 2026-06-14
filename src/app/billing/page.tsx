'use client';

import { useState } from 'react';
import { CheckCircle2, Zap, Shield, Building2, ChevronRight, Loader2 } from 'lucide-react';
import { PLAN_CONFIG, SubscriptionPlan } from '@/types';

declare global {
  interface Window {
    Razorpay: new (options: object) => { open(): void };
  }
}

const PLAN_ICONS: Record<SubscriptionPlan, React.ElementType> = {
  FREE: Zap,
  STARTER: Zap,
  PROFESSIONAL: Shield,
  ENTERPRISE: Building2,
};

const PLAN_HIGHLIGHTS: Record<SubscriptionPlan, string[]> = {
  FREE: ['3 reconciliations/month', 'Up to 100 invoices', 'Basic matching'],
  STARTER: ['25 reconciliations/month', 'Up to 5,000 invoices', 'Excel & PDF export', '2 users'],
  PROFESSIONAL: ['Unlimited reconciliations', 'Up to 50,000 invoices', 'API access', '10 users', 'Bulk processing', 'Priority support'],
  ENTERPRISE: ['Unlimited everything', 'Custom invoice limits', 'White-label', 'Unlimited users', 'Dedicated support', 'SLA guarantee'],
};

export default function BillingPage() {
  const [isYearly, setIsYearly] = useState(false);
  const [loading, setLoading] = useState<SubscriptionPlan | null>(null);

  async function handleUpgrade(plan: SubscriptionPlan) {
    if (plan === 'FREE') return;
    setLoading(plan);

    try {
      // Create Razorpay order
      const res = await fetch('/api/billing/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, isYearly }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      const { orderId, amount, keyId } = json.data;

      // Load Razorpay script if not loaded
      if (!window.Razorpay) {
        await loadRazorpayScript();
      }

      const options = {
        key: keyId,
        amount: amount * 100,
        currency: 'INR',
        name: 'ProfitPulse GST Pro',
        description: `${PLAN_CONFIG[plan].name} Plan – ${isYearly ? 'Annual' : 'Monthly'}`,
        order_id: orderId,
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verifyRes = await fetch('/api/billing/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            }),
          });
          const verifyJson = await verifyRes.json();
          if (verifyJson.success) {
            window.location.href = '/dashboard?upgraded=1';
          }
        },
        theme: { color: '#4f46e5' },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error(err);
      alert('Payment initialization failed. Please try again.');
    } finally {
      setLoading(null);
    }
  }

  function loadRazorpayScript(): Promise<void> {
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve();
      document.body.appendChild(script);
    });
  }

  const plans = (['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'] as SubscriptionPlan[]);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-slate-900">Simple, transparent pricing</h1>
          <p className="text-slate-500 mt-2">Choose the right plan for your GST reconciliation needs</p>

          {/* Billing toggle */}
          <div className="flex items-center justify-center gap-3 mt-6">
            <span className={`text-sm font-medium ${!isYearly ? 'text-slate-900' : 'text-slate-400'}`}>Monthly</span>
            <button
              onClick={() => setIsYearly(!isYearly)}
              className={`relative w-11 h-6 rounded-full transition-colors ${isYearly ? 'bg-indigo-600' : 'bg-slate-300'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${isYearly ? 'translate-x-5' : ''}`} />
            </button>
            <span className={`text-sm font-medium ${isYearly ? 'text-slate-900' : 'text-slate-400'}`}>
              Annual
              <span className="ml-1.5 bg-emerald-100 text-emerald-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                Save 17%
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const config = PLAN_CONFIG[plan];
            const Icon = PLAN_ICONS[plan];
            const price = isYearly ? config.yearlyPrice : config.price;
            const isPro = plan === 'PROFESSIONAL';
            const highlights = PLAN_HIGHLIGHTS[plan];

            return (
              <div
                key={plan}
                className={`relative bg-white rounded-xl border p-5 flex flex-col gap-5 transition-shadow hover:shadow-md
                  ${isPro ? 'border-indigo-500 shadow-indigo-100 shadow-md ring-1 ring-indigo-200' : 'border-slate-200'}
                `}
              >
                {isPro && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-indigo-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                      Most Popular
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isPro ? 'bg-indigo-600' : 'bg-slate-100'}`}>
                    <Icon className={`w-4 h-4 ${isPro ? 'text-white' : 'text-slate-600'}`} />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{config.name}</p>
                  </div>
                </div>

                <div>
                  {price === 0 ? (
                    <p className="text-2xl font-bold text-slate-900">Free</p>
                  ) : (
                    <>
                      <p className="text-2xl font-bold text-slate-900">
                        ₹{new Intl.NumberFormat('en-IN').format(price)}
                        <span className="text-sm font-normal text-slate-500">
                          /{isYearly ? 'yr' : 'mo'}
                        </span>
                      </p>
                      {isYearly && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          ₹{new Intl.NumberFormat('en-IN').format(Math.round(price / 12))}/mo billed annually
                        </p>
                      )}
                    </>
                  )}
                </div>

                <ul className="space-y-2 flex-1">
                  {highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-slate-600">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleUpgrade(plan)}
                  disabled={plan === 'FREE' || loading !== null}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-colors
                    ${plan === 'FREE'
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : isPro
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                        : 'border border-slate-300 hover:bg-slate-50 text-slate-700'
                    }
                  `}
                >
                  {loading === plan ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : plan === 'FREE' ? (
                    'Current Plan'
                  ) : (
                    <>
                      Get {config.name}
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-slate-400 mt-8">
          Prices exclusive of GST · Secure payments via Razorpay · Cancel anytime
        </p>
      </div>
    </div>
  );
}
