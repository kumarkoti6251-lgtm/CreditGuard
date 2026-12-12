import React, { useEffect, useState } from 'react';
import { CheckCircle2, Send, XCircle } from 'lucide-react';
import LanguageSelector from '../components/LanguageSelector';
import LoadingSpinner from '../components/LoadingSpinner';
import ToastBanner from '../components/ToastBanner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { useApp } from '../context/AppContext';
import { formatINR } from '../i18n/translations';
import { extractApiError, finteachApi } from '../services/api';
import type { EmiPlanResponse, FinTeachModule, LanguageCode } from '../types/creditguard';

const STARTER_PROMPTS: Record<LanguageCode, string[]> = {
  en: [
    'How can my kirana shop qualify for a ₹1,50,000 working-capital loan without CIBIL?',
    'Why did 2 UPI bounces lower my CreditGuard score and how long to recover?',
    'How much monthly EMI is safe on a ₹40,000 monthly income?',
  ],
  kn: [
    'CIBIL ಸ್ಕೋರ್ ಇಲ್ಲದೆ ನನ್ನ ಕಿರಾಣಿ ಅಂಗಡಿಗೆ ₹1,50,000 ಸಾಲ ಹೇಗೆ ಪಡೆಯಬಹುದು?',
    'UPI ಆಟೋ-ಪೇ ಬೌನ್ಸ್ ಆದರೆ ಅಂಕ ಏಕೆ ಕಡಿಮೆಯಾಗುತ್ತದೆ?',
    'ತಿಂಗಳಿಗೆ ₹40,000 ಆದಾಯಕ್ಕೆ ಎಷ್ಟು EMI ಸುರಕ್ಷಿತ?',
  ],
  hi: [
    'बिना CIBIL स्कोर के मेरी किराना दुकान को ₹1,50,000 का लोन कैसे मिल सकता है?',
    'UPI बाउंस होने से मेरा क्रेडिट स्कोर क्यों गिरा और इसे कैसे सुधारें?',
    '₹40,000 मासिक आय पर कितनी EMI सुरक्षित है?',
  ],
};

