import { useEffect, useState } from 'react';
import { Check, Copy, FileCheck2, Printer, ShieldCheck, X } from 'lucide-react';
import { formatINR } from '../i18n/translations';
import type { AssessmentRecord, LanguageCode } from '../types/creditguard';

interface KfsModalProps {
  open: boolean;
  onClose: () => void;
  assessment: AssessmentRecord;
  loanAmount: number;
  tenureMonths: number;
  language: LanguageCode;
  lenderOrganization?: string;
}

const KFS_HEADINGS: Record<
  LanguageCode,
  {
    title: string;
    subtitle: string;
    coolingOff: string;
    disclosureNote: string;
  }
> = {
  en: {
    title: 'Key Facts Statement (KFS)',
    subtitle: 'Issued in alignment with RBI Digital Lending Guidelines (2022 / 2024 KFS Circular)',
    coolingOff: '3 Calendar Days (Zero prepayment penalty during look-up window)',
    disclosureNote:
      'No hidden processing fees or penal compounding. Decision factors below are computed directly from exact TreeSHAP attribution on consented cash-flow signals.',
  },
  kn: {
    title: 'ಪ್ರಮುಖ ಸಂಗತಿಗಳ ವಿವರಣೆ (RBI Key Facts Statement)',
    subtitle: 'ಭಾರತೀಯ ರಿಸರ್ವ್ ಬ್ಯಾಂಕ್ (RBI) ಡಿಜಿಟಲ್ ಸಾಲ ಮಾರ್ಗಸೂಚಿಗಳ ಪ್ರಕಾರ ಪಾರದರ್ಶಕ ವಿವರ',
    coolingOff: '3 ದಿನಗಳ ಕೂಲಿಂಗ್-ಆಫ್ ಅವಧಿ (ಪೂರ್ವ-ಪಾವತಿಗೆ ಯಾವುದೇ ದಂಡವಿಲ್ಲ)',
    disclosureNote:
      'ಯಾವುದೇ ಗುಪ್ತ ಶುಲ್ಕಗಳಿಲ್ಲ. ಕೆಳಗಿನ ನಿರ್ಧಾರದ ಕಾರಣಗಳು ನಿಮ್ಮ ಸಮ್ಮತಿಸಿದ UPI ಮತ್ತು ಬಿಲ್ ಪಾವತಿ ವಿವರಗಳ TreeSHAP ವಿಶ್ಲೇಷಣೆಯಿಂದ ನೇರವಾಗಿ ಪಡೆಯಲಾಗಿದೆ.',
  },
  hi: {
    title: 'मुख्य तथ्य विवरण (RBI Key Facts Statement)',
    subtitle: 'भारतीय रिज़र्व बैंक (RBI) डिजिटल ऋण दिशानिर्देशों के अनुरूप पारदर्शी विवरण',
    coolingOff: '3 कैलेंडर दिन की कूलिंग-ऑफ अवधि (पूर्व-भुगतान पर कोई जुर्माना नहीं)',
    disclosureNote:
      'कोई छिपा शुल्क नहीं। नीचे दिए गए कारण आपकी सहमति से प्राप्त UPI और बिल भुगतान डेटा के सटीक TreeSHAP विश्लेषण पर आधारित हैं।',
  },
};

function computeSchedule(principal: number, annualAprPct: number, tenureMonths: number) {
  const safePrincipal = Math.max(10_000, principal);
  const safeTenure = Math.max(3, tenureMonths);
  const r = annualAprPct / 12 / 100;
  const emi =
    r > 0
      ? Math.round((safePrincipal * r * Math.pow(1 + r, safeTenure)) / (Math.pow(1 + r, safeTenure) - 1))
      : Math.round(safePrincipal / safeTenure);
  const totalRepayment = emi * safeTenure;
  const totalInterest = Math.max(0, totalRepayment - safePrincipal);
  return { emi, totalRepayment, totalInterest };
}

