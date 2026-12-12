export type ChatLanguageCode = 'en' | 'hi' | 'kn' | 'ta' | 'te' | 'mr' | 'bn' | 'gu';

export interface ChatLanguageOption {
  code: ChatLanguageCode;
  nativeLabel: string;
  englishName: string;
}

export const CHAT_LANGUAGES: readonly ChatLanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishName: 'English' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishName: 'Hindi' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishName: 'Kannada' },
  { code: 'ta', nativeLabel: 'தமிழ்', englishName: 'Tamil' },
  { code: 'te', nativeLabel: 'తెలుగు', englishName: 'Telugu' },
  { code: 'mr', nativeLabel: 'मराठी', englishName: 'Marathi' },
  { code: 'bn', nativeLabel: 'বাংলা', englishName: 'Bengali' },
  { code: 'gu', nativeLabel: 'ગુજરાતી', englishName: 'Gujarati' },
] as const;

export interface ChatUiStrings {
  openButton: string;
  closeButton: string;
  assistantTitle: string;
  assistantSubtitle: string;
  historyTitle: string;
  savedConversations: string;
  savedCountSingle: string;
  savedCountPlural: string;
  back: string;
  history: string;
  backToChat: string;
  newChat: string;
  newConversation: string;
  startConversation: string;
  loadingHistory: string;
  noHistoryTitle: string;
  noHistoryBody: string;
  currentBadge: string;
  opening: string;
  welcomeTitle: string;
  welcomeBody: string;
  recentConversations: string;
  viewAll: string;
  tryAsking: string;
  thinking: string;
  placeholder: string;
  copy: string;
  copied: string;
  aiLabel: string;
  languageHint: string;
  micAnyLanguageHint: string;
  micStart: string;
  micStop: string;
  micCancel: string;
  micListening: string;
  micTranscribing: string;
  micDenied: string;
  micUnsupported: string;
  micNoSpeech: string;
  starterPrompts: string[];
}