export default function FinTeachPage() {
  const { language, t } = useApp();
  const [activeTab, setActiveTab] = useState<'modules' | 'emi' | 'coach'>('modules');

  const [modules, setModules] = useState<FinTeachModule[]>([]);
  const [loadingModules, setLoadingModules] = useState(true);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const [loanAmount, setLoanAmount] = useState(100000);
  const [apr, setApr] = useState(14.5);
  const [tenure, setTenure] = useState(24);
  const [monthlyIncome, setMonthlyIncome] = useState(45000);
  const [existingEmi, setExistingEmi] = useState(4000);
  const [emiPlan, setEmiPlan] = useState<EmiPlanResponse | null>(null);

  const [question, setQuestion] = useState('');
  const [coachAnswer, setCoachAnswer] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingModules(true);
    finteachApi
      .getModules(language)
      .then((list) => setModules(list))
      .finally(() => setLoadingModules(false));
  }, [language]);

  useEffect(() => {
    const timer = setTimeout(() => {
      finteachApi
        .computeEmiPlan({
          loan_amount_inr: loanAmount,
          apr_pct: apr,
          tenure_months: tenure,
          monthly_income_inr: monthlyIncome,
          existing_emi_inr: existingEmi,
        })
        .then((res) => setEmiPlan(res))
        .catch(() => {
          // Non-blocking
        });
    }, 150);
    return () => clearTimeout(timer);
  }, [loanAmount, apr, tenure, monthlyIncome, existingEmi]);

  const handleAskCoach = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q) return;
    if (promptText) setQuestion(promptText);
    setCoachLoading(true);
    setCoachError(null);
    setCoachAnswer(null);

    try {
      const res = await finteachApi.askCoach({
        question: q,
        language,
        profile_context: {
          monthly_income_inr: monthlyIncome,
          creditguard_score: 712,
          projected_dti_pct: emiPlan?.projected_dti_pct ?? 31,
          upi_bounce_count_90d: 0,
          utility_on_time_pct: 94,
        },
      });
      setCoachAnswer(res.answer);
    } catch (err) {
      setCoachError(extractApiError(err, 'Unable to reach FinTeach AI Coach.'));
    } finally {
      setCoachLoading(false);
    }
  };

  const handleCoachSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleAskCoach();
  };

  const completedCorrect = modules.filter(
    (m) => quizAnswers[m.id] !== undefined && quizAnswers[m.id] === m.quiz.correct_index
  ).length;

  return (
    <WorkspaceLayout
      breadcrumb="FinTeach Literacy"
      actionLabel="What-If Coach"
      actionTo="/borrower"
    >
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#241612]">
              {t('finteachTitle')}
            </h1>
            <p className="mt-1 text-sm text-[#5C4740]">
              Practical MSME financial literacy, safe EMI planning, and interactive multilingual guidance in English, Kannada, and Hindi.
            </p>
          </div>
          <LanguageSelector />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE0D2] pb-4">
          <div className="inline-flex items-center p-1 bg-[#F4ECE0] rounded-xl border border-[#E6DAC8]">
            {[
              { id: 'modules', label: 'Multilingual Lessons & Quizzes' },
              { id: 'emi', label: 'Safe EMI & Savings Planner' },
              { id: 'coach', label: 'Ask AI Financial Coach' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-[#241612] shadow-[0_1px_2px_rgba(36,22,18,0.08)]'
                    : 'text-[#6E5850] hover:text-[#241612]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'modules' && modules.length > 0 && (
            <p className="text-xs font-medium text-[#6E5850] font-mono tabular-nums">
              Quiz Progress: {completedCorrect} / {modules.length} mastered
            </p>
          )}
        </div>

        {activeTab === 'modules' && (
          <div className="space-y-6">
            {loadingModules ? (
              <LoadingSpinner label="Loading multilingual curriculum..." />
            ) : (
              modules.map((mod, idx) => {
                const selectedIdx = quizAnswers[mod.id];
                const answered = selectedIdx !== undefined;
                const isCorrect = selectedIdx === mod.quiz.correct_index;

                return (
                  <article key={mod.id} className="cg-card p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#877168]">
                      <span>
                        Module 0{idx + 1} · {mod.category} · {mod.duration_min} min read
                      </span>
                      {answered && (
                        <span className={isCorrect ? 'text-[#157347] font-semibold' : 'text-[#9A6112] font-semibold'}>
                          {isCorrect ? 'Quiz Completed' : 'Review Explanation'}
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="font-display text-lg font-bold text-[#241612]">{mod.title}</h2>
                      <p className="mt-1.5 text-sm text-[#5C4740] leading-relaxed">{mod.summary}</p>
                    </div>

                    <ul className="space-y-2 text-sm text-[#241612] list-disc pl-5">
                      {mod.key_points.map((pt, i) => (
                        <li key={i} className="leading-relaxed">
                          {pt}
                        </li>
                      ))}
                    </ul>

                    <div className="pt-5 border-t border-[#EFE6D8] space-y-3">
                      <p className="text-xs font-semibold text-[#241612]">
                        Quick Check: {mod.quiz.question}
                      </p>
                      <div className="grid gap-2">
                        {mod.quiz.options.map((opt, optIdx) => {
                          const picked = selectedIdx === optIdx;
                          const rightOpt = optIdx === mod.quiz.correct_index;
                          let style = 'bg-white border-[#E2D6C5] text-[#241612] hover:border-[#7A1F2B]';
                          if (answered && picked && isCorrect) {
                            style = 'bg-[#ECFDF3] border-[#157347] text-[#115E3A]';
                          } else if (answered && picked && !isCorrect) {
                            style = 'bg-[#FEF3F2] border-[#B42318] text-[#8E1C14]';
                          } else if (answered && rightOpt) {
                            style = 'bg-[#ECFDF3]/70 border-[#BBE7CE] text-[#115E3A]';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [mod.id]: optIdx }))
                              }
                              className={`text-left px-4 py-2.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${style}`}
                            >
                              <span>{opt}</span>
                              {answered && picked && isCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-[#157347] shrink-0" />
                              )}
                              {answered && picked && !isCorrect && (
                                <XCircle className="w-4 h-4 text-[#B42318] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {answered && (
                        <p className="text-xs text-[#5C4740] pt-1 leading-relaxed">
                          <strong className="text-[#241612]">Explanation:</strong> {mod.quiz.explanation}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'emi' && (
          <div className="grid lg:grid-cols-12 gap-7 items-start">
            <div className="lg:col-span-5 cg-card p-6 space-y-5">
              <div className="pb-3 border-b border-[#EFE6D8]">
                <h2 className="font-display text-base font-bold text-[#241612]">
                  Loan & Household Income Inputs
                </h2>
                <p className="text-xs text-[#877168] mt-0.5">
                  Calculated against the 40% safe monthly EMI ceiling
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#5C4740]">Loan Amount</span>
                    <span className="font-mono font-semibold tabular-nums text-[#241612]">{formatINR(loanAmount)}</span>
                  </div>
                  <input
                    type="range"
                    min={15000}
                    max={500000}
                    step={5000}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    className="w-full accent-[#7A1F2B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#5C4740]">Formal NBFC Interest Rate (APR)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#241612]">{apr.toFixed(1)}% p.a.</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={24}
                    step={0.5}
                    value={apr}
                    onChange={(e) => setApr(Number(e.target.value))}
                    className="w-full accent-[#7A1F2B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#5C4740]">Repayment Tenure</span>
                    <span className="font-mono font-semibold tabular-nums text-[#241612]">{tenure} months</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={48}
                    step={6}
                    value={tenure}
                    onChange={(e) => setTenure(Number(e.target.value))}
                    className="w-full accent-[#7A1F2B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#5C4740]">Monthly Net Income</span>
                    <span className="font-mono font-semibold tabular-nums text-[#241612]">{formatINR(monthlyIncome)}</span>
                  </div>
                  <input
                    type="range"
                    min={15000}
                    max={150000}
                    step={2500}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="w-full accent-[#7A1F2B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#5C4740]">Existing Monthly EMI</span>
                    <span className="font-mono font-semibold tabular-nums text-[#241612]">{formatINR(existingEmi)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40000}
                    step={500}
                    value={existingEmi}
                    onChange={(e) => setExistingEmi(Number(e.target.value))}
                    className="w-full accent-[#7A1F2B] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 cg-card p-6 space-y-6">
              {emiPlan ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFE6D8]">
                    <div>
                      <p className="text-xs text-[#877168]">Monthly Repayment Plan</p>
                      <p className="mt-1 text-3xl font-mono font-bold tabular-nums text-[#241612]">
                        {formatINR(emiPlan.monthly_emi_inr)}
                        <span className="text-sm font-sans font-normal text-[#877168]"> / month</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#877168]">Household Affordability</p>
                      <p
                        className={`mt-1 font-display text-lg font-bold ${
                          emiPlan.affordability_status === 'Safe'
                            ? 'text-[#157347]'
                            : emiPlan.affordability_status === 'Stretched'
                            ? 'text-[#9A6112]'
                            : 'text-[#7A1F2B]'
                        }`}
                      >
                        {emiPlan.affordability_status} ({emiPlan.projected_dti_pct}% DTI)
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-[#877168]">Principal Amount</p>
                      <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#241612]">
                        {formatINR(emiPlan.loan_amount_inr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#877168]">Total Interest Payable</p>
                      <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#241612]">
                        {formatINR(emiPlan.total_interest_inr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#877168]">Total Repayment</p>
                      <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#241612]">
                        {formatINR(emiPlan.total_payable_inr)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-[#EFE6D8]">
                    <p className="text-xs font-semibold text-[#157347]">
                      Formal Credit Advantage vs. Informal 36% APR Moneylender
                    </p>
                    <p className="mt-1.5 text-sm text-[#5C4740] leading-relaxed">
                      Qualifying through CreditGuard at{' '}
                      <span className="font-mono font-semibold text-[#241612]">{emiPlan.apr_pct}%</span> saves you{' '}
                      <strong className="font-mono text-[#157347]">
                        {formatINR(emiPlan.interest_saved_vs_informal_inr)}
                      </strong>{' '}
                      in total interest over {emiPlan.tenure_months} months compared to informal credit at 3% per month (36% APR).
                    </p>
                  </div>
                </>
              ) : (
                <LoadingSpinner label="Calculating repayment plan..." />
              )}
            </div>
          </div>
        )}

        {activeTab === 'coach' && (
          <div className="cg-card p-6 space-y-6">
            <div>
              <h2 className="font-display text-base font-bold text-[#241612]">
                Personalized Multilingual Financial Coach
              </h2>
              <p className="text-xs text-[#877168] mt-0.5">
                Ask any question in English, Kannada, or Hindi — grounded in your DTI, UPI cash-flow, and credit readiness goals.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS[language].map((prompt, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleAskCoach(prompt)}
                  className="text-left px-3.5 py-2 text-xs font-medium text-[#241612] bg-[#FAF5ED] hover:bg-[#F3E9DB] border border-[#EAE0D2] rounded-xl transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleCoachSubmit} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  language === 'kn'
                    ? 'ನಿಮ್ಮ ಸಾಲ ಅಥವಾ ಉಳಿತಾಯ ಪ್ರಶ್ನೆಯನ್ನು ಇಲ್ಲಿ ಕೇಳಿ...'
                    : language === 'hi'
                    ? 'अपना ऋण या बचत प्रश्न यहाँ पूछें...'
                    : 'Ask about CIBIL building, UPI cash-flow, safe EMIs, or working capital...'
                }
                className="flex-1 px-4 py-2.5 text-sm bg-white text-[#241612] border border-[#E2D6C5] rounded-xl focus:outline-none focus:border-[#7A1F2B]"
              />
              <button
                type="submit"
                disabled={coachLoading || !question.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{coachLoading ? 'Thinking...' : 'Ask Coach'}</span>
              </button>
            </form>

            {coachError && (
              <ToastBanner tone="error" message={coachError} onDismiss={() => setCoachError(null)} />
            )}

            {coachAnswer && (
              <div className="pt-5 border-t border-[#EFE6D8]">
                <p className="text-xs font-semibold text-[#7A1F2B] mb-2">
                  FinTeach Coach Response ({language === 'kn' ? 'ಕನ್ನಡ' : language === 'hi' ? 'हिन्दी' : 'English'})
                </p>
                <div className="text-sm text-[#241612] leading-relaxed whitespace-pre-line">
                  {coachAnswer}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}