export default function KfsModal({
  open,
  onClose,
  assessment,
  loanAmount,
  tenureMonths,
  language,
  lenderOrganization = 'Kaveri Grameen NBFC (RBI Regulated Demo Partner)',
}: KfsModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sanctionedPrincipal =
    assessment.decision === 'Decline' || assessment.recommended_max_loan_inr <= 0
      ? loanAmount
      : Math.min(loanAmount, assessment.recommended_max_loan_inr);
  const apr = assessment.suggested_apr_pct;
  const { emi, totalRepayment, totalInterest } = computeSchedule(
    sanctionedPrincipal,
    apr,
    tenureMonths
  );

  const topFactors = [...assessment.shap_values]
    .sort((a, b) => Math.abs(b.score_impact_points) - Math.abs(a.score_impact_points))
    .slice(0, 3);

  const copyText = KFS_HEADINGS[language];
  const issuedDate = new Date().toISOString().slice(0, 10);

  const handleCopy = async () => {
    const plain = [
      `CREDITGUARD — RBI KEY FACTS STATEMENT (KFS)`,
      `Reference ID: ${assessment.assessment_id} | Issued: ${issuedDate}`,
      `Regulated Lender: ${lenderOrganization}`,
      `Applicant: ${assessment.borrower_name}`,
      `Underwriting Verdict: ${assessment.decision} (Risk ${assessment.risk_pct}% | Score ${assessment.creditguard_score}/900)`,
      `Sanctioned / Indicative Principal: ${formatINR(sanctionedPrincipal)}`,
      `Tenure: ${tenureMonths} months | Annualized APR: ${apr}% | Processing Fee: ₹0`,
      `Monthly EMI: ${formatINR(emi)} | Total Interest: ${formatINR(totalInterest)} | Total Repayment: ${formatINR(totalRepayment)}`,
      `Cooling-Off Period: 3 calendar days (zero prepayment penalty)`,
      `Top 3 Explainable Factors (TreeSHAP):`,
      ...topFactors.map(
        (f, i) =>
          `  ${i + 1}. ${f.label} (${f.raw_value_display}): ${
            f.score_impact_points >= 0 ? `+${f.score_impact_points}` : f.score_impact_points
          } pts — ${f.explanation}`
      ),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in restricted iframe; ignore gracefully
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#241612]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cg-kfs-title"
    >
      <div className="cg-kfs-sheet bg-white border border-[#EAE0D2] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Top Modal Controls (hidden on print) */}
        <div className="cg-no-print sticky top-0 z-10 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-[#EFE6D8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#7A1F2B]">
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span>RBI Digital Lending Disclosure</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#241612] bg-[#FBF5EC] hover:bg-[#F0E5D5] border border-[#E4D7C5] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#157347]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#7A1F2B]" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#7A1F2B] hover:bg-[#641822] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Key Facts Statement"
              className="p-1.5 text-[#877168] hover:text-[#241612] hover:bg-[#F5EDE0] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable KFS Document Body */}
        <div className="p-6 sm:p-8 space-y-6 text-[#241612]">
          {/* Letterhead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#EAE0D2]">
            <div>
              <p className="text-xs font-semibold text-[#7A1F2B]">CreditGuard · {lenderOrganization}</p>
              <h2 id="cg-kfs-title" className="mt-1 font-display text-xl font-bold text-[#241612]">
                {copyText.title}
              </h2>
              <p className="mt-0.5 text-xs text-[#6E5850]">{copyText.subtitle}</p>
            </div>
            <div className="text-xs text-left sm:text-right font-mono tabular-nums text-[#6E5850] shrink-0">
              <p className="font-semibold text-[#241612]">{assessment.assessment_id}</p>
              <p>Issued: {issuedDate}</p>
              <p>Verdict: {assessment.decision}</p>
            </div>
          </div>

          {/* Core Financial Terms Table */}
          <div className="overflow-hidden border border-[#EAE0D2] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <tbody className="divide-y divide-[#F0E7DA]">
                <tr className="bg-[#FFFDFA]">
                  <td className="py-3 px-4 font-medium text-[#6E5850]">Borrower Name</td>
                  <td className="py-3 px-4 font-semibold text-[#241612] text-right">
                    {assessment.borrower_name}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-[#6E5850]">
                    Loan Principal ({assessment.decision === 'Decline' ? 'Requested' : 'Eligible Limit'})
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#241612] text-right">
                    {formatINR(sanctionedPrincipal)}
                  </td>
                </tr>
                <tr className="bg-[#FFFDFA]">
                  <td className="py-3 px-4 font-medium text-[#6E5850]">Repayment Tenure</td>
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#241612] text-right">
                    {tenureMonths} Monthly Installments
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-[#6E5850]">
                    Annual Percentage Rate (APR — All-Inclusive)
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#7A1F2B] text-right">
                    {apr.toFixed(2)}% p.a. (Reducing Balance)
                  </td>
                </tr>
                <tr className="bg-[#FFFDFA]">
                  <td className="py-3 px-4 font-medium text-[#6E5850]">Equated Monthly Installment (EMI)</td>
                  <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#241612] text-right">
                    {formatINR(emi)} / month ({assessment.emi_to_income_pct}% of UPI income)
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-[#6E5850]">Total Interest Payable</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#241612] text-right">
                    {formatINR(totalInterest)}
                  </td>
                </tr>
                <tr className="bg-[#FFFDFA]">
                  <td className="py-3 px-4 font-medium text-[#6E5850]">Total Amount Payable by Borrower</td>
                  <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#157347] text-right">
                    {formatINR(totalRepayment)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-[#6E5850]">
                    Upfront Processing / Documentation Fee
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#157347] text-right">
                    ₹0 (Transparent Pricing)
                  </td>
                </tr>
                <tr className="bg-[#FFFDFA]">
                  <td className="py-3 px-4 font-medium text-[#6E5850]">RBI Cooling-Off / Look-Up Period</td>
                  <td className="py-3 px-4 text-[#241612] text-right font-medium">
                    {copyText.coolingOff}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Explainable AI Decision Attribution */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#241612] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#7A1F2B]" />
                Explainable Underwriting Factors (TreeSHAP Attribution)
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#6E5850]">
                Score {assessment.creditguard_score}/900 · Risk {assessment.risk_pct}%
              </span>
            </div>
            <div className="divide-y divide-[#F0E7DA] border border-[#EAE0D2] rounded-xl px-4">
              {topFactors.map((factor) => (
                <div
                  key={factor.feature}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#241612]">
                      {factor.label}{' '}
                      <span className="font-mono font-normal text-[#6E5850]">
                        ({factor.raw_value_display})
                      </span>
                    </p>
                    <p className="text-[#5C4740] mt-0.5">{factor.explanation}</p>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                      factor.score_impact_points >= 0 ? 'text-[#157347]' : 'text-[#7A1F2B]'
                    }`}
                  >
                    {factor.score_impact_points >= 0
                      ? `+${factor.score_impact_points} pts`
                      : `${factor.score_impact_points} pts`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Governance & Grievance Footer */}
          <div className="pt-4 border-t border-[#EAE0D2] text-[11px] text-[#6E5850] space-y-1.5 leading-relaxed">
            <p>{copyText.disclosureNote}</p>
            <p>
              <span className="font-semibold text-[#241612]">Fairness Guarantee:</span> Gender and
              pincode cluster are mathematically excluded from the XGBoost model feature set.
              Grievance Redressal Officer (Demo): nodal-officer@creditguard-demo.in · RBI Sachet
              Portal: sachet.rbi.org.in.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