export const CHAT_UI_STRINGS: Record<ChatLanguageCode, ChatUiStrings> = {
  en: {
    openButton: 'Ask CreditGuard AI',
    closeButton: 'Close AI Chat',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'Loans · EMI · Credit Score · Finance',
    historyTitle: 'Chat History',
    savedConversations: 'Saved Conversations',
    savedCountSingle: '1 saved conversation',
    savedCountPlural: 'saved conversations',
    back: 'Back',
    history: 'History',
    backToChat: 'Back to Chat',
    newChat: 'New Chat',
    newConversation: 'New Conversation',
    startConversation: 'Start a Conversation',
    loadingHistory: 'Loading saved conversations...',
    noHistoryTitle: 'No chat history yet',
    noHistoryBody:
      'Every question you ask about loans, EMI, credit scores, or alerts is saved here automatically so you can return anytime.',
    currentBadge: 'Current',
    opening: 'Opening...',
    welcomeTitle: 'Ask anything about CreditGuard or finance',
    welcomeBody:
      'Choose your preferred language above. Ask about loans, EMI interest, credit scores, UPI cash-flow, or early-warning alerts.',
    recentConversations: 'Recent conversations',
    viewAll: 'View all',
    tryAsking: 'Try asking',
    thinking: 'Analyzing loans, EMI, and finance data...',
    placeholder: 'Ask about loans, EMI, credit score, or finance...',
    copy: 'Copy',
    copied: 'Copied',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI replies in:',
    micAnyLanguageHint: 'Speak in any language',
    micStart: 'Speak your question (all languages)',
    micStop: 'Send voice',
    micCancel: 'Cancel',
    micListening: 'Listening... Speak in any language',
    micTranscribing: 'Understanding your voice...',
    micDenied: 'Microphone permission was denied. Please allow mic access in your browser and try again.',
    micUnsupported: 'Voice recording is not supported in this browser.',
    micNoSpeech: 'No speech was detected. Please tap the mic and speak clearly.',
    starterPrompts: [
      'Calculate EMI and total interest for ₹1,00,000 at 18% APR for 18 months vs 36% informal credit',
      'How can a small shop owner improve their CreditGuard score without a CIBIL history?',
      'Analyze flagged >40% UPI drop alerts and who needs EMI rescheduling first',
      'What is a safe monthly EMI limit for a ₹40,000 monthly income?',
    ],
  },
  hi: {
    openButton: 'AI से पूछें',
    closeButton: 'चैट बंद करें',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'लोन · EMI · क्रेडिट स्कोर · वित्त सलाह',
    historyTitle: 'चैट इतिहास',
    savedConversations: 'सहेजी गई बातचीत',
    savedCountSingle: '1 सहेजी गई बातचीत',
    savedCountPlural: 'सहेजी गई बातचीत',
    back: 'वापस',
    history: 'इतिहास',
    backToChat: 'चैट पर वापस जाएं',
    newChat: 'नई चैट',
    newConversation: 'नई बातचीत',
    startConversation: 'बातचीत शुरू करें',
    loadingHistory: 'पिछली बातचीत लोड हो रही है...',
    noHistoryTitle: 'अभी कोई चैट इतिहास नहीं है',
    noHistoryBody:
      'लोन, EMI, ब्याज या अलर्ट से जुड़े आपके सभी सवाल यहाँ अपने आप सहेजे जाते हैं।',
    currentBadge: 'वर्तमान',
    opening: 'खुल रहा है...',
    welcomeTitle: 'CreditGuard या फाइनेंस के बारे में पूछें',
    welcomeBody:
      'ऊपर अपनी भाषा चुनें। लोन, EMI ब्याज, क्रेडिट स्कोर, UPI नकदी प्रवाह या अलर्ट के बारे में आसान हिंदी में पूछें।',
    recentConversations: 'हाल की बातचीत',
    viewAll: 'सभी देखें',
    tryAsking: 'ये सवाल पूछकर देखें',
    thinking: 'लोन, EMI और वित्तीय जानकारी का विश्लेषण हो रहा है...',
    placeholder: 'लोन, EMI, ब्याज या क्रेडिट स्कोर के बारे में लिखें...',
    copy: 'कॉपी करें',
    copied: 'कॉपी हो गया',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI इस भाषा में उत्तर देगा:',
    micAnyLanguageHint: 'किसी भी भाषा में बोलें',
    micStart: 'बोलकर सवाल पूछें (सभी भाषाएँ)',
    micStop: 'भेजें',
    micCancel: 'रद्द करें',
    micListening: 'सुन रहे हैं... किसी भी भाषा में बोलें',
    micTranscribing: 'आपकी आवाज़ समझी जा रही है...',
    micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र में माइक की अनुमति दें और फिर प्रयास करें।',
    micUnsupported: 'इस ब्राउज़र में वॉइस रिकॉर्डिंग समर्थित नहीं है।',
    micNoSpeech: 'कोई आवाज़ सुनाई नहीं दी। कृपया माइक दबाकर साफ़ बोलें।',
    starterPrompts: [
      '₹1,00,000 के लोन पर 18% ब्याज से 18 महीने की EMI और कुल ब्याज कितना होगा?',
      'बिना CIBIL स्कोर के छोटा दुकानदार अपना CreditGuard स्कोर कैसे बढ़ा सकता है?',
      'जिन ग्राहकों की UPI आय 40% से ज्यादा घटी है, उन्हें EMI राहत कैसे दें?',
      '₹40,000 मासिक आय पर सुरक्षित EMI सीमा कितनी होनी चाहिए?',
    ],
  },
  kn: {
    openButton: 'AI ಸಲಹೆ ಕೇಳಿ',
    closeButton: 'ಚಾಟ್ ಮುಚ್ಚಿ',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'ಸಾಲ · EMI · ಕ್ರೆಡಿಟ್ ಸ್ಕೋರ್ · ಹಣಕಾಸು',
    historyTitle: 'ಚಾಟ್ ಇತಿಹಾಸ',
    savedConversations: 'ಉಳಿಸಿದ ಸಂಭಾಷಣೆಗಳು',
    savedCountSingle: '1 ಉಳಿಸಿದ ಸಂಭಾಷಣೆ',
    savedCountPlural: 'ಉಳಿಸಿದ ಸಂಭಾಷಣೆಗಳು',
    back: 'ಹಿಂದೆ',
    history: 'ಇತಿಹಾಸ',
    backToChat: 'ಚಾಟ್‌ಗೆ ಹಿಂತಿರುಗಿ',
    newChat: 'ಹೊಸ ಚಾಟ್',
    newConversation: 'ಹೊಸ ಸಂಭಾಷಣೆ',
    startConversation: 'ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಿ',
    loadingHistory: 'ಹಳೆಯ ಸಂಭಾಷಣೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...',
    noHistoryTitle: 'ಇನ್ನೂ ಯಾವುದೇ ಚಾಟ್ ಇತಿಹಾಸವಿಲ್ಲ',
    noHistoryBody:
      'ಸಾಲ, EMI, ಬಡ್ಡಿ ಅಥವಾ ಎಚ್ಚರಿಕೆಗಳ ಬಗ್ಗೆ ನೀವು ಕೇಳುವ ಪ್ರತಿಯೊಂದು ಪ್ರಶ್ನೆಯೂ ಇಲ್ಲಿ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಉಳಿಸಲ್ಪಡುತ್ತದೆ.',
    currentBadge: 'ಪ್ರಸ್ತುತ',
    opening: 'ತೆರೆಯುತ್ತಿದೆ...',
    welcomeTitle: 'CreditGuard ಅಥವಾ ಹಣಕಾಸಿನ ಬಗ್ಗೆ ಕೇಳಿ',
    welcomeBody:
      'ಮೇಲೆ ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಸಾಲ, EMI ಬಡ್ಡಿ, ಕ್ರೆಡಿಟ್ ಸ್ಕೋರ್, UPI ನಗದು ಹರಿವು ಅಥವಾ ಎಚ್ಚರಿಕೆಗಳ ಬಗ್ಗೆ ಸರಳ ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ.',
    recentConversations: 'ಇತ್ತೀಚಿನ ಸಂಭಾಷಣೆಗಳು',
    viewAll: 'ಎಲ್ಲಾ ನೋಡಿ',
    tryAsking: 'ಇವುಗಳನ್ನು ಕೇಳಿ ನೋಡಿ',
    thinking: 'ಸಾಲ, EMI ಮತ್ತು ಹಣಕಾಸು ಮಾಹಿತಿಯನ್ನು ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...',
    placeholder: 'ಸಾಲ, EMI, ಬಡ್ಡಿ ಅಥವಾ ಕ್ರೆಡಿಟ್ ಸ್ಕೋರ್ ಬಗ್ಗೆ ಕೇಳಿ...',
    copy: 'ನಕಲಿಸಿ',
    copied: 'ನಕಲಿಸಲಾಗಿದೆ',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI ಉತ್ತರಿಸುವ ಭಾಷೆ:',
    micAnyLanguageHint: 'ಯಾವುದೇ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ',
    micStart: 'ಮಾತನಾಡಿ ಪ್ರಶ್ನೆ ಕೇಳಿ (ಎಲ್ಲಾ ಭಾಷೆಗಳು)',
    micStop: 'ಕಳುಹಿಸಿ',
    micCancel: 'ರದ್ದು',
    micListening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ... ಯಾವುದೇ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ',
    micTranscribing: 'ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲಾಗುತ್ತಿದೆ...',
    micDenied: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮೈಕ್ ಅನುಮತಿ ನೀಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    micUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ರೆಕಾರ್ಡಿಂಗ್ ಲಭ್ಯವಿಲ್ಲ.',
    micNoSpeech: 'ಯಾವುದೇ ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೈಕ್ ಒತ್ತಿ ಸ್ಪಷ್ಟವಾಗಿ ಮಾತನಾಡಿ.',
    starterPrompts: [
      '₹1,00,000 ಸಾಲಕ್ಕೆ 18% ಬಡ್ಡಿದರದಲ್ಲಿ 18 ತಿಂಗಳ EMI ಮತ್ತು ಒಟ್ಟು ಬಡ್ಡಿ ಎಷ್ಟು?',
      'CIBIL ಸ್ಕೋರ್ ಇಲ್ಲದ ಸಣ್ಣ ಅಂಗಡಿ ಮಾಲೀಕರು CreditGuard ಅಂಕವನ್ನು ಹೇಗೆ ಹೆಚ್ಚಿಸಬಹುದು?',
      '40% ಕ್ಕಿಂತ ಹೆಚ್ಚು UPI ಆದಾಯ ಕುಸಿದ ಸಾಲಗಾರರಿಗೆ ಸೌಜನ್ಯದ EMI ಮರುಹೊಂದಾಣಿಕೆ ಸಂದೇಶ ಬರೆಯಿರಿ',
      'ತಿಂಗಳಿಗೆ ₹40,000 ಆದಾಯಕ್ಕೆ ಸುರಕ್ಷಿತ EMI ಮಿತಿ ಎಷ್ಟು ಇರಬೇಕು?',
    ],
  },
  ta: {
    openButton: 'AI-இடம் கேளுங்கள்',
    closeButton: 'அரட்டையை மூடு',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'கடன் · EMI · கிரெடிட் ஸ்கோர் · நிதி',
    historyTitle: 'அரட்டை வரலாறு',
    savedConversations: 'சேமிக்கப்பட்ட உரையாடல்கள்',
    savedCountSingle: '1 சேமிக்கப்பட்ட உரையாடல்',
    savedCountPlural: 'சேமிக்கப்பட்ட உரையாடல்கள்',
    back: 'பின்',
    history: 'வரலாறு',
    backToChat: 'அரட்டைக்குத் திரும்பு',
    newChat: 'புதிய அரட்டை',
    newConversation: 'புதிய உரையாடல்',
    startConversation: 'உரையாடலைத் தொடங்கு',
    loadingHistory: 'சேமிக்கப்பட்ட உரையாடல்கள் ஏற்றப்படுகின்றன...',
    noHistoryTitle: 'அரட்டை வரலாறு இன்னும் இல்லை',
    noHistoryBody:
      'கடன், EMI, வட்டி அல்லது எச்சரிக்கைகள் குறித்து நீங்கள் கேட்கும் கேள்விகள் அனைத்தும் இங்கே தானாக சேமிக்கப்படும்.',
    currentBadge: 'தற்போதையது',
    opening: 'திறக்கிறது...',
    welcomeTitle: 'CreditGuard அல்லது நிதி பற்றி கேளுங்கள்',
    welcomeBody:
      'மேலே உங்கள் மொழியைத் தேர்ந்தெடுக்கவும். கடன், EMI வட்டி, கிரெடிட் ஸ்கோர், UPI பணப்புழக்கம் பற்றி எளிய தமிழில் கேளுங்கள்.',
    recentConversations: 'சமீபத்திய உரையாடல்கள்',
    viewAll: 'அனைத்தையும் பார்',
    tryAsking: 'இவற்றைக் கேட்டுப் பாருங்கள்',
    thinking: 'கடன், EMI மற்றும் நிதித் தரவை பகுப்பாய்வு செய்கிறது...',
    placeholder: 'கடன், EMI, வட்டி அல்லது கிரெடிட் ஸ்கோர் பற்றி கேளுங்கள்...',
    copy: 'நகலெடு',
    copied: 'நகலெடுக்கப்பட்டது',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI பதிலளிக்கும் மொழி:',
    micAnyLanguageHint: 'எந்த மொழியிலும் பேசுங்கள்',
    micStart: 'பேசி கேள்வி கேளுங்கள் (அனைத்து மொழிகளும்)',
    micStop: 'அனுப்பு',
    micCancel: 'ரத்து',
    micListening: 'கேட்கிறது... எந்த மொழியிலும் பேசுங்கள்',
    micTranscribing: 'உங்கள் குரலைப் புரிந்துகொள்கிறது...',
    micDenied: 'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. உலாவியில் மைக் அனுமதி வழங்கி மீண்டும் முயற்சிக்கவும்.',
    micUnsupported: 'இந்த உலாவியில் குரல் பதிவு ஆதரிக்கப்படவில்லை.',
    micNoSpeech: 'பேச்சு எதுவும் கேட்கவில்லை. மைக்கை அழுத்தி தெளிவாகப் பேசுங்கள்.',
    starterPrompts: [
      '₹1,00,000 கடனுக்கு 18% வட்டியில் 18 மாத EMI மற்றும் மொத்த வட்டி எவ்வளவு?',
      'CIBIL வரலாறு இல்லாமல் சிறு கடை உரிமையாளர் CreditGuard மதிப்பெண்ணை எப்படி உயர்த்தலாம்?',
      'UPI வருமானம் 40% குறைந்த கடனாளிகளுக்கு EMI சலுகை எவ்வாறு வழங்கலாம்?',
      'மாதம் ₹40,000 வருமானத்திற்கு பாதுகாப்பான EMI வரம்பு எவ்வளவு?',
    ],
  },
  te: {
    openButton: 'AI ని అడగండి',
    closeButton: 'చాట్ మూసివేయి',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'రుణాలు · EMI · క్రెడిట్ స్కోర్ · ఆర్థికం',
    historyTitle: 'చాట్ చరిత్ర',
    savedConversations: 'సేవ్ చేసిన సంభాషణలు',
    savedCountSingle: '1 సేవ్ చేసిన సంభాషణ',
    savedCountPlural: 'సేవ్ చేసిన సంభాషణలు',
    back: 'వెనుకకు',
    history: 'చరిత్ర',
    backToChat: 'చాట్‌కు తిరిగి వెళ్ళండి',
    newChat: 'కొత్త చాట్',
    newConversation: 'కొత్త సంభాషణ',
    startConversation: 'సంభాషణ ప్రారంభించండి',
    loadingHistory: 'పాత సంభాషణలు లోడ్ అవుతున్నాయి...',
    noHistoryTitle: 'ఇంకా చాట్ చరిత్ర లేదు',
    noHistoryBody:
      'రుణాలు, EMI, వడ్డీ లేదా అలర్ట్‌ల గురించి మీరు అడిగే ప్రతి ప్రశ్న ఇక్కడ స్వయంచాలకంగా సేవ్ అవుతుంది.',
    currentBadge: 'ప్రస్తుత',
    opening: 'తెరుస్తోంది...',
    welcomeTitle: 'CreditGuard లేదా ఆర్థిక విషయాలు అడగండి',
    welcomeBody:
      'పైన మీ భాషను ఎంచుకోండి. రుణాలు, EMI వడ్డీ, క్రెడిట్ స్కోర్, UPI క్యాష్-ఫ్లో గురించి సులభమైన తెలుగులో అడగండి.',
    recentConversations: 'ఇటీవలి సంభాషణలు',
    viewAll: 'అన్నీ చూడండి',
    tryAsking: 'ఇవి అడిగి చూడండి',
    thinking: 'రుణాలు, EMI మరియు ఆర్థిక డేటాను విశ్లేషిస్తోంది...',
    placeholder: 'రుణం, EMI, వడ్డీ లేదా క్రెడిట్ స్కోర్ గురించి అడగండి...',
    copy: 'కాపీ',
    copied: 'కాపీ అయింది',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI సమాధాన భాష:',
    micAnyLanguageHint: 'ఏ భాషలోనైనా మాట్లాడండి',
    micStart: 'మాట్లాడి ప్రశ్న అడగండి (అన్ని భాషలు)',
    micStop: 'పంపండి',
    micCancel: 'రద్దు',
    micListening: 'వింటోంది... ఏ భాషలోనైనా మాట్లాడండి',
    micTranscribing: 'మీ మాటలను అర్థం చేసుకుంటోంది...',
    micDenied: 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్‌లో మైక్ అనుమతి ఇచ్చి మళ్లీ ప్రయత్నించండి.',
    micUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ రికార్డింగ్ అందుబాటులో లేదు.',
    micNoSpeech: 'ఏమీ వినిపించలేదు. దయచేసి మైక్ నొక్కి స్పష్టంగా మాట్లాడండి.',
    starterPrompts: [
      '₹1,00,000 రుణానికి 18% వడ్డీతో 18 నెలల EMI మరియు మొత్తం వడ్డీ ఎంత?',
      'CIBIL స్కోర్ లేని చిన్న దుకాణదారు CreditGuard స్కోర్ ఎలా పెంచుకోవచ్చు?',
      'UPI ఆదాయం 40% కంటే ఎక్కువ తగ్గిన వారికి EMI రీషెడ్యూల్ ఎలా సహాయపడుతుంది?',
      'నెలకు ₹40,000 ఆదాయానికి సురక్షితమైన EMI పరిమితి ఎంత?',
    ],
  },
  mr: {
    openButton: 'AI ला विचारा',
    closeButton: 'चॅट बंद करा',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'कर्ज · EMI · क्रेडिट स्कोअर · अर्थसल्ला',
    historyTitle: 'चॅट इतिहास',
    savedConversations: 'जतन केलेले संवाद',
    savedCountSingle: '1 जतन केलेला संवाद',
    savedCountPlural: 'जतन केलेले संवाद',
    back: 'मागे',
    history: 'इतिहास',
    backToChat: 'चॅटवर परत जा',
    newChat: 'नवीन चॅट',
    newConversation: 'नवीन संवाद',
    startConversation: 'संवाद सुरू करा',
    loadingHistory: 'मागील संवाद लोड होत आहेत...',
    noHistoryTitle: 'अजून कोणताही चॅट इतिहास नाही',
    noHistoryBody:
      'कर्ज, EMI, व्याज किंवा अलर्टबद्दलचे तुमचे सर्व प्रश्न येथे आपोआप जतन केले जातात.',
    currentBadge: 'सध्याचे',
    opening: 'उघडत आहे...',
    welcomeTitle: 'CreditGuard किंवा फायनान्सबद्दल विचारा',
    welcomeBody:
      'वर तुमची भाषा निवडा. कर्ज, EMI व्याज, क्रेडिट स्कोअर किंवा UPI रोख प्रवाहाबद्दल सोप्या मराठीत विचारा.',
    recentConversations: 'अलीकडील संवाद',
    viewAll: 'सर्व पहा',
    tryAsking: 'हे प्रश्न विचारून पहा',
    thinking: 'कर्ज, EMI आणि आर्थिक माहितीचे विश्लेषण सुरू आहे...',
    placeholder: 'कर्ज, EMI, व्याज किंवा क्रेडिट स्कोअरबद्दल लिहा...',
    copy: 'कॉपी करा',
    copied: 'कॉपी झाले',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI या भाषेत उत्तर देईल:',
    micAnyLanguageHint: 'कोणत्याही भाषेत बोला',
    micStart: 'बोलून प्रश्न विचारा (सर्व भाषा)',
    micStop: 'पाठवा',
    micCancel: 'रद्द करा',
    micListening: 'ऐकत आहे... कोणत्याही भाषेत बोला',
    micTranscribing: 'तुमचा आवाज समजून घेत आहे...',
    micDenied: 'मायक्रोफोनची परवानगी नाकारली गेली. कृपया ब्राउझरमध्ये माइक परवानगी द्या आणि पुन्हा प्रयत्न करा.',
    micUnsupported: 'या ब्राउझरमध्ये व्हॉइस रेकॉर्डिंग समर्थित नाही.',
    micNoSpeech: 'कोणताही आवाज ऐकू आला नाही. कृपया माइक दाबून स्पष्ट बोला.',
    starterPrompts: [
      '₹1,00,000 कर्जावर 18% व्याजाने 18 महिन्यांचा EMI आणि एकूण व्याज किती होईल?',
      'CIBIL इतिहास नसताना लहान दुकानदार CreditGuard स्कोअर कसा वाढवू शकतो?',
      'UPI उत्पन्न 40% पेक्षा जास्त घटलेल्या कर्जदारांसाठी EMI सवलत कशी द्यावी?',
      '₹40,000 मासिक उत्पन्नासाठी सुरक्षित EMI मर्यादा किती असावी?',
    ],
  },
  bn: {
    openButton: 'AI-কে জিজ্ঞাসা করুন',
    closeButton: 'চ্যাট বন্ধ করুন',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'ঋণ · EMI · ক্রেডিট স্কোর · অর্থনীতি',
    historyTitle: 'চ্যাট ইতিহাস',
    savedConversations: 'সংরক্ষিত কথোপকথন',
    savedCountSingle: '1টি সংরক্ষিত কথোপকথন',
    savedCountPlural: 'সংরক্ষিত কথোপকথন',
    back: 'ফিরে যান',
    history: 'ইতিহাস',
    backToChat: 'চ্যাটে ফিরে যান',
    newChat: 'নতুন চ্যাট',
    newConversation: 'নতুন কথোপকথন',
    startConversation: 'কথোপকথন শুরু করুন',
    loadingHistory: 'আগের কথোপকথন লোড হচ্ছে...',
    noHistoryTitle: 'এখনও কোনো চ্যাট ইতিহাস নেই',
    noHistoryBody:
      'ঋণ, EMI, সুদ বা সতর্কতা নিয়ে আপনার প্রতিটি প্রশ্ন এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়।',
    currentBadge: 'বর্তমান',
    opening: 'খুলছে...',
    welcomeTitle: 'CreditGuard বা অর্থসংক্রান্ত যেকোনো প্রশ্ন করুন',
    welcomeBody:
      'উপরে আপনার পছন্দের ভাষা বেছে নিন। ঋণ, EMI সুদ, ক্রেডিট স্কোর বা UPI নগদ প্রবাহ সম্পর্কে সহজ বাংলায় জিজ্ঞাসা করুন।',
    recentConversations: 'সাম্প্রতিক কথোপকথন',
    viewAll: 'সব দেখুন',
    tryAsking: 'এগুলো জিজ্ঞাসা করে দেখুন',
    thinking: 'ঋণ, EMI এবং আর্থিক তথ্য বিশ্লেষণ করা হচ্ছে...',
    placeholder: 'ঋণ, EMI, সুদ বা ক্রেডিট স্কোর সম্পর্কে লিখুন...',
    copy: 'কপি',
    copied: 'কপি হয়েছে',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI উত্তর দেবে এই ভাষায়:',
    micAnyLanguageHint: 'যেকোনো ভাষায় বলুন',
    micStart: 'কথা বলে প্রশ্ন করুন (সব ভাষা)',
    micStop: 'পাঠান',
    micCancel: 'বাতিল',
    micListening: 'শুনছি... যেকোনো ভাষায় বলুন',
    micTranscribing: 'আপনার কথা বোঝা হচ্ছে...',
    micDenied: 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি। অনুগ্রহ করে ব্রাউজারে মাইক অনুমতি দিয়ে আবার চেষ্টা করুন।',
    micUnsupported: 'এই ব্রাউজারে ভয়েস রেকর্ডিং সমর্থিত নয়।',
    micNoSpeech: 'কোনো কথা শোনা যায়নি। অনুগ্রহ করে মাইকে ক্লিক করে স্পষ্টভাবে বলুন।',
    starterPrompts: [
      '₹1,00,000 ঋণে 18% সুদে 18 মাসের EMI ও মোট সুদ কত হবে?',
      'CIBIL ইতিহাস ছাড়া ছোট দোকানদার কীভাবে CreditGuard স্কোর বাড়াতে পারেন?',
      'যাদের UPI আয় 40%-এর বেশি কমেছে তাদের EMI পুনর্গঠন কীভাবে সাহায্য করে?',
      'মাসে ₹40,000 আয়ের জন্য নিরাপদ EMI সীমা কত হওয়া উচিত?',
    ],
  },
  gu: {
    openButton: 'AI ને પૂછો',
    closeButton: 'ચેટ બંધ કરો',
    assistantTitle: 'CreditGuard AI',
    assistantSubtitle: 'લોન · EMI · ક્રેડિટ સ્કોર · ફાઇનાન્સ',
    historyTitle: 'ચેટ ઇતિહાસ',
    savedConversations: 'સાચવેલી વાતચીતો',
    savedCountSingle: '1 સાચવેલી વાતચીત',
    savedCountPlural: 'સાચવેલી વાતચીતો',
    back: 'પાછા',
    history: 'ઇતિહાસ',
    backToChat: 'ચેટ પર પાછા જાઓ',
    newChat: 'નવી ચેટ',
    newConversation: 'નવી વાતચીત',
    startConversation: 'વાતચીત શરૂ કરો',
    loadingHistory: 'સાચવેલી વાતચીતો લોડ થઈ રહી છે...',
    noHistoryTitle: 'હજુ સુધી કોઈ ચેટ ઇતિહાસ નથી',
    noHistoryBody:
      'લોન, EMI, વ્યાજ અથવા એલર્ટ અંગે તમે પૂછેલા બધા પ્રશ્નો અહીં આપમેળે સાચવાઈ જાય છે.',
    currentBadge: 'હાલનું',
    opening: 'ખૂલી રહ્યું છે...',
    welcomeTitle: 'CreditGuard અથવા ફાઇનાન્સ વિશે પૂછો',
    welcomeBody:
      'ઉપર તમારી ભાષા પસંદ કરો. લોન, EMI વ્યાજ, ક્રેડિટ સ્કોર અથવા UPI કેશ-ફ્લો વિશે સરળ ગુજરાતીમાં પૂછો.',
    recentConversations: 'તાજેતરની વાતચીતો',
    viewAll: 'બધું જુઓ',
    tryAsking: 'આ પ્રશ્નો પૂછી જુઓ',
    thinking: 'લોન, EMI અને નાણાકીય માહિતીનું વિશ્લેષણ થઈ રહ્યું છે...',
    placeholder: 'લોન, EMI, વ્યાજ અથવા ક્રેડિટ સ્કોર વિશે પૂછો...',
    copy: 'કોપી',
    copied: 'કોપી થયું',
    aiLabel: 'CreditGuard AI',
    languageHint: 'AI આ ભાષામાં જવાબ આપશે:',
    micAnyLanguageHint: 'કોઈપણ ભાષામાં બોલો',
    micStart: 'બોલીને પ્રશ્ન પૂછો (બધી ભાષાઓ)',
    micStop: 'મોકલો',
    micCancel: 'રદ કરો',
    micListening: 'સાંભળી રહ્યા છીએ... કોઈપણ ભાષામાં બોલો',
    micTranscribing: 'તમારો અવાજ સમજી રહ્યા છીએ...',
    micDenied: 'માઇક્રોફોનની પરવાનગી નકારી દેવામાં આવી છે. કૃપા કરીને બ્રાઉઝરમાં માઇક પરવાનગી આપીને ફરી પ્રયાસ કરો.',
    micUnsupported: 'આ બ્રાઉઝરમાં વૉઇસ રેકોર્ડિંગ સપોર્ટેડ નથી.',
    micNoSpeech: 'કોઈ અવાજ સંભળાયો નહીં. કૃપા કરીને માઇક દબાવીને સ્પષ્ટ બોલો.',
    starterPrompts: [
      '₹1,00,000 ની લોન પર 18% વ્યાજે 18 મહિનાની EMI અને કુલ વ્યાજ કેટલું થાય?',
      'CIBIL સ્કોર વગર નાના દુકાનદાર CreditGuard સ્કોર કેવી રીતે વધારી શકે?',
      'જેમની UPI આવક 40% થી વધુ ઘટી છે તેમને EMI રાહત કેવી રીતે આપવી?',
      '₹40,000 માસિક આવક માટે સુરક્ષિત EMI મર્યાદા કેટલી હોવી જોઈએ?',
    ],
  },
};

export function isChatLanguageCode(value: unknown): value is ChatLanguageCode {
  return (
    value === 'en' ||
    value === 'hi' ||
    value === 'kn' ||
    value === 'ta' ||
    value === 'te' ||
    value === 'mr' ||
    value === 'bn' ||
    value === 'gu'
  );
}
