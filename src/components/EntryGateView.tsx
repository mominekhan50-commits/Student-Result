import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, Shield } from 'lucide-react';
import { Language } from '../types/result';

export interface GateStatusState {
  gateEnabled: boolean;
  gateClaimed: boolean;
  hint: string;
  envConfigured?: boolean;
}

interface EntryGateViewProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  gateStatus: GateStatusState;
  onUnlocked: (gateToken: string, updatedStatus?: Partial<GateStatusState>) => void;
}

export const EntryGateView: React.FC<EntryGateViewProps> = ({
  lang,
  onToggleLang,
  gateStatus,
  onUnlocked,
}) => {
  const isBn = lang === 'bn';
  const [code, setCode] = useState('');
  const [hint, setHint] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isSetup = !gateStatus.gateClaimed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = isSetup ? '/api/gate/setup' : '/api/gate/verify';
      const body = isSetup ? { code: code.trim(), hint: hint.trim() } : { code: code.trim() };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isBn ? 'কোডটি সঠিক নয়, আবার চেষ্টা করুন।' : 'Invalid entry code, please try again.')
        );
        return;
      }
      onUnlocked(data.gateToken, isSetup ? { gateClaimed: true, gateEnabled: true, hint: hint.trim() } : undefined);
    } catch {
      setError(
        isBn
          ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি।'
          : 'Unable to reach verification server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSkipSetup = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/gate/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skip: true }),
      });
      const data = await res.json();
      if (res.ok) {
        onUnlocked(data.gateToken, { gateClaimed: false, gateEnabled: false });
      }
    } catch {
      setError(isBn ? 'সার্ভারে সমস্যা হয়েছে।' : 'Server error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between px-4 py-8">
      {/* Top minimal bar */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <div className="text-base font-bold tracking-tight text-slate-900">
          {isBn ? 'স্টুডেন্ট রেজাল্ট' : 'Student Result'}
        </div>
        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onToggleLang('bn')}
            className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
              lang === 'bn' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onToggleLang('en')}
            className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
              lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Centered Entry Gate Card */}
      <main className="max-w-md w-full mx-auto my-auto py-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 mb-4">
            {isSetup ? <KeyRound className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
          </div>

          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {isSetup
              ? isBn
                ? 'সাধারণ প্রবেশ কোড সেটআপ করুন'
                : 'Set Normal Site Entry Code'
              : isBn
                ? 'প্রবেশ কোড দিন'
                : 'Enter Access Code'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {isSetup
              ? isBn
                ? 'যে কেউ ওয়েবসাইটে ঢোকার আগে যেন একটি সাধারণ কোড দিয়ে প্রবেশ করতে পারে—সেজন্য নিজের পছন্দমতো প্রবেশ কোড সেট করুন।'
                : 'Set a shared normal entry code so visitors enter this code before accessing the portal.'
              : isBn
                ? 'ওয়েবসাইট ও ফলাফল ড্যাশবোর্ডে প্রবেশ করতে নির্ধারিত সাধারণ কোডটি লিখুন।'
                : 'Enter the site access code to proceed to the login dashboard and results.'}
          </p>

          {!isSetup && gateStatus.hint && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <span className="font-semibold">{isBn ? 'সংকেত (Hint):' : 'Hint:'}</span>{' '}
              {gateStatus.hint}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="site-entry-code"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {isSetup
                  ? isBn
                    ? 'নতুন সাধারণ প্রবেশ কোড (কমপক্ষে ৩ অক্ষর) *'
                    : 'New Entry Code (min 3 chars) *'
                  : isBn
                    ? 'প্রবেশ কোড *'
                    : 'Entry Code *'}
              </label>
              <div className="relative">
                <input
                  id="site-entry-code"
                  type={showCode ? 'text' : 'password'}
                  required
                  minLength={3}
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={isSetup ? (isBn ? 'যেমন: 1234 বা school' : 'e.g. 1234') : '••••'}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm font-mono tracking-wider focus:border-emerald-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((s) => !s)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showCode ? 'Hide code' : 'Show code'}
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="site-entry-hint"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {isBn ? 'সহায়ক সংকেত / হিন্ট (ঐচ্ছিক)' : 'Optional Hint for Visitors'}
                </label>
                <input
                  id="site-entry-hint"
                  type="text"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder={
                    isBn
                      ? 'যেমন: স্কুল অফিস থেকে নেওয়া সাধারণ কোড'
                      : 'e.g. Ask school office for entry code'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>
                {loading
                  ? isBn
                    ? 'যাচাই হচ্ছে...'
                    : 'Checking...'
                  : isSetup
                    ? isBn
                      ? 'কোড সেট ও প্রবেশ করুন'
                      : 'Save Code & Enter'
                    : isBn
                      ? 'প্রবেশ করুন'
                      : 'Enter Portal'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {isSetup && (
              <button
                type="button"
                onClick={handleSkipSetup}
                disabled={loading}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-800 underline underline-offset-4 cursor-pointer pt-1"
              >
                {isBn
                  ? 'আপাতত সাধারণ কোড ছাড়াই চালু করুন (পরে সেটিংস থেকে দেওয়া যাবে)'
                  : 'Skip for now (can enable later in settings)'}
              </button>
            )}
          </form>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-xs text-slate-400">
        {isBn
          ? 'স্টুডেন্ট রেজাল্ট · নিরাপদ প্রবেশ গেট'
          : 'Student Result · Entry Access Gate'}
      </footer>
    </div>
  );
};
