import type { TourStep } from "./tour";

/** Home page tour. Targets are data-tour="..." attributes in src/app/page.tsx and its components. */
export const HOME_STEPS: readonly TourStep[] = [
  {
    target: "h-totals",
    title: { hi: "समूह का हिसाब", en: "Group totals" },
    hi: "यहाँ सदस्य, कुल बचत और बाकी लोन दिखते हैं।",
    en: "Members, total savings and loans still out.",
  },
  {
    target: "h-start",
    title: { hi: "मीटिंग शुरू करें", en: "Start meeting" },
    hi: "हर हफ़्ते यहीं से मीटिंग खोलिए। फिर हर सदस्य की एंट्री बोलिए।",
    en: "Open each week's meeting here, then speak each member's entry.",
  },
  {
    target: "h-voice",
    title: { hi: "बोलकर खोलिए", en: "Ask by voice" },
    hi: "माइक दबाकर बोलिए, जैसे: सुनीता की पासबुक। ऐप वही पेज खोल देगा।",
    en: "Tap the mic and say, for example, 'Sunita passbook'. The app opens it.",
  },
  {
    target: "h-tiles",
    title: { hi: "बाकी सब यहाँ", en: "Everything else" },
    hi: "पासबुक, रजिस्टर, स्कोर, लोन, समूह और सीआरपी व्यू: हर एक, एक टैप में।",
    en: "Passbooks, register, score, loans, group and the CRP view: one tap each.",
  },
  {
    target: "lang",
    title: { hi: "भाषा", en: "Language" },
    hi: "हिंदी या English चुनिए। पूरी स्क्रीन बदल जाएगी।",
    en: "Pick हिंदी or English. The whole screen switches.",
  },
  {
    target: "h-engine",
    title: { hi: "आवाज़ इंजन", en: "Voice engine" },
    hi: "यह बताता है कौन सुन और बोल रहा है: फ़ोन का ब्राउज़र या Sarvam।",
    en: "Shows what listens and speaks: the phone's browser (free) or Sarvam.",
  },
  {
    target: "h-reset",
    title: { hi: "डेमो रीसेट", en: "Reset demo" },
    hi: "कुछ गड़बड़ हो जाए तो यहाँ से नमूना समूह वापस लाइए।",
    en: "Made a mess? Bring the sample group back from here.",
  },
  {
    target: "h-help",
    title: { hi: "फिर से देखें", en: "See it again" },
    hi: "यह सब फिर देखना हो तो 'कैसे चलाएँ?' दबाइए।",
    en: "Tap 'How it works' to see this again.",
  },
];

/** Meeting screen tour, shown on the first open. Targets live in src/components/meeting/MeetingScreen.tsx. */
export const MEETING_STEPS: readonly TourStep[] = [
  {
    target: "m-member",
    title: { hi: "अभी किसकी बारी", en: "Whose turn" },
    hi: "यह अभी वाली सदस्य है, उसकी बचत और बाकी लोन के साथ।",
    en: "The member whose turn it is, with her savings and loan left.",
  },
  {
    target: "m-mic",
    title: { hi: "माइक", en: "The mic" },
    hi: "माइक दबाइए और बोलिए: सौ बचत, पाँच सौ किस्त।",
    en: "Tap the mic and say: 100 savings, 500 instalment.",
  },
  {
    target: "m-type",
    title: { hi: "टाइप या कीपैड", en: "Type or keypad" },
    hi: "आवाज़ न चले तो यहाँ टाइप कीजिए या नंबर कीपैड खोलिए।",
    en: "If voice does not work, type here or open the number keypad.",
  },
  {
    target: "m-readback",
    title: { hi: "पढ़कर सुनाना", en: "Read-back" },
    hi: "ऐप एंट्री सदस्य की अपनी भाषा में पढ़कर सुनाता है। वह 'हाँ' बोले तो एंट्री सेव।",
    en: "She hears it back in her own language and says 'haan' to save.",
  },
  {
    target: "m-roll",
    title: { hi: "सभी सदस्य", en: "All members" },
    hi: "नाम दबाकर किसी की भी बारी खोलिए। छोटा निशान उसकी भाषा बताता है।",
    en: "Tap a name to go to her turn. The small tag shows her language.",
  },
  {
    target: "m-summary",
    title: { hi: "कुल हिसाब", en: "Summary" },
    hi: "मीटिंग यहीं बंद कीजिए। तभी सबकी बचत और लोन पक्के होंगे।",
    en: "Close the meeting here to make balances final.",
  },
];

export const TOURS = { home: HOME_STEPS, meeting: MEETING_STEPS } as const;
export type TourName = keyof typeof TOURS;
