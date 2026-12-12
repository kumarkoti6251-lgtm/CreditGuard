import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, Store } from 'lucide-react';
import LanguageSelector from '../components/LanguageSelector';
import Navbar from '../components/Navbar';
import ToastBanner from '../components/ToastBanner';
import { useApp } from '../context/AppContext';
import { authApi, extractApiError } from '../services/api';
import type { UserRole } from '../types/creditguard';

export default function LoginPage() {
  const { setUser, loginAsDemo } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('lender');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDemoAccess = async (demoRole: UserRole) => {
    setError(null);
    setLoading(true);
    try {
      await loginAsDemo(demoRole);
      navigate(demoRole === 'lender' ? '/lender' : '/borrower');
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign into demo workspace.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await authApi.login(email, password)
          : await authApi.register({ email, password, fullName, organization, role });
      setUser(res.user);
      navigate(res.user.role === 'lender' ? '/lender' : '/borrower');
    } catch (err) {
      setError(extractApiError(err, 'Authentication failed. Check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF5EC] text-[#241612] flex flex-col">
      <Navbar variant="landing" />

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 grid lg:grid-cols-12 gap-10 items-start">
        {/* Left: Instant Demo Personas */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <div className="mb-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#5C4740] hover:text-[#241612] bg-white hover:bg-[#F5EDE0] border border-[#E2D6C5] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <LanguageSelector />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#241612]">
              Access CreditGuard
            </h1>
            <p className="mt-2 text-sm text-[#5C4740] leading-relaxed">
              Enter immediately with a synthetic demonstration persona, or sign in with your custom lender or borrower account.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoAccess('lender')}
              className="w-full text-left cg-card cg-card-hover p-5 cursor-pointer disabled:opacity-60"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Building2 className="w-5 h-5 text-[#7A1F2B] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-display text-sm font-bold text-[#241612]">
                      Loan Officer Demo · Ananya Rao
                    </p>
                    <p className="text-xs text-[#6E5850] mt-0.5">
                      Kaveri Grameen NBFC · Full underwriting console, risk gauge & early warnings
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#877168] shrink-0 mt-1" />
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoAccess('borrower')}
              className="w-full text-left cg-card cg-card-hover p-5 cursor-pointer disabled:opacity-60"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Store className="w-5 h-5 text-[#157347] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-display text-sm font-bold text-[#241612]">
                      Borrower Demo · Manjunath Gowda
                    </p>
                    <p className="text-xs text-[#6E5850] mt-0.5">
                      Sri Lakshmi Kirana Store, Bengaluru · What-If coach & FinTeach lessons
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#877168] shrink-0 mt-1" />
              </div>
            </button>
          </div>

          <p className="text-xs text-[#877168] leading-relaxed">
            Synthetic prototype accounts only. No connection to live CIBIL, bank accounts, or UPI networks.
          </p>
        </div>

        {/* Right: Email / Password Auth Form */}
        <div className="lg:col-span-7 cg-card p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-[#F4ECE0] border border-[#E6DAC8] rounded-xl w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                  : 'text-[#6E5850] hover:text-[#241612]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                  : 'text-[#6E5850] hover:text-[#241612]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-5">
              <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#5C4740] mb-1.5">Account Role</label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['lender', 'borrower'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                          role === r
                            ? 'bg-[#7A1F2B]/[0.08] border-[#7A1F2B] text-[#7A1F2B]'
                            : 'bg-white border-[#E2D6C5] text-[#5C4740] hover:bg-[#FAF5ED]'
                        }`}
                      >
                        {r === 'lender' ? 'Lender / NBFC Officer' : 'Borrower / MSME Owner'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cg-name" className="block text-xs font-semibold text-[#5C4740] mb-1">
                      Full Name
                    </label>
                    <input
                      id="cg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Kavitha Shetty"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cg-org" className="block text-xs font-semibold text-[#5C4740] mb-1">
                      {role === 'lender' ? 'Institution / Branch' : 'Business / Occupation'}
                    </label>
                    <input
                      id="cg-org"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder={role === 'lender' ? 'Deccan Cooperative Bank' : 'Mysuru Silk Tailoring'}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="cg-email" className="block text-xs font-semibold text-[#5C4740] mb-1">
                Email Address
              </label>
              <input
                id="cg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@institution.in"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
              />
            </div>

            <div>
              <label htmlFor="cg-pass" className="block text-xs font-semibold text-[#5C4740] mb-1">
                Password
              </label>
              <input
                id="cg-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors cursor-pointer disabled:opacity-60 shadow-[0_2px_6px_rgba(122,31,43,0.2)]"
            >
              {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In to CreditGuard' : 'Create Account'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#EFE6D8] flex items-center justify-between text-xs text-[#877168]">
            <span>Prefer to inspect first?</span>
            <Link to="/underwriting" className="font-semibold text-[#7A1F2B] hover:text-[#641822]">
              Open Borrower Assessment →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
