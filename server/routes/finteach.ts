import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { Router, type Request, type Response } from 'express';
import { computeMonthlyEmi } from '../ai/trainModel.ts';
import type { LanguageCode } from '../types.ts';

export const finteachRouter = Router();

interface LearningModule {
  id: string;
  duration_min: number;
  category: string;
  title: Record<LanguageCode, string>;
  summary: Record<LanguageCode, string>;
  key_points: Record<LanguageCode, string[]>;
  quiz: {
    question: Record<LanguageCode, string>;
    options: Record<LanguageCode, string[]>;
    correct_index: number;
    explanation: Record<LanguageCode, string>;
  };
}

const FINTEACH_MODULES: LearningModule[] = [
  {
    id: 'mod-upi-hygiene',
    duration_min: 4,
    category: 'Cash-Flow Credit',
    title: {
      en: 'Turning Daily UPI Sales Into Formal Loan Eligibility',
      kn: 'ದೈನಂದಿನ UPI ವಹಿವಾಟನ್ನು ಸಾಲದ ಅರ್ಹತೆಯಾಗಿ ಪರಿವರ್ತಿಸುವುದು',
      hi: 'दैनिक UPI बिक्री को औपचारिक ऋण पात्रता में बदलना',
    },
    summary: {
      en: 'Even without a CIBIL score, consistent UPI QR collections and zero payment bounces prove repayment capacity to small lenders.',
      kn: 'CIBIL ಸ್ಕೋರ್ ಇಲ್ಲದಿದ್ದರೂ, ನಿಯಮಿತ UPI QR ಸಂಗ್ರಹಣೆ ಮತ್ತು ಶೂನ್ಯ ಪಾವತಿ ವಿಫಲತೆಗಳು ನಿಮ್ಮ ಮರುಪಾವತಿ ಸಾಮರ್ಥ್ಯವನ್ನು ಸಾಬೀತುಪಡಿಸುತ್ತವೆ.',
      hi: 'CIBIL स्कोर न होने पर भी, नियमित UPI QR संग्रह और शून्य भुगतान बाउंस छोटे ऋणदाताओं को आपकी चुकाने की क्षमता दिखाते हैं।',
    },
    key_points: {
      en: [
        'Accept customer payments on a single business UPI QR at least 22+ days every month.',
        'Keep a minimum 15% cash-flow surplus in your linked account before supplier payouts.',
        'Avoid UPI AutoPay or NACH bounces — even 2 bounces in 90 days sharply increase risk scores.',
      ],
      kn: [
        'ತಿಂಗಳಿಗೆ ಕನಿಷ್ಠ 22+ ದಿನಗಳ ಕಾಲ ಒಂದೇ ವ್ಯಾಪಾರ UPI QR ಮೂಲಕ ಗ್ರಾಹಕರ ಪಾವತಿಗಳನ್ನು ಸ್ವೀಕರಿಸಿ.',
        'ಸರಬರಾಜುದಾರರಿಗೆ ಪಾವತಿಸುವ ಮೊದಲು ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಕನಿಷ್ಠ 15% ನಗದು ಉಳಿತಾಯವನ್ನು ಕಾಯ್ದುಕೊಳ್ಳಿ.',
        'UPI ಆಟೋ-ಪೇ ಅಥವಾ NACH ವಿಫಲತೆಗಳನ್ನು ತಪ್ಪಿಸಿ — 90 ದಿನಗಳಲ್ಲಿ 2 ವಿಫಲತೆಗಳೂ ಅಪಾಯದ ಅಂಕವನ್ನು ಹೆಚ್ಚಿಸುತ್ತವೆ.',
      ],
      hi: [
        'प्रति माह कम से कम 22+ दिन एक ही बिजनेस UPI QR पर ग्राहक भुगतान लें।',
        'आपूर्तिकर्ताओं को भुगतान से पहले खाते में कम से कम 15% नकदी अधिशेष बनाए रखें।',
        'UPI ऑटोपे या NACH बाउंस से बचें — 90 दिनों में 2 बाउंस भी जोखिम स्कोर को बढ़ा देते हैं।',
      ],
    },
    quiz: {
      question: {
        en: 'Which habit improves a thin-file kirana owner’s cash-flow score the fastest?',
        kn: 'CIBIL ಇತಿಹಾಸವಿಲ್ಲದ ಕಿರಾಣಿ ಅಂಗಡಿ ಮಾಲೀಕರ ಅಂಕವನ್ನು ಯಾವ ಅಭ್ಯಾಸವು ವೇಗವಾಗಿ ಸುಧಾರಿಸುತ್ತದೆ?',
        hi: 'बिना CIBIL इतिहास वाले किराना दुकानदार का स्कोर कौन सी आदत सबसे तेजी से सुधारती है?',
      },
      options: {
        en: [
          'Zero UPI mandate bounces & consistent daily QR receipts',
          'Taking cash-only payments and avoiding bank deposits',
          'Applying to 6 different loan apps in the same week',
        ],
        kn: [
          'ಶೂನ್ಯ UPI ವಿಫಲತೆಗಳು ಮತ್ತು ನಿಯಮಿತ ದೈನಂದಿನ QR ಪಾವತಿಗಳು',
          'ಕೇವಲ ನಗದು ವ್ಯವಹಾರ ಮಾಡಿ ಬ್ಯಾಂಕ್ ಠೇವಣಿ ತಪ್ಪಿಸುವುದು',
          'ಒಂದೇ ವಾರದಲ್ಲಿ 6 ಬೇರೆ ಬೇರೆ ಸಾಲದ ಆ್ಯಪ್‌ಗಳಲ್ಲಿ ಅರ್ಜಿ ಹಾಕುವುದು',
        ],
        hi: [
          'शून्य UPI बाउंस और नियमित दैनिक QR भुगतान लेना',
          'केवल नकद लेन-देन करना और बैंक में जमा न करना',
          'एक ही सप्ताह में 6 अलग-अलग लोन ऐप पर आवेदन करना',
        ],
      },
      correct_index: 0,
      explanation: {
        en: 'Verified daily UPI receipts and zero mandate bounces are the strongest positive SHAP drivers for thin-file underwriting.',
        kn: 'ದೈನಂದಿನ UPI ಸ್ವೀಕೃತಿಗಳು ಮತ್ತು ಶೂನ್ಯ ವಿಫಲತೆಗಳು ಥಿನ್-ಫೈಲ್ ಅಂಡರ್‌ರೈಟಿಂಗ್‌ನಲ್ಲಿ ಅತ್ಯಂತ ಬಲವಾದ ಧನಾತ್ಮಕ ಅಂಶಗಳಾಗಿವೆ.',
        hi: 'सत्यापित दैनिक UPI प्राप्तियां और शून्य बाउंस थिन-फाइल अंडरराइटिंग में सबसे मजबूत सकारात्मक SHAP कारक हैं।',
      },
    },
  },
  {
    id: 'mod-safe-dti',
    duration_min: 5,
    category: 'Debt Safety',
    title: {
      en: 'The 40% Safe EMI Rule (Protecting Household & Shop Cash Flow)',
      kn: '40% ಸುರಕ್ಷಿತ EMI ನಿಯಮ (ಕುಟುಂಬ ಮತ್ತು ಅಂಗಡಿ ನಗದು ರಕ್ಷಣೆ)',
      hi: '40% सुरक्षित EMI नियम (घर और दुकान की नकदी की सुरक्षा)',
    },
    summary: {
      en: 'Learn why total monthly EMIs should stay below 40% of net monthly income so festival slumps or medical expenses never trigger default.',
      kn: 'ಹಬ್ಬದ ನಂತರದ ಮಂದಗತಿ ಅಥವಾ ತುರ್ತು ವೆಚ್ಚಗಳ ಸಮಯದಲ್ಲಿ ಸಾಲ ತಪ್ಪದಂತೆ ಒಟ್ಟು ತಿಂಗಳ EMI ಆದಾಯದ 40% ಒಳಗೆ ಇರಬೇಕು.',
      hi: 'जानें कि कुल मासिक EMI को शुद्ध मासिक आय के 40% से कम क्यों रखना चाहिए ताकि मंदी या आपात खर्च में चूक न हो।',
    },
    key_points: {
      en: [
        'Add all existing EMIs plus the new loan EMI, then divide by monthly net income (DTI ratio).',
        'Below 35% DTI is comfortable; 35%–42% is manageable; above 45% raises cash-flow stress sharply.',
        'Choosing a slightly longer tenure (e.g., 24 vs 12 months) lowers monthly EMI strain during lean weeks.',
      ],
      kn: [
        'ಇರುವ ಎಲ್ಲಾ EMI ಗಳು ಮತ್ತು ಹೊಸ EMI ಸೇರಿಸಿ, ತಿಂಗಳ ಆದಾಯದಿಂದ ಭಾಗಿಸಿ (DTI ಅನುಪಾತ).',
        '35% ಕ್ಕಿಂತ ಕಡಿಮೆ DTI ಸುರಕ್ಷಿತ; 45% ಕ್ಕಿಂತ ಹೆಚ್ಚಾದರೆ ನಗದು ಒತ್ತಡ ತೀವ್ರವಾಗುತ್ತದೆ.',
        'ಸ್ವಲ್ಪ ದೀರ್ಘ ಅವಧಿಯನ್ನು (12 ಬದಲು 24 ತಿಂಗಳು) ಆರಿಸುವುದರಿಂದ ಮಾಸಿಕ EMI ಹೊರೆ ಕಡಿಮೆಯಾಗುತ್ತದೆ.',
      ],
      hi: [
        'सभी मौजूदा EMI और नई EMI जोड़ें, फिर मासिक शुद्ध आय से भाग दें (DTI अनुपात)।',
        '35% से कम DTI आरामदायक है; 45% से ऊपर जाने पर नकदी तनाव तेजी से बढ़ता है।',
        'थोड़ी लंबी अवधि (12 के बजाय 24 माह) चुनने से मासिक EMI दबाव कम होता है।',
      ],
    },
    quiz: {
      question: {
        en: 'If your monthly net income is ₹40,000 and existing EMI is ₹6,000, what is the safest maximum new EMI?',
        kn: 'ನಿಮ್ಮ ತಿಂಗಳ ಆದಾಯ ₹40,000 ಮತ್ತು ಹಳೆಯ EMI ₹6,000 ಇದ್ದರೆ, ಹೊಸ ಸಾಲಕ್ಕೆ ಸುರಕ್ಷಿತ ಗರಿಷ್ಠ EMI ಎಷ್ಟು?',
        hi: 'यदि आपकी मासिक आय ₹40,000 और मौजूदा EMI ₹6,000 है, तो सुरक्षित अधिकतम नई EMI क्या होगी?',
      },
      options: {
        en: ['₹10,000 (keeps total EMI at 40%)', '₹24,000 (75% of income)', '₹18,000 (60% of income)'],
        kn: ['₹10,000 (ಒಟ್ಟು EMI 40% ಒಳಗೆ ಇರುತ್ತದೆ)', '₹24,000 (ಆದಾಯದ 75%)', '₹18,000 (ಆದಾಯದ 60%)'],
        hi: ['₹10,000 (कुल EMI को 40% पर रखता है)', '₹24,000 (आय का 75%)', '₹18,000 (आय का 60%)'],
      },
      correct_index: 0,
      explanation: {
        en: '40% of ₹40,000 is ₹16,000 total EMI capacity. Subtracting ₹6,000 existing EMI leaves ₹10,000 safely.',
        kn: '₹40,000 ರ 40% ಎಂದರೆ ₹16,000. ಹಳೆಯ ₹6,000 ಕಳೆದರೆ ₹10,000 ಸುರಕ್ಷಿತ ಹೊಸ EMI ಆಗುತ್ತದೆ.',
        hi: '₹40,000 का 40% ₹16,000 है। मौजूदा ₹6,000 घटाने पर ₹10,000 की सुरक्षित सीमा बचती है।',
      },
    },
  },
  {
    id: 'mod-utility-cibil',
    duration_min: 4,
    category: 'Credit Building',
    title: {
      en: 'Building Your First 750+ Credit Profile Through Bills & Micro-Loans',
      kn: 'ಬಿಲ್ ಪಾವತಿ ಮತ್ತು ಸಣ್ಣ ಸಾಲಗಳ ಮೂಲಕ 750+ ಕ್ರೆಡಿಟ್ ಪ್ರೊಫೈಲ್ ನಿರ್ಮಾಣ',
      hi: 'बिल भुगतान और छोटे ऋण से 750+ क्रेडिट प्रोफ़ाइल बनाना',
    },
    summary: {
      en: 'How timely electricity/utility payments and a small starter working-capital loan build a permanent CIBIL track record.',
      kn: 'ಸಮಯಕ್ಕೆ ಸರಿಯಾದ ವಿದ್ಯುತ್ ಬಿಲ್ ಪಾವತಿ ಮತ್ತು ಸಣ್ಣ ಆರಂಭಿಕ ಸಾಲವು ಶಾಶ್ವತ CIBIL ದಾಖಲೆಯನ್ನು ಹೇಗೆ ನಿರ್ಮಿಸುತ್ತದೆ.',
      hi: 'समय पर बिजली बिल भुगतान और एक छोटा प्रारंभिक कार्यशील पूंजी ऋण कैसे मजबूत CIBIL इतिहास बनाता है।',
    },
    key_points: {
      en: [
        'Pay electricity, water, and LPG bills 3 days before due dates using linked UPI accounts.',
        'Start with a formal NBFC/MFI starter loan you can easily repay in 12 months instead of 36%–60% informal moneylenders.',
        'Never skip an EMI silently — ask your lender early for a 30-day step-down if cash flow dips.',
      ],
      kn: [
        'ವಿದ್ಯುತ್, ನೀರು ಮತ್ತು ಗ್ಯಾಸ್ ಬಿಲ್‌ಗಳನ್ನು ಕೊನೆಯ ದಿನಾಂಕದ 3 ದಿನಗಳ ಮೊದಲು UPI ಮೂಲಕ ಪಾವತಿಸಿ.',
        'ಹೆಚ್ಚಿನ ಬಡ್ಡಿಯ ಖಾಸಗಿ ಸಾಲದ ಬದಲು 12 ತಿಂಗಳಲ್ಲಿ ಸುಲಭವಾಗಿ ತೀರಿಸಬಹುದಾದ ಅಧಿಕೃತ NBFC/MFI ಸಾಲದಿಂದ ಪ್ರಾರಂಭಿಸಿ.',
        'ನಗದು ಕೊರತೆ ಬಂದರೆ EMI ತಪ್ಪಿಸಬೇಡಿ — ಮುಂಚಿತವಾಗಿ ಸಾಲದಾತರನ್ನು ಸಂಪರ್ಕಿಸಿ ಅವಧಿ ಹೊಂದಾಣಿಕೆ ಕೇಳಿ.',
      ],
      hi: [
        'बिजली, पानी और गैस बिल देय तिथि से 3 दिन पहले लिंक किए गए UPI से चुकाएं।',
        '36%–60% अनौपचारिक ब्याज के बजाय 12 महीनों में आसानी से चुकने वाले औपचारिक NBFC/MFI लोन से शुरुआत करें।',
        'नकदी घटने पर EMI चूकने के बजाय समय से पहले ऋणदाता से 30-दिन के समायोजन का अनुरोध करें।',
      ],
    },
    quiz: {
      question: {
        en: 'What should a borrower do if a sudden seasonal slowdown makes this month’s EMI difficult?',
        kn: 'ಹಠಾತ್ ವ್ಯಾಪಾರ ಕುಸಿತದಿಂದ ಈ ತಿಂಗಳ EMI ಕಟ್ಟಲು ಕಷ್ಟವಾದರೆ ಸಾಲಗಾರರು ಏನು ಮಾಡಬೇಕು?',
        hi: 'यदि अचानक मौसमी मंदी से इस महीने की EMI कठिन लगे तो उधारकर्ता को क्या करना चाहिए?',
      },
      options: {
        en: [
          'Contact the lender early to request a short EMI adjustment before due date',
          'Ignore calls and let auto-debit bounce multiple times',
          'Borrow from an unregulated lender at 5% monthly interest to pay EMI',
        ],
        kn: [
          'ಕೊನೆಯ ದಿನಾಂಕದ ಮೊದಲು ಸಾಲದಾತರನ್ನು ಸಂಪರ್ಕಿಸಿ ತಾತ್ಕಾಲಿಕ EMI ಹೊಂದಾಣಿಕೆ ಕೇಳಬೇಕು',
          'ಕರೆಗಳನ್ನು ನಿರ್ಲಕ್ಷಿಸಿ ಆಟೋ-ಡೆಬಿಟ್ ವಿಫಲವಾಗಲು ಬಿಡಬೇಕು',
          'EMI ಕಟ್ಟಲು ತಿಂಗಳಿಗೆ 5% ಬಡ್ಡಿಯ ಖಾಸಗಿ ಸಾಲ ಪಡೆಯಬೇಕು',
        ],
        hi: [
          'तय तारीख से पहले ऋणदाता से संपर्क कर अस्थायी EMI समायोजन मांगना चाहिए',
          'कॉल अनदेखा कर ऑटो-डेबिट बाउंस होने देना चाहिए',
          'EMI भरने के लिए 5% मासिक ब्याज पर अनौपचारिक कर्ज लेना चाहिए',
        ],
      },
      correct_index: 0,
      explanation: {
        en: 'Proactive lender communication prevents mandate bounces, avoids penalty interest, and protects your credit record.',
        kn: 'ಮುಂಚಿತವಾಗಿ ಸಾಲದಾತರೊಂದಿಗೆ ಮಾತನಾಡುವುದರಿಂದ ಬೌನ್ಸ್ ಶುಲ್ಕ ತಪ್ಪುತ್ತದೆ ಮತ್ತು ನಿಮ್ಮ ಕ್ರೆಡಿಟ್ ದಾಖಲೆ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ.',
        hi: 'समय रहते संवाद करने से बाउंस शुल्क और दंड ब्याज बचता है और आपका क्रेडिट रिकॉर्ड सुरक्षित रहता है।',
      },
    },
  },
];

