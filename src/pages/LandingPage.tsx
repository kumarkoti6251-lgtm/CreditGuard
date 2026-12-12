import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  FileCheck2,
  HeartHandshake,
  Loader2,
  MapPin,
  MessageSquareHeart,
  SlidersHorizontal,
} from 'lucide-react';
import heroMerchantImg from '../assets/images/hero_msme_merchant_1797025638257.jpg';
import boardroomImg from '../assets/images/story_fintech_boardroom_1797025640056.jpg';
import tailoringImg from '../assets/images/story_tailoring_studio_1797025637989.jpg';
import LanguageSelector from '../components/LanguageSelector';
import Navbar from '../components/Navbar';
import { useApp } from '../context/AppContext';
import { formatINR } from '../i18n/translations';
import { ecosystemApi, fairnessApi, underwritingApi } from '../services/api';
import type {
  AssessmentRecord,
  DashboardSummary,
  FairnessAuditResponse,
  LanguageCode,
} from '../types/creditguard';
import type { EcosystemOverviewResponse } from '../types/ecosystem';

interface HumanStory {
  id: string;
  name: string;
  roleLine: string;
  image: string;
  imageAlt: string;
  quote: Record<LanguageCode, string>;
  oldOutcome: string;
  livedProof: Array<{ label: string; value: string }>;
  humanOutcome: string;
  decisionNote: Record<LanguageCode, string>;
}

