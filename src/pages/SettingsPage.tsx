import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Globe, LogOut, RefreshCw, Shield, UserCheck } from 'lucide-react';
import LanguageSelector from '../components/LanguageSelector';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { extractApiError, underwritingApi } from '../services/api';
import type { DashboardSummary } from '../types/creditguard';

export default function SettingsPage() {
  const { user, loginAsDemo, logout } = useApp();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    underwritingApi
      .getDashboardSummary()
      .then((s) => setSummary(s))
      .catch(() => {
        // Non-blocking
      });
  }, []);

  const handleRoleSwitch = async (role: 'lender' | 'borrower') => {
    setSwitching(true);
    setFeedback(null);
    setError(null);
    try {
      await loginAsDemo(role);
      setFeedback(`Switched workspace persona to ${role === 'lender' ? 'Loan Officer (Ananya Rao)' : 'MSME Borrower (Manjunath Gowda)'}.`);
    } catch (err) {
      setError(extractApiError(err, 'Unable to switch workspace role.'));
    } finally {
      setSwitching(false);
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    setFeedback(null);
    setError(null);
    try {
      if (user?.role !== 'lender') {
        await loginAsDemo('lender');
      }
      const res = await underwritingApi.retrainModel();
      setFeedback(
        `Model retrained on ${res.total_rows.toLocaleString('en-IN')} MSME records · AUC-ROC ${res.metrics.aucRoc.toFixed(4)} · Recall@0.5 ${(res.metrics.recallAt50 * 100).toFixed(1)}%.`
      );
      const refreshed = await underwritingApi.getDashboardSummary();
      setSummary(refreshed);
    } catch (err) {
      setError(extractApiError(err, 'Model retrain request failed.'));
    } finally {
      setRetraining(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <WorkspaceLayout
      breadcrumb="Settings"
      actionLabel="Underwriting Console"
      actionTo="/lender"
    >
      <div className="space-y-8 max-w-4xl">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
            Workspace Settings
          </h1>
          <p className="mt-1 text-sm text-[#5C4740]">
            Manage your lender profile, display language, and explainable ML underwriting engine preferences.
          </p>
        </div>

        {feedback && (
          <ToastBanner tone="success" message={feedback} onDismiss={() => setFeedback(null)} />
        )}
        {error && (
          <ToastBanner tone="error" message={error} onDismiss={() => setError(null)} />
        )}

        {/* Account & Role Profile */}
        <section className="cg-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EFE6D8]">
            <div>
              <h2 className="font-display text-base font-bold text-[#241612]">
                Account & Persona Profile
              </h2>
              <p className="text-xs text-[#877168] mt-0.5">
                Signed-in account or instant synthetic demonstration persona
              </p>
            </div>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#7A1F2B] bg-[#7A1F2B]/[0.07] hover:bg-[#7A1F2B]/[0.12] rounded-xl transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#FAF5ED] border border-[#EAE0D2]">
              <p className="text-[#877168]">Active Profile</p>
              <p className="mt-1 text-sm font-bold text-[#241612]">
                {user ? user.fullName : 'Guest Preview'}
              </p>
              <p className="mt-0.5 text-[#5C4740]">
                {user ? `${user.organization} · ${user.email}` : 'Sign in or select a demo workspace below'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF5ED] border border-[#EAE0D2]">
              <p className="text-[#877168]">Workspace Role</p>
              <p className="mt-1 text-sm font-bold text-[#241612] capitalize">
                {user ? user.role : 'Unauthenticated Preview'}
              </p>
              <p className="mt-0.5 text-[#5C4740]">
                Synthetic demo mode — zero live CIBIL or bank connections
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={switching}
              onClick={() => handleRoleSwitch('lender')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Use Lender Officer Persona</span>
            </button>
            <button
              type="button"
              disabled={switching}
              onClick={() => handleRoleSwitch('borrower')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#7A1F2B]" />
              <span>Use Borrower Persona</span>
            </button>
          </div>
        </section>

        {/* Multilingual Preference */}
        <section className="cg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Globe className="w-4 h-4 text-[#7A1F2B] mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-bold text-[#241612]">
                Display & Coaching Language
              </h2>
              <p className="text-xs text-[#877168] mt-0.5">
                Applies across SHAP explanations, FinTeach modules, and Gemini AI replies
              </p>
            </div>
          </div>
          <LanguageSelector />
        </section>

        {/* Underwriting ML Engine */}
        <section className="cg-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFE6D8]">
            <div className="flex items-start gap-3">
              <Shield className="w-4 h-4 text-[#7A1F2B] mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-bold text-[#241612]">
                  Explainable XGBoost Underwriting Engine
                </h2>
                <p className="text-xs text-[#877168] mt-0.5">
                  Trained on 20,000 synthetic Indian MSME rows with TreeSHAP attribution and protected-feature exclusion
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={retraining}
              onClick={handleRetrain}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#241612] bg-white border border-[#E2D6C5] hover:bg-[#F5EDE0] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#7A1F2B] ${retraining ? 'animate-spin' : ''}`} />
              <span>{retraining ? 'Retraining 300 Trees...' : 'Retrain on MSME CSV'}</span>
            </button>
          </div>

          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[#877168]">Active Engine</p>
                <p className="mt-1 font-mono font-semibold text-[#241612]">
                  {summary.model_info.trained_with ?? 'XGBoost 300-Tree'}
                </p>
              </div>
              <div>
                <p className="text-[#877168]">Held-Out AUC-ROC</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[#157347]">
                  {summary.model_metrics.aucRoc.toFixed(4)}
                </p>
              </div>
              <div>
                <p className="text-[#877168]">Decision Cutoffs</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[#241612]">
                  &lt;35% / 65%
                </p>
              </div>
              <div>
                <p className="text-[#877168]">Excluded Attributes</p>
                <p className="mt-1 font-medium text-[#241612]">Gender, Pincode</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}
