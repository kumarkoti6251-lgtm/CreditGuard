"""Multilingual polite EMI rescheduling templates (English, Kannada, Hindi)."""

from __future__ import annotations

from typing import Final

EARLY_WARNING_TEMPLATES: Final[dict[str, dict[str, str]]] = {
    "en": {
        "red": (
            "Namaste {borrower_name}, we noticed your recent weekly business inflows have dipped by "
            "{drop_pct:.1f}%. To keep your repayments stress-free and protect your credit record, "
            "we would be glad to offer a flexible EMI rescheduling or temporary step-down plan. "
            "Please reply or visit your branch officer whenever convenient—there are no penalties for reaching out early."
        ),
        "amber": (
            "Namaste {borrower_name}, we observed a {drop_pct:.1f}% softening in your recent weekly inflows. "
            "If adjusting your upcoming EMI date or splitting an installment would help your cashflow, "
            "our branch team is happy to arrange a supportive rescheduling option at your convenience."
        ),
        "none": (
            "Namaste {borrower_name}, your weekly business inflows look steady right now. "
            "If you ever need flexible EMI rescheduling support in the future, your branch team is always here to help."
        ),
    },
    "kn": {
        "red": (
            "ನಮಸ್ಕಾರ {borrower_name}, ಇತ್ತೀಚಿನ ವಾರಗಳಲ್ಲಿ ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಆದಾಯದಲ್ಲಿ {drop_pct:.1f}% ರಷ್ಟು "
            "ಇಳಿಕೆ ಕಂಡುಬಂದಿದೆ. ನಿಮ್ಮ ಮರುಪಾವತಿಯನ್ನು ಸುಲಭಗೊಳಿಸಲು ಮತ್ತು ನಿಮ್ಮ ಕ್ರೆಡಿಟ್ ದಾಖಲೆಯನ್ನು ಕಾಪಾಡಲು, "
            "ನಾವು ಸುಲಭ EMI ಮರುಹೊಂದಾಣಿಕೆ (rescheduling) ಸೌಲಭ್ಯವನ್ನು ನೀಡಲು ಸಿದ್ಧರಿದ್ದೇವೆ. "
            "ದಯವಿಟ್ಟು ನಿಮಗೆ ಅನುಕೂಲವಾದಾಗ ನಮ್ಮ ಶಾಖೆಯ ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ—ಮುಂಚಿತವಾಗಿ ತಿಳಿಸುವುದಕ್ಕೆ ಯಾವುದೇ ದಂಡವಿಲ್ಲ."
        ),
        "amber": (
            "ನಮಸ್ಕಾರ {borrower_name}, ಇತ್ತೀಚಿನ ವಾರಗಳಲ್ಲಿ ನಿಮ್ಮ ಆದಾಯದಲ್ಲಿ {drop_pct:.1f}% ರಷ್ಟು ಕಡಿಮೆಯಾಗಿರುವುದು "
            "ಗಮನಕ್ಕೆ ಬಂದಿದೆ. ನಿಮ್ಮ ಮುಂದಿನ EMI ದಿನಾಂಕವನ್ನು ಬದಲಾಯಿಸಲು ಅಥವಾ ಕಂತನ್ನು ಸುಲಭಗೊಳಿಸಲು "
            "ನಮ್ಮ ಶಾಖೆಯ ತಂಡವು ಸಂತೋಷದಿಂದ ಸಹಾಯ ಮಾಡುತ್ತದೆ."
        ),
        "none": (
            "ನಮಸ್ಕಾರ {borrower_name}, ನಿಮ್ಮ ವಾರದ ವ್ಯಾಪಾರದ ಆದಾಯವು ಸ್ಥಿರವಾಗಿದೆ. "
            "ಮುಂದೆ ಎಂದಾದರೂ EMI ಮರುಹೊಂದಾಣಿಕೆಯ ಸಹಾಯ ಬೇಕಾದರೆ ನಮ್ಮ ಶಾಖೆಯ ತಂಡವು ಸದಾ ನಿಮ್ಮೊಂದಿಗಿರುತ್ತದೆ."
        ),
    },
    "hi": {
        "red": (
            "नमस्ते {borrower_name}, हमने देखा कि हाल के हफ्तों में आपकी साप्ताहिक व्यवसाय आय में "
            "{drop_pct:.1f}% की कमी आई है। आपकी किश्तों को आसान बनाए रखने और आपके क्रेडिट रिकॉर्ड की सुरक्षा के लिए, "
            "हम लचीले EMI पुनर्निर्धारण (rescheduling) का विकल्प देने के लिए तैयार हैं। "
            "कृपया अपनी सुविधा के अनुसार शाखा अधिकारी से संपर्क करें—समय पर बात करने पर कोई शुल्क या जुर्माना नहीं है।"
        ),
        "amber": (
            "नमस्ते {borrower_name}, हाल के हफ्तों में आपकी साप्ताहिक आय में {drop_pct:.1f}% की हल्की कमी "
            "देखी गई है। यदि आगामी EMI की तारीख बदलने या किश्त को सरल बनाने से आपको सुविधा हो, "
            "तो हमारी शाखा टीम आपकी मदद के लिए उपलब्ध है।"
        ),
        "none": (
            "नमस्ते {borrower_name}, आपकी साप्ताहिक व्यवसाय आय इस समय स्थिर है। "
            "भविष्य में कभी भी EMI पुनर्निर्धारण की आवश्यकता होने पर हमारी शाखा टीम आपकी सहायता के लिए उपलब्ध है।"
        ),
    },
}


def render_early_warning_message(
    *,
    lang: str,
    alert: str,
    borrower_name: str,
    drop_pct: float,
) -> str:
    """Render a polite, non-threatening EMI rescheduling message in the requested language."""
    lang_templates = EARLY_WARNING_TEMPLATES.get(lang)
    if lang_templates is None:
        raise ValueError(f"Unsupported language code: {lang}")
    template = lang_templates.get(alert, lang_templates["none"])
    safe_name = " ".join(borrower_name.strip().split()) or "Valued Customer"
    return template.format(borrower_name=safe_name, drop_pct=max(0.0, drop_pct))