const HUMAN_STORIES: HumanStory[] = [
  {
    id: 'manjunath',
    name: 'Manjunath Gowda',
    roleLine: 'Neighborhood Kirana Shop · Bengaluru · 6 years in business',
    image: heroMerchantImg,
    imageAlt: 'Bengaluru kirana merchant reviewing UPI business payments on smartphone',
    quote: {
      en: '“I open my shutters at 6:30 every morning and never miss an electricity bill. Yet every bank app rejected me in ten seconds because I had no CIBIL file.”',
      kn: '“ಪ್ರತಿದಿನ ಬೆಳಗ್ಗೆ 6:30ಕ್ಕೆ ಅಂಗಡಿ ತೆರೆಯುತ್ತೇನೆ, ವಿದ್ಯುತ್ ಬಿಲ್ ಎಂದೂ ತಪ್ಪಿಸಿಲ್ಲ. ಆದರೂ CIBIL ಇಲ್ಲ ಎಂದು ಬ್ಯಾಂಕ್ ಆ್ಯಪ್ ಹತ್ತು ಸೆಕೆಂಡಿನಲ್ಲಿ ತಿರಸ್ಕರಿಸಿತು.”',
      hi: '“मैं हर सुबह 6:30 बजे दुकान खोलता हूँ और कभी बिजली का बिल नहीं चूका। फिर भी CIBIL न होने पर बैंक ऐप ने दस सेकंड में मना कर दिया।”',
    },
    oldOutcome: 'Declined automatically · No CIBIL score on record',
    livedProof: [
      { label: 'Daily UPI collections', value: '28 / 30 days' },
      { label: 'Utility bills on time', value: '96% streak' },
      { label: '90-day bounces', value: '0 bounces' },
    ],
    humanOutcome: 'Approved ₹1,50,000 working capital at 14.5% APR',
    decisionNote: {
      en: 'Shared in Kannada & English: Your consistent daily UPI sales and clean bill history proved strong repayment discipline.',
      kn: 'ಕನ್ನಡದಲ್ಲಿ ಸ್ಪಷ್ಟ ವಿವರಣೆ: ನಿಮ್ಮ ನಿಯಮಿತ ದೈನಂದಿನ UPI ಮಾರಾಟ ಮತ್ತು ಸಮಯಕ್ಕೆ ಸರಿಯಾದ ಬಿಲ್ ಪಾವತಿ ನಿಮ್ಮ ವಿಶ್ವಾಸಾರ್ಹತೆಯನ್ನು ಸಾಬೀತುಪಡಿಸಿದೆ.',
      hi: 'स्पष्ट विवरण: आपकी नियमित दैनिक UPI बिक्री और समय पर बिल भुगतान ने मजबूत चुकाने की क्षमता साबित की।',
    },
  },
  {
    id: 'lakshmi',
    name: 'Lakshmi Devi Patil',
    roleLine: 'Home Tailoring Studio · Mysuru · Supporting 3 apprentices',
    image: tailoringImg,
    imageAlt: 'Mysuru tailoring entrepreneur working with sewing machine in sunlit workshop',
    quote: {
      en: '“I needed two sewing machines before festival orders arrived. Knowing why my score grew—and exactly what EMI my family could afford—gave me peace of mind.”',
      kn: '“ಹಬ್ಬದ ಆರ್ಡರ್‌ಗಳಿಗೆ ಎರಡು ಹೊಲಿಗೆ ಯಂತ್ರಗಳು ಬೇಕಾಗಿದ್ದವು. ನನ್ನ ಕುಟುಂಬಕ್ಕೆ ಎಷ್ಟು EMI ಸುರಕ್ಷಿತ ಎಂದು ಕನ್ನಡದಲ್ಲೇ ತಿಳಿದಾಗ ಮನಸ್ಸಿಗೆ ನೆಮ್ಮದಿ ಸಿಕ್ಕಿತು.”',
      hi: '“त्योहार के ऑर्डर से पहले मुझे दो सिलाई मशीनें चाहिए थीं। यह जानना कि मेरे परिवार के लिए कितनी EMI सुरक्षित है, मुझे सच्चा भरोसा दे गया।”',
    },
    oldOutcome: 'Pushed toward 36% APR informal credit · No formal history',
    livedProof: [
      { label: 'Monthly UPI surplus', value: '39.6% retained' },
      { label: 'Utility punctuality', value: '98% on time' },
      { label: 'Safe household EMI', value: '21.4% DTI' },
    ],
    humanOutcome: 'Approved ₹95,000 equipment loan · Saves ₹19,400 in interest',
    decisionNote: {
      en: 'Zero hidden fees. Repayment schedule stays comfortably below 40% of monthly household earnings.',
      kn: 'ಯಾವುದೇ ಗುಪ್ತ ಶುಲ್ಕವಿಲ್ಲ. ತಿಂಗಳ ಮರುಪಾವತಿ ನಿಮ್ಮ ಕುಟುಂಬದ ಆದಾಯದ 40% ಒಳಗೆ ಸುರಕ್ಷಿತವಾಗಿದೆ.',
      hi: 'कोई छिपा शुल्क नहीं। मासिक किस्त परिवार की आय के 40% से आराम से कम रहती है।',
    },
  },
  {
    id: 'imran',
    name: 'Imran Khan',
    roleLine: 'Two-Wheeler Delivery Partner · Hyderabad · Supporting family',
    image: boardroomImg,
    imageAlt: 'Modern Indian financial underwriting boardroom with warm oak and natural daylight',
    quote: {
      en: '“One rainy month caused a single auto-debit bounce. Instead of treating me like a defaulter, CreditGuard showed me how three clean months would unlock a fairer rate.”',
      kn: '“ಮಳೆಯ ತಿಂಗಳಲ್ಲಿ ಒಮ್ಮೆ ಆಟೋ-ಡೆಬಿಟ್ ಬೌನ್ಸ್ ಆಗಿತ್ತು. ನನ್ನನ್ನು ತಿರಸ್ಕರಿಸುವ ಬದಲು, ಮೂರು ತಿಂಗಳಲ್ಲಿ ಹೇಗೆ ಸುಧಾರಿಸಬಹುದು ಎಂದು CreditGuard ತೋರಿಸಿತು.”',
      hi: '“बरसात के एक महीने में एक ऑटो-डेबिट बाउंस हो गया था। मुझे नकारने के बजाय, CreditGuard ने दिखाया कि तीन साफ महीनों में बेहतर दर कैसे मिलेगी।”',
    },
    oldOutcome: 'Flagged high-risk without explanation or coaching',
    livedProof: [
      { label: 'Active UPI days', value: '24 / 30 days' },
      { label: '90-day goal', value: '0 bounces (+38 pts)' },
      { label: 'Early outreach', value: 'Zero-penalty buffer' },
    ],
    humanOutcome: 'Conditional ₹50,000 starter limit + step-down APR roadmap',
    decisionNote: {
      en: 'Clear, respectful guidance: Clearing 90 days with zero mandate bounces raises approval limit and cuts APR by 1.5%.',
      kn: 'ಗೌರವಯುತ ಮಾರ್ಗದರ್ಶನ: 90 ದಿನ ಶೂನ್ಯ ಬೌನ್ಸ್ ಕಾಯ್ದುಕೊಂಡರೆ ಬಡ್ಡಿದರ 1.5% ಕಡಿಮೆಯಾಗುತ್ತದೆ.',
      hi: 'सम्मानजनक मार्गदर्शन: 90 दिन शून्य बाउंस बनाए रखने पर ब्याज दर में 1.5% की कमी और सीमा में वृद्धि होती है।',
    },
  },
];