finteachRouter.get('/modules', (req: Request, res: Response) => {
  const rawLang = String(req.query.lang ?? 'en');
  const lang: LanguageCode = rawLang === 'kn' || rawLang === 'hi' ? rawLang : 'en';

  const modules = FINTEACH_MODULES.map((m) => ({
    id: m.id,
    duration_min: m.duration_min,
    category: m.category,
    title: m.title[lang],
    summary: m.summary[lang],
    key_points: m.key_points[lang],
    quiz: {
      question: m.quiz.question[lang],
      options: m.quiz.options[lang],
      correct_index: m.quiz.correct_index,
      explanation: m.quiz.explanation[lang],
    },
  }));

  res.json({ language: lang, modules });
});

finteachRouter.post('/emi-plan', (req: Request, res: Response) => {
  const principal = Math.min(2000000, Math.max(5000, Number(req.body?.loan_amount_inr) || 100000));
  const annualApr = Math.min(36, Math.max(6, Number(req.body?.apr_pct) || 14.5));
  const tenureMonths = Math.min(60, Math.max(6, Math.round(Number(req.body?.tenure_months) || 24)));
  const monthlyIncome = Math.min(2000000, Math.max(5000, Number(req.body?.monthly_income_inr) || 45000));
  const existingEmi = Math.min(500000, Math.max(0, Number(req.body?.existing_emi_inr) || 4000));

  const monthlyEmi = Math.round(computeMonthlyEmi(principal, annualApr / 100, tenureMonths));
  const totalPayable = monthlyEmi * tenureMonths;
  const totalInterest = Math.max(0, totalPayable - principal);
  const newDtiPct = Number((((existingEmi + monthlyEmi) / monthlyIncome) * 100).toFixed(1));

  // Compare against typical informal moneylender at 36% APR to educate borrower
  const informalEmi = Math.round(computeMonthlyEmi(principal, 0.36, tenureMonths));
  const informalTotalInterest = Math.max(0, informalEmi * tenureMonths - principal);
  const interestSavedVsInformal = Math.max(0, informalTotalInterest - totalInterest);

  const affordabilityStatus: 'Safe' | 'Stretched' | 'High Stress' =
    newDtiPct <= 38 ? 'Safe' : newDtiPct <= 46 ? 'Stretched' : 'High Stress';

  res.json({
    loan_amount_inr: principal,
    apr_pct: annualApr,
    tenure_months: tenureMonths,
    monthly_emi_inr: monthlyEmi,
    total_interest_inr: totalInterest,
    total_payable_inr: totalPayable,
    projected_dti_pct: newDtiPct,
    affordability_status: affordabilityStatus,
    interest_saved_vs_informal_inr: interestSavedVsInformal,
  });
});