const SUPPORTIVE_MESSAGE: Record<LanguageCode, { heading: string; body: string; footer: string }> = {
  en: {
    heading: 'When a slow week hits, borrowers deserve a conversation—not a harsh penalty.',
    body: '“Namaste Basavaraj ji, we noticed your shop’s UPI collections dipped this week during the rains. Before your EMI date arrives, would you like a 30-day step-down plan so your credit score stays protected?”',
    footer: 'How CreditGuard’s Early-Warning monitor turns risk data into human empathy',
  },
  kn: {
    heading: 'ವ್ಯಾಪಾರ ಮಂದವಾದ ವಾರದಲ್ಲಿ ದಂಡವಲ್ಲ, ಮಾನವೀಯ ಸ್ಪಂದನೆ ಮುಖ್ಯ.',
    body: '“ನಮಸ್ಕಾರ ಬಸವರಾಜ್ ಅವರೇ, ಮಳೆಯಿಂದಾಗಿ ಈ ವಾರ ನಿಮ್ಮ ಅಂಗಡಿಯ UPI ವಹಿವಾಟು ಕಡಿಮೆಯಾಗಿರುವುದು ಗಮನಕ್ಕೆ ಬಂದಿದೆ. ನಿಮ್ಮ EMI ದಿನಾಂಕದ ಮೊದಲು 30 ದಿನಗಳ ಸುಲಭ ಪಾವತಿ ಹೊಂದಾಣಿಕೆ ಬೇಕೇ? ಇದರಿಂದ ನಿಮ್ಮ ಕ್ರೆಡಿಟ್ ಅಂಕ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ.”',
    footer: 'CreditGuard ಮುನ್ನೆಚ್ಚರಿಕೆ ವ್ಯವಸ್ಥೆ ದತ್ತಾಂಶವನ್ನು ಮಾನವೀಯ ಸಹಾಯವಾಗಿ ಪರಿವರ್ತಿಸುತ್ತದೆ',
  },
  hi: {
    heading: 'जब मंदी का सप्ताह आए, तो सख्त जुर्माना नहीं—सम्मानजनक संवाद होना चाहिए।',
    body: '“नमस्ते बसवराज जी, बारिश के कारण इस सप्ताह आपकी दुकान के UPI संग्रह में गिरावट दिखी है। आपकी EMI तारीख से पहले, क्या आप 30 दिनों की आसान किस्त समायोजन योजना लेना चाहेंगे ताकि आपका क्रेडिट स्कोर सुरक्षित रहे?”',
    footer: 'CreditGuard का पूर्व-चेतावनी तंत्र जोखिम संकेत को मानवीय सहारे में बदलता है',
  },
};

export default function LandingPage() {
  const { t, language, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [fairness, setFairness] = useState<FairnessAuditResponse | null>(null);
  const [ecosystem, setEcosystem] = useState<EcosystemOverviewResponse | null>(null);
  const [activeStoryId, setActiveStoryId] = useState<string>(HUMAN_STORIES[0].id);
  const [launchingRole, setLaunchingRole] = useState<'lender' | 'borrower' | null>(null);

  // Live 5-second interactive XGBoost sandbox right on the landing page
  const [sandboxWeeklyUpi, setSandboxWeeklyUpi] = useState<number>(14500);
  const [sandboxVolatility, setSandboxVolatility] = useState<number>(0.24);
  const [sandboxBillStreak, setSandboxBillStreak] = useState<number>(8);
  const [sandboxLoan, setSandboxLoan] = useState<number>(80000);
  const [sandboxResult, setSandboxResult] = useState<AssessmentRecord | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState<boolean>(false);

  const derivedPositiveDaysPct = Math.round(
    Math.max(40, Math.min(92, 102 - sandboxVolatility * 100))
  );

  const applySandboxPreset = (preset: {
    upi: number;
    volatility: number;
    billStreak: number;
    loan: number;
  }) => {
    setSandboxWeeklyUpi(preset.upi);
    setSandboxVolatility(preset.volatility);
    setSandboxBillStreak(preset.billStreak);
    setSandboxLoan(preset.loan);
  };

  useEffect(() => {
    Promise.all([
      underwritingApi.getDashboardSummary(),
      fairnessApi.getAudit(35),
      ecosystemApi.getOverview(),
    ])
      .then(([s, f, eco]) => {
        setSummary(s);
        setFairness(f);
        setEcosystem(eco);
      })
      .catch(() => {
        // Non-blocking
      });
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setSandboxBusy(true);
      underwritingApi
        .simulate({
          full_name: 'Live Thin-File MSME Merchant',
          segment: 'kirana',
          has_bureau_history: false,
          bureau_score: 0,
          weekly_upi_income: sandboxWeeklyUpi,
          income_volatility: sandboxVolatility,
          bill_streak: sandboxBillStreak,
          positive_cashflow_days_pct: derivedPositiveDaysPct,
          loan_amount: sandboxLoan,
          tenure: 12,
          consent_upi_cashflow: true,
          consent_utility_data: true,
          language,
          use_fallback_rules: false,
        })
        .then((res) => {
          if (active) setSandboxResult(res);
        })
        .catch(() => {
          // ignore transient error
        })
        .finally(() => {
          if (active) setSandboxBusy(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sandboxWeeklyUpi, sandboxVolatility, sandboxBillStreak, derivedPositiveDaysPct, sandboxLoan, language]);

  const handleQuickLaunch = async (role: 'lender' | 'borrower') => {
    setLaunchingRole(role);
    try {
      await loginAsDemo(role);
      navigate(role === 'lender' ? '/lender' : '/borrower');
    } finally {
      setLaunchingRole(null);
    }
  };

  const activeStory = HUMAN_STORIES.find((s) => s.id === activeStoryId) ?? HUMAN_STORIES[0];
  const careMessage = SUPPORTIVE_MESSAGE[language];

  const topSandboxFactor = sandboxResult
    ? [...sandboxResult.shap_values].sort(
        (a, b) => Math.abs(b.score_impact_points) - Math.abs(a.score_impact_points)
      )[0]
    : null;

  return (
    <div className="min-h-screen bg-[#FBF5EC] text-[#241612]">
      <Navbar variant="landing" />

      {/* 1. HERO SECTION — Editorial Documentary Split */}
      <section className="max-w-7xl mx-auto px-6 pt-10 pb-14 lg:pt-14 lg:pb-18">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <p className="text-xs font-medium text-[#877168]">
                  Explainable MSME Credit Infrastructure · RBI-Aligned KFS &amp; Fairness
                </p>
                <LanguageSelector />
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#241612] leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 3.9vw, 3.5rem)' }}
              >
                {t('heroTitle')}
              </h1>

              <p className="mt-5 text-base text-[#5C4740] leading-relaxed max-w-xl">
                {t('heroSubtitle')}
              </p>

              <p className="mt-3.5 text-sm text-[#6E5850] leading-relaxed max-w-xl">
                Built for Indian NBFCs, Small Finance Banks, cooperative banks, and MFIs: 300-tree XGBoost risk scoring, exact TreeSHAP attribution, instant RBI Key Facts Statements, and verified India Financial Ecosystem intelligence.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  disabled={launchingRole !== null}
                  onClick={() => handleQuickLaunch('lender')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-[0_2px_10px_rgba(122,31,43,0.24)]"
                >
                  <span>{launchingRole === 'lender' ? 'Opening Console...' : t('heroPrimaryCta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={launchingRole !== null}
                  onClick={() => handleQuickLaunch('borrower')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#241612] bg-white hover:bg-[#F5EDE0] border border-[#E2D6C5] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <span>{launchingRole === 'borrower' ? 'Opening Coach...' : t('heroSecondaryCta')}</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-[#877168] pt-5 border-t border-[#EAE0D2] leading-relaxed">
              {t('prototypeNotice')}
            </p>
          </div>

          {/* Right Column: Editorial Documentary Story Card */}
          <div className="lg:col-span-6 flex">
            <div className="w-full cg-card overflow-hidden flex flex-col justify-between">
              {/* Documentary Photograph with Measured Scrim */}
              <div className="relative h-56 sm:h-64 w-full bg-[#241612] overflow-hidden">
                <img
                  src={activeStory.image}
                  alt={activeStory.imageAlt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center transition-opacity duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#241612]/90 via-[#241612]/30 to-transparent" />
                <div className="absolute top-4 left-5 right-5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FBF5EC]">
                    <HeartHandshake className="w-3.5 h-3.5 text-[#E8A33D]" />
                    <span>People Behind the Numbers</span>
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-[#241612]/75 backdrop-blur-sm rounded-xl border border-white/15">
                    {HUMAN_STORIES.map((story) => (
                      <button
                        key={story.id}
                        type="button"
                        onClick={() => setActiveStoryId(story.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          activeStory.id === story.id
                            ? 'bg-[#7A1F2B] text-white'
                            : 'text-[#E8DDD0] hover:text-white'
                        }`}
                      >
                        {story.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="font-display text-lg font-bold tracking-tight">{activeStory.name}</p>
                  <p className="text-xs text-[#E8DDD0]">{activeStory.roleLine}</p>
                </div>
              </div>

              {/* Story Proof Content */}
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <blockquote className="text-sm sm:text-[15px] text-[#241612] leading-relaxed font-medium">
                  {activeStory.quote[language]}
                </blockquote>

                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                    <span className="text-[#877168] font-medium">Traditional CIBIL-Only Filter</span>
                    <span className="text-[#B42318] font-semibold">{activeStory.oldOutcome}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-[#EFE6D8]">
                    {activeStory.livedProof.map((item) => (
                      <div key={item.label}>
                        <p className="text-[11px] text-[#877168]">{item.label}</p>
                        <p className="mt-1 text-xs sm:text-sm font-mono font-semibold tabular-nums text-[#241612]">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div>
                    <p className="text-[11px] text-[#877168] font-medium">
                      CreditGuard Explainable Outcome
                    </p>
                    <p className="mt-1 font-display text-sm font-bold text-[#157347]">
                      {activeStory.humanOutcome}
                    </p>
                    <p className="mt-1 text-xs text-[#5C4740] leading-relaxed">
                      {activeStory.decisionNote[language]}
                    </p>
                  </div>
                </div>

                <div className="pt-3.5 border-t border-[#EFE6D8] flex items-center justify-between text-xs">
                  <span className="text-[#877168]">Illustrative thin-file MSME scenario</span>
                  <Link
                    to="/underwriting"
                    className="font-semibold text-[#7A1F2B] hover:text-[#641822] whitespace-nowrap"
                  >
                    Run Live Assessment →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Live Evidence Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="cg-card p-5 sm:p-6">
            <p className="text-xs text-[#877168]">Validation AUC-ROC (XGBoost)</p>
            <p className="mt-2 text-2xl font-mono font-bold tabular-nums text-[#241612]">
              {summary ? summary.model_metrics.aucRoc.toFixed(3) : '0.741'}
            </p>
            <p className="mt-1 text-xs text-[#877168]">
              {summary
                ? `${summary.model_info.total_rows.toLocaleString('en-IN')} MSME training records`
                : '20,000 MSME training records'}
            </p>
          </div>
          <div className="cg-card p-5 sm:p-6">
            <p className="text-xs text-[#877168]">Cash-Flow Approval Lift</p>
            <p className="mt-2 text-2xl font-mono font-bold tabular-nums text-[#157347]">
              {fairness
                ? `${fairness.overall.net_inclusion_lift_pct >= 0 ? '+' : ''}${fairness.overall.net_inclusion_lift_pct}%`
                : '+18.0%'}
            </p>
            <p className="mt-1 text-xs text-[#877168]">vs. Bureau ≥ 680 cutoff alone</p>
          </div>
          <div className="cg-card p-5 sm:p-6">
            <p className="text-xs text-[#877168]">Gender Disparate Impact</p>
            <p className="mt-2 text-2xl font-mono font-bold tabular-nums text-[#241612]">
              {fairness ? fairness.dimensions.gender.disparate_impact_ratio.toFixed(2) : '0.96'}
            </p>
            <p className="mt-1 text-xs text-[#157347]">Exceeds 0.80 fairness floor</p>
          </div>
          <div className="cg-card p-5 sm:p-6">
            <p className="text-xs text-[#877168]">India Financial Ecosystem</p>
            <p className="mt-2 text-2xl font-mono font-bold tabular-nums text-[#241612]">
              {ecosystem ? `${ecosystem.counts.institutions} RBI Entities` : '28 RBI Entities'}
            </p>
            <p className="mt-1 text-xs text-[#877168]">Verified Udyam &amp; Karnataka map</p>
          </div>
        </div>
      </section>

      {/* 2. LIVE 5-SECOND INTERACTIVE XGBOOST SANDBOX */}
      <section className="bg-white border-y border-[#EAE0D2] py-14">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#7A1F2B]">
                <SlidersHorizontal className="w-4 h-4" />
                <span>Live XGBoost + TreeSHAP Sandbox</span>
              </div>
              <h2 className="font-display text-2xl lg:text-[28px] font-bold tracking-tight text-[#241612]">
                Test thin-file MSME underwriting in five seconds.
              </h2>
              <p className="text-sm text-[#5C4740] leading-relaxed">
                Move the sliders for a neighborhood kirana merchant with <strong className="text-[#241612]">zero CIBIL history</strong>. Every adjustment queries our live 300-tree XGBoost API: risk <strong className="text-[#157347]">&lt; 35% approves</strong>, <strong className="text-[#9A6112]">35%–65% routes to manual review</strong>, and <strong className="text-[#B42318]">&gt; 65% declines</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    applySandboxPreset({ upi: 16500, volatility: 0.16, billStreak: 12, loan: 75000 })
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-[#CBE7D6] bg-[#F1FAF4] text-[#157347] hover:bg-[#E2F5E9] transition-colors cursor-pointer"
                >
                  Low Risk (&lt;35%)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applySandboxPreset({ upi: 10500, volatility: 0.28, billStreak: 4, loan: 120000 })
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-[#F0D9B5] bg-[#FDF6EB] text-[#9A6112] hover:bg-[#F9ECD5] transition-colors cursor-pointer"
                >
                  Borderline (35–65%)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applySandboxPreset({ upi: 5500, volatility: 0.44, billStreak: 1, loan: 180000 })
                  }
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-[#F3C6C2] bg-[#FEF3F2] text-[#B42318] hover:bg-[#FCE5E3] transition-colors cursor-pointer"
                >
                  High Risk (&gt;65%)
                </button>
              </div>

              <div className="pt-2 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#5C4740]">Weekly UPI Business Inflow</span>
                    <span className="font-mono font-bold tabular-nums text-[#241612]">
                      {formatINR(sandboxWeeklyUpi)} / week
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4000}
                    max={35000}
                    step={500}
                    value={sandboxWeeklyUpi}
                    onChange={(e) => setSandboxWeeklyUpi(Number(e.target.value))}
                    className="w-full cursor-pointer"
                    aria-label="Weekly UPI business inflow"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#5C4740]">
                      Weekly Cash-Flow Volatility
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#241612]">
                      {Math.round(sandboxVolatility * 100)}% CV · {derivedPositiveDaysPct}% positive days
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.08}
                    max={0.6}
                    step={0.02}
                    value={sandboxVolatility}
                    onChange={(e) => setSandboxVolatility(Number(e.target.value))}
                    className="w-full cursor-pointer"
                    aria-label="Weekly cash-flow volatility"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#5C4740]">On-Time Utility Bill Streak</span>
                    <span className="font-mono font-bold tabular-nums text-[#241612]">
                      {sandboxBillStreak} months
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={18}
                    step={1}
                    value={sandboxBillStreak}
                    onChange={(e) => setSandboxBillStreak(Number(e.target.value))}
                    className="w-full cursor-pointer"
                    aria-label="On-time utility bill streak"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#5C4740]">Requested Working-Capital Loan</span>
                    <span className="font-mono font-bold tabular-nums text-[#241612]">
                      {formatINR(sandboxLoan)} (12m)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20000}
                    max={250000}
                    step={5000}
                    value={sandboxLoan}
                    onChange={(e) => setSandboxLoan(Number(e.target.value))}
                    className="w-full cursor-pointer"
                    aria-label="Requested working capital loan"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-[#EAE0D2] bg-[#FFFDFA] p-6 sm:p-7 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFE6D8]">
                  <div>
                    <p className="text-xs text-[#877168]">
                      Real-Time API Output · New-to-Credit (No CIBIL File)
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-3">
                      <span
                        className={`font-display text-2xl sm:text-3xl font-bold ${
                          !sandboxResult
                            ? 'text-[#241612]'
                            : sandboxResult.risk_pct < 35
                            ? 'text-[#157347]'
                            : sandboxResult.risk_pct <= 65
                            ? 'text-[#9A6112]'
                            : 'text-[#B42318]'
                        }`}
                      >
                        {sandboxResult
                          ? sandboxResult.risk_pct < 35
                            ? 'Approve'
                            : sandboxResult.risk_pct <= 65
                            ? 'Manual Review'
                            : 'Decline (Reject)'
                          : 'Evaluating...'}
                      </span>
                      {sandboxBusy && <Loader2 className="w-4 h-4 text-[#7A1F2B] animate-spin" />}
                    </div>
                    {sandboxResult && (
                      <p className="mt-1 text-xs text-[#6E5850]">
                        {sandboxResult.risk_pct < 35
                          ? 'Default risk is below the 35% auto-approval cutoff.'
                          : sandboxResult.risk_pct <= 65
                          ? 'Risk exceeds 35% — blocked from auto-approval; requires credit officer review or smaller tranche.'
                          : 'Risk exceeds 65% — rejected to prevent borrower over-indebtedness.'}
                      </p>
                    )}
                  </div>

                  <div className="text-left sm:text-right text-xs">
                    <p className="text-[#877168]">Traditional CIBIL-Only Bank</p>
                    <p className="mt-1 font-semibold text-[#B42318]">Auto-Declined (No Bureau File)</p>
                  </div>
                </div>

                {/* Live 3-Band Risk Cutoff Bar (<35% Approve | 35-65% Review | >65% Decline) */}
                <div className="space-y-1.5">
                  <div className="relative h-2.5 w-full rounded-full overflow-hidden flex bg-[#EFE6D8]">
                    <div className="h-full bg-[#157347]/80" style={{ width: '35%' }} />
                    <div className="h-full bg-[#D9822B]/80" style={{ width: '30%' }} />
                    <div className="h-full bg-[#B42318]/85" style={{ width: '35%' }} />
                    {sandboxResult && (
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-[#241612] shadow-xs transition-all duration-200"
                        style={{
                          left: `calc(${Math.min(99, Math.max(1, sandboxResult.risk_pct))}% - 2px)`,
                        }}
                        aria-label={`Predicted default risk ${sandboxResult.risk_pct}%`}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#877168]">
                    <span className="text-[#157347] font-semibold">0–35% Approve</span>
                    <span className="text-[#9A6112] font-semibold">35–65% Review</span>
                    <span className="text-[#B42318] font-semibold">&gt;65% Decline</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-[11px] text-[#877168]">Default Risk</p>
                    <p
                      className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                        !sandboxResult
                          ? 'text-[#241612]'
                          : sandboxResult.risk_pct < 35
                          ? 'text-[#157347]'
                          : sandboxResult.risk_pct <= 65
                          ? 'text-[#9A6112]'
                          : 'text-[#B42318]'
                      }`}
                    >
                      {sandboxResult ? `${sandboxResult.risk_pct}%` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#877168]">CreditGuard Score</p>
                    <p className="mt-1 text-xl font-mono font-bold tabular-nums text-[#241612]">
                      {sandboxResult ? `${sandboxResult.creditguard_score}` : '—'}
                      <span className="text-xs font-normal text-[#877168]"> / 900</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#877168]">Max Eligible Loan</p>
                    <p
                      className={`mt-1 text-xl font-mono font-bold tabular-nums ${
                        sandboxResult && sandboxResult.recommended_max_loan_inr > 0
                          ? 'text-[#157347]'
                          : 'text-[#B42318]'
                      }`}
                    >
                      {sandboxResult
                        ? sandboxResult.recommended_max_loan_inr > 0
                          ? formatINR(sandboxResult.recommended_max_loan_inr)
                          : '₹0'
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#877168]">Est. EMI / Income</p>
                    <p className="mt-1 text-xl font-mono font-bold tabular-nums text-[#241612]">
                      {sandboxResult ? `${sandboxResult.emi_to_income_pct}%` : '—'}
                    </p>
                  </div>
                </div>

                {topSandboxFactor && (
                  <div className="p-4 rounded-xl bg-[#FBF5EC] border border-[#EFE5D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="text-[#877168] font-medium">Strongest Live TreeSHAP Signal</p>
                      <p className="mt-0.5 text-[#241612] font-semibold">
                        {topSandboxFactor.label} ({topSandboxFactor.raw_value_display}) —{' '}
                        <span className="font-normal text-[#5C4740]">
                          {topSandboxFactor.explanation}
                        </span>
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        topSandboxFactor.score_impact_points >= 0
                          ? 'text-[#157347]'
                          : 'text-[#7A1F2B]'
                      }`}
                    >
                      {topSandboxFactor.score_impact_points >= 0
                        ? `+${topSandboxFactor.score_impact_points} pts`
                        : `${topSandboxFactor.score_impact_points} pts`}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                  <span className="text-[#877168]">
                    Includes instant RBI Key Facts Statement (KFS) &amp; full 8-feature SHAP chart
                  </span>
                  <Link
                    to="/underwriting"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#7A1F2B] hover:text-[#641822] whitespace-nowrap"
                  >
                    <span>Open Full Borrower Assessment</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CORE PLATFORM ARCHITECTURE & EMPATHY */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#7A1F2B]">End-to-End Lending SaaS Architecture</p>
            <h2 className="mt-2 font-display text-2xl lg:text-3xl font-bold tracking-tight text-[#241612]">
              Institutional rigor for Indian lenders, plain language for every borrower.
            </h2>
          </div>

          <div className="mt-10 grid lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 divide-y divide-[#EFE6D8] border border-[#EAE0D2] bg-white rounded-2xl px-6">
              {[
                {
                  num: '01.',
                  title: 'Cash-Flow Underwriting & Instant RBI Key Facts Statement (KFS)',
                  desc: 'Scores thin-file MSMEs with 300-tree XGBoost + TreeSHAP and generates a print-ready RBI Digital Lending KFS with exact reducing-balance EMI, APR, cooling-off terms, and multilingual reasons.',
                  to: '/underwriting',
                  cta: 'Open Assessment & KFS',
                },
                {
                  num: '02.',
                  title: 'Supportive Early-Warning Monitor (>40% UPI Inflow Drop)',
                  desc: 'Tracks 12-week borrower UPI inflows, flags steep contractions before EMI default occurs, and generates dignified English & Kannada rescheduling outreach.',
                  to: '/alerts',
                  cta: 'Inspect Early Warning',
                },
                {
                  num: '03.',
                  title: 'Mathematical Fairness Audit & Counterfactual Bias Proof',
                  desc: 'Audits 4,000 held-out test records across gender and rural/urban pincode tiers, enforcing the 0.80 four-fifths disparate impact standard.',
                  to: '/fairness',
                  cta: 'View Fairness Audit',
                },
                {
                  num: '04.',
                  title: 'India Financial Ecosystem & Karnataka District Intelligence',
                  desc: 'Search 28 verified RBI-regulated lenders, explore Ministry of MSME Udyam state totals, and compare Karnataka focus districts on an interactive map — strictly isolated from ML scoring.',
                  to: '/ecosystem/districts',
                  cta: 'Explore Ecosystem',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#241612]">
                      <span className="font-mono text-[#7A1F2B] mr-2">{item.num}</span>
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#5C4740] leading-relaxed max-w-xl">
                      {item.desc}
                    </p>
                  </div>
                  <Link
                    to={item.to}
                    className="text-xs font-semibold text-[#7A1F2B] hover:text-[#641822] whitespace-nowrap shrink-0 mt-1"
                  >
                    {item.cta} →
                  </Link>
                </div>
              ))}
            </div>

            {/* Right Column: Espresso Empathy & Ecosystem Highlight Card */}
            <div className="lg:col-span-5 bg-[#241612] text-[#FBF5EC] rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-7">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#E8A33D]">
                  <MessageSquareHeart className="w-4 h-4 shrink-0" />
                  <span>Empathy in Practice · English · ಕನ್ನಡ · हिन्दी</span>
                </div>

                <h3 className="mt-4 font-display text-xl font-bold text-white leading-snug">
                  {careMessage.heading}
                </h3>

                <div className="mt-5 p-5 rounded-xl bg-[#34211B] border border-[#4B3229]">
                  <p className="text-sm text-[#FBF5EC] leading-relaxed">{careMessage.body}</p>
                  <p className="mt-3 text-xs text-[#CBB7A9]">{careMessage.footer}</p>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-4 pt-5 border-t border-[#3E2922] text-xs">
                  <div>
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-[#E8A33D]" />
                      RBI KFS Ready
                    </p>
                    <p className="mt-1 text-[#CBB7A9] leading-relaxed">
                      Zero hidden fees, clear APR, and 3-day cooling-off disclosure.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#E8A33D]" />
                      Karnataka Focus
                    </p>
                    <p className="mt-1 text-[#CBB7A9] leading-relaxed">
                      Ballari, Bengaluru, Vijayanagara, Koppal, Raichur &amp; Dharwad.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#3E2922] flex flex-wrap items-center justify-between gap-4">
                <Link
                  to="/ecosystem/lenders"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#E8A33D] transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  <span>Browse RBI Lender Directory</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/borrower"
                  className="text-xs font-medium text-[#D8C7BA] hover:text-white whitespace-nowrap"
                >
                  What-If Coach →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#EAE0D2] py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#877168]">
          <div>
            <span className="font-display font-bold text-[#241612]">CreditGuard</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Explainable MSME Credit-Risk SaaS &amp; India Financial Ecosystem</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/lender" className="hover:text-[#7A1F2B]">Underwriting Console</Link>
            <Link to="/borrower" className="hover:text-[#7A1F2B]">What-If Coach</Link>
            <Link to="/ecosystem/lenders" className="hover:text-[#7A1F2B]">Lender Directory</Link>
            <Link to="/ecosystem/districts" className="hover:text-[#7A1F2B]">Karnataka Districts</Link>
            <Link to="/fairness" className="hover:text-[#7A1F2B]">Fairness Audit</Link>
            <Link to="/reports" className="hover:text-[#7A1F2B]">Reports</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