finteachRouter.post('/coach', async (req: Request, res: Response) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
  const rawLang = String(req.body?.language ?? 'en');
  const lang: LanguageCode = rawLang === 'kn' || rawLang === 'hi' ? rawLang : 'en';
  const context = req.body?.profile_context ?? {};

  if (!question) {
    res.status(400).json({ error: 'Please enter a financial coaching question.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to activate live multilingual AI coaching.',
    });
    return;
  }

  const languageName = lang === 'kn' ? 'Kannada (ಕನ್ನಡ)' : lang === 'hi' ? 'Hindi (हिन्दी)' : 'English';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      `You are CreditGuard FinTeach, a supportive, practical Indian micro-finance and MSME financial coach.`,
      `STRICT DOMAIN RULE: You MUST ONLY answer questions related to CreditGuard or finance (loans, EMI, credit scores, UPI cash-flow, banking, budgeting, savings, investments, taxes, insurance, and financial literacy). If the user asks anything unrelated to CreditGuard or finance, DO NOT answer the off-topic question — politely tell them in ${languageName} that you are a finance & CreditGuard expert and ask them to ask questions related to CreditGuard or finance.`,
      `Respond strictly in ${languageName}.`,
      `Use clear, respectful, everyday language suited for kirana owners, gig workers, tailoring entrepreneurs, and first-time borrowers in India.`,
      `Ground your guidance in concrete Indian financial practices (UPI QR hygiene, keeping DTI below 40%, avoiding NACH bounces, timely utility bills, comparing NBFC APR vs informal credit).`,
      `Keep responses concise (3-5 short bullet points or 100-140 words max). Never claim access to real bank accounts or real CIBIL records.`,
    ].join(' ');

    const prompt = [
      `Borrower Snapshot (Synthetic Prototype Profile):`,
      `- Monthly Income: ₹${Number(context.monthly_income_inr) || 45000}`,
      `- CreditGuard Score: ${Number(context.creditguard_score) || 700}/900`,
      `- Projected DTI: ${Number(context.projected_dti_pct) || 32}%`,
      `- 90-day UPI Bounces: ${Number(context.upi_bounce_count_90d) || 0}`,
      `- Utility On-Time Rate: ${Number(context.utility_on_time_pct) || 92}%`,
      ``,
      `Borrower Question: ${question}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'The financial coach returned an empty response. Please try again.' });
      return;
    }

    res.json({ language: lang, answer });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
    res.status(502).json({
      error: `Financial coach request failed: ${message}`,
    });
  }
});
