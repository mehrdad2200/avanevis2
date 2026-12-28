// From tinyasr by dkaraush (https://github.com/dkaraush/tinyasr), GPL-3.0-or-later. Split into its own file for Avanevis.
const MODELS = [
  { file: "en-ru-uk.tzf", name: "English, Russian, Ukrainian", langs: ["en", "ru", "uk"], mb: 33.4 },
  { file: "en-es-it-pt.tzf", name: "Spanish, Italian, Portuguese", langs: ["es", "it", "pt"], mb: 32.2 },
  { file: "uz.tzf", name: "Uzbek", langs: ["uz-Latn", "uz-Latin-Russian", "uz-Cyrl"], mb: 34.2 },
  // Persian v2 (TZF7, tinyasr 9: Zapformer c6 NO LSTM, ZWNJ-preserving + colloquial Neyshekar + native English code-switching)
  { file: "fa.tzf", name: "Persian", langs: ["fa"], mb: 35.8 },
  { file: "en-km.tzf", name: "Khmer", langs: ["km"], mb: 30.1 },
  // Arabic (TZF7, tinyasr 7: per-dialect decoder + ultra-soft VAD thresholds 0.10 / 0.06); English / French words inside
  { file: "ar.tzf", name: "Arabic (standard + 11 dialects)", langs: ["ar", "ar-EG", "ar-Levantine", "ar-Gulf", "ar-IQ", "ar-MA", "ar-DZ", "ar-TN", "ar-LY", "ar-SD", "ar-YE", "ar-MR"], mb: 31.3 },
  // Indonesian + Malay (TZF4: the code also sets the decoder, so each is written its own way: karena / kerana); English words inside kept
  { file: "id-ms.tzf", name: "Indonesian, Malay", langs: ["id", "ms"], mb: 31.3 },
  // French + German (TZF5, tinyasr 5: no English block, so each language keeps to its own pieces); English words and brands inside kept
  { file: "fr-de.tzf", name: "French, German", langs: ["fr", "de"], mb: 32.3 },
  // Chinese (TZF6, tinyasr 6: one timed unit per character, its own sentence ends 。？！): Simplified (zh-Hans) and Traditional
  // (zh-Hant) from the same audio, the words as said; English words inside kept
  { file: "zh.tzf", name: "Chinese (Simplified, Traditional)", langs: ["zh-Hans", "zh-Hant"], mb: 37.2 },
  // Turkish + Azerbaijani (TZF4: per-language decoder, so each keeps its own orthography and conventions); English words inside kept
  { file: "tr-az.tzf", name: "Turkish, Azerbaijani", langs: ["tr", "az"], mb: 31.3 },
  // Hindi + Marathi + Urdu (TZF6: 5 codes — hi/mr with inline English & ".", hi-Deva/mr-Deva pure Devanagari with "।", ur Nastaliq with "۔" & inline English)
  { file: "hi-mr-ur.tzf", name: "Hindi, Marathi, Urdu", langs: ["hi", "hi-Deva", "mr", "mr-Deva", "ur"], mb: 31.8 },
  // Polish + Czech + Slovak (TZF6: strict per-language diacritic isolation via own.json + Central European quotes/ITN + inline English tech/brands)
  { file: "pl-cs-sk.tzf", name: "Polish, Czech, Slovak", langs: ["pl", "cs", "sk"], mb: 31.8 },
  // South Slavic (TZF7, tinyasr 9: Zapformer c6 NO LSTM, strict per-code script/diacritic isolation + dual-script Serbian Cyrillic/Latin)
  { file: "bg-sr-hr-bs-sl-mk.tzf", name: "Bulgarian, Serbian, Croatian, Bosnian, Slovenian, Macedonian", langs: ["bg", "sr", "sr_latn", "hr", "bs", "sl", "mk"], mb: 35.8 },
  // Korean (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Hangul + inline English tech/brands + ITN)
  { file: "ko.tzf", name: "Korean", langs: ["ko"], mb: 36.0 },
  // Vietnamese (TZF7, tinyasr 9: Zapformer c6 NO LSTM, full diacritics + native English code-switching + ITN)
  { file: "vi.tzf", name: "Vietnamese", langs: ["vi"], mb: 35.1 },
  // Germanic (TZF7, tinyasr 9: Zapformer c6 NO LSTM, dual Norwegian Bokmål/Nynorsk + strict diacritic isolation + native English CS)
  { file: "nl-sv-no-da-is-af.tzf", name: "Dutch, Swedish, Norwegian, Danish, Icelandic, Afrikaans", langs: ["nl", "sv", "no-Bokmål", "no-Nynorsk", "da", "is", "af"], mb: 36.5 },
  // Japanese (TZF7, tinyasr 9: Zapformer c6 NO LSTM, 3 writing systems: Standard, Pure Hiragana, Pure Katakana + native English CS)
  { file: "ja.tzf", name: "Japanese (Standard, Hiragana, Katakana)", langs: ["ja", "ja-Hira", "ja-Kana"], mb: 37.0 },
  // Hebrew (TZF7, tinyasr 9: Zapformer c6 NO LSTM, unvocalized Modern Hebrew + native English CS + ITN)
  { file: "he.tzf", name: "Hebrew", langs: ["he"], mb: 36.1 },
  // Kazakh + Kyrgyz (TZF7, tinyasr 9: Zapformer c6 NO LSTM, strict Cyrillic isolation + native Russian & English code-switching)
  { file: "kk-ky.tzf", name: "Kazakh, Kyrgyz", langs: ["kk", "ky"], mb: 36.0 },
  // Thai + Lao (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Thai & Lao scripts + native English code-switching)
  { file: "th-lo.tzf", name: "Thai, Lao", langs: ["th", "lo"], mb: 35.1 },
  // Burmese (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Myanmar script + native English code-switching)
  { file: "my.tzf", name: "Burmese", langs: ["my"], mb: 34.2 },
  // East Indic + Sinhala (TZF7, tinyasr 9: Zapformer c6 NO LSTM, 6 scripts: Gujarati, Bengali, Gurmukhi, Sinhala, Odia, Assamese + native English CS)
  { file: "gu-bn-pa-si-or-as.tzf", name: "Gujarati, Bengali, Punjabi, Sinhala, Odia, Assamese", langs: ["gu", "bn", "pa", "si", "or", "as"], mb: 36.5 },
  // Dravidian (TZF7, tinyasr 9: Zapformer c6 NO LSTM, 4 scripts: Tamil, Telugu, Kannada, Malayalam + native English CS)
  { file: "ta-te-kn-ml.tzf", name: "Tamil, Telugu, Kannada, Malayalam", langs: ["ta", "te", "kn", "ml"], mb: 37.0 },
  // Uralic (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Hungarian, Finnish, Estonian + native English CS)
  { file: "hu-fi-et.tzf", name: "Hungarian, Finnish, Estonian", langs: ["hu", "fi", "et"], mb: 36.2 },
  // Romanian + Albanian (TZF7, tinyasr 9: Zapformer c6 NO LSTM, strict per-language blocks + native English CS)
  { file: "ro-sq.tzf", name: "Romanian, Albanian", langs: ["ro", "sq"], mb: 35.1 },
  // Greek (TZF7, tinyasr 9: Zapformer c6 NO LSTM, full monotonic Greek + final sigma + native English CS)
  { file: "el.tzf", name: "Greek", langs: ["el"], mb: 34.2 },
  // Georgian + Armenian (TZF7, tinyasr 9: Zapformer c6 NO LSTM, strict per-language blocks + GigaAM-Multi-v2 labels + native English CS)
  { file: "ka-hy.tzf", name: "Georgian, Armenian", langs: ["ka", "hy"], mb: 35.1 },
  // Cantonese (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Traditional HK Cantonese + colloquial + formal + native English CS)
  { file: "yue.tzf", name: "Cantonese", langs: ["yue"], mb: 37.9 },
  // Baltic (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Lithuanian + Latvian + native English CS)
  { file: "lt-lv.tzf", name: "Lithuanian, Latvian", langs: ["lt", "lv"], mb: 35.1 },
  // Kurdish (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Kurmanji Hawar Latin + Sorani Arabic + native English CS)
  { file: "ku.tzf", name: "Kurdish (Kurmanji, Sorani)", langs: ["ku-Kurmanji", "ku-Sorani"], mb: 35.1 },
  // Tatar + Bashkir (TZF7, tinyasr 9: Zapformer c6 NO LSTM, strict Cyrillic isolation + GigaAM-Multi-v2 labels + Russian & English CS)
  { file: "tt-ba.tzf", name: "Tatar, Bashkir", langs: ["tt", "ba"], mb: 36.0 },
  // Mongolian (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Cyrillic ө/ү + English & Russian CS)
  { file: "mn.tzf", name: "Mongolian", langs: ["mn"], mb: 35.0 },
  // Tajik (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Cyrillic ғ/ӣ/қ/ӯ/ҳ/ҷ + Russian & English CS)
  { file: "tg.tzf", name: "Tajik", langs: ["tg"], mb: 35.0 },
  // Turkmen (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Latin ä/ç/ž/ň/ö/ş/ü/ý + Russian & English CS)
  { file: "tk.tzf", name: "Turkmen", langs: ["tk"], mb: 35.0 },
  // Amharic (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Ge'ez fidel + Ethiopic punctuation + native English CS)
  { file: "am.tzf", name: "Amharic", langs: ["am"], mb: 35.0 },
  // Belarusian (TZF7, tinyasr 9: Zapformer c6 NO LSTM, Cyrillic ў/і/ё + Russian & English CS)
  { file: "be.tzf", name: "Belarusian", langs: ["be"], mb: 35.1 },
  // Bengali (TZF7, tinyasr 9: Zapformer c6 NO LSTM, dedicated 3.3k h SraVaani+OmiKhan+Gemma4 + native English CS)
  { file: "bn.tzf", name: "Bengali", langs: ["bn"], mb: 34.2 },
];
const NAMES = { en: "English", ru: "Русский", uk: "Українська", es: "Español", it: "Italiano", pt: "Português", uz: "Oʻzbekcha", fa: "فارسی", km: "ខ្មែរ", ar: "العربية", id: "Bahasa Indonesia", ms: "Bahasa Melayu", fr: "Français", de: "Deutsch", zh: "中文", tr: "Türkçe", az: "Azərbaycan dili", hi: "हिन्दी", mr: "मराठी", ur: "اردو", pl: "Polski", cs: "Čeština", sk: "Slovenčina", bg: "Български", sr: "Српски", sr_latn: "Srpski (Latinica)", hr: "Hrvatski", bs: "Bosanski", sl: "Slovenščina", mk: "Македонски", gu: "ગુજરાતી", bn: "বাংলা", pa: "ਪੰਜਾਬੀ", si: "සිංහල", or: "ଓଡ଼ିଆ", as: "অসমীয়া", ta: "தமிழ்", te: "తెలుగు", kn: "ಕನ್ನಡ", ml: "മലയാളം", hu: "Magyar", fi: "Suomi", et: "Eesti", ro: "Română", sq: "Shqip", el: "Ελληνικά", ka: "ქართული", hy: "Հայերեն", yue: "廣東話", lt: "Lietuvių", lv: "Latviešu", ku: "Kurdî", kmr: "Kurmancî", ckb: "کوردیی ناوەندی", tt: "Татарча", ba: "Башҡортса", mn: "Монгол", tg: "Тоҷикӣ", tk: "Türkmençe", am: "አማርኛ", be: "Беларуская" };
const MODEL_OF = { en: 0, ru: 0, uk: 0, es: 1, it: 1, pt: 1, uz: 2, fa: 3, km: 4, id: MODELS.findIndex(m => m.file === "id-ms.tzf"), ms: MODELS.findIndex(m => m.file === "id-ms.tzf"),
  fr: MODELS.findIndex(m => m.file === "fr-de.tzf"), de: MODELS.findIndex(m => m.file === "fr-de.tzf"),
  zh: MODELS.findIndex(m => m.file === "zh.tzf"),
  tr: MODELS.findIndex(m => m.file === "tr-az.tzf"), az: MODELS.findIndex(m => m.file === "tr-az.tzf"),
  hi: MODELS.findIndex(m => m.file === "hi-mr-ur.tzf"), mr: MODELS.findIndex(m => m.file === "hi-mr-ur.tzf"), ur: MODELS.findIndex(m => m.file === "hi-mr-ur.tzf"),
  pl: MODELS.findIndex(m => m.file === "pl-cs-sk.tzf"), cs: MODELS.findIndex(m => m.file === "pl-cs-sk.tzf"), sk: MODELS.findIndex(m => m.file === "pl-cs-sk.tzf"),
  bg: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"), sr: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"), hr: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"),
  bs: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"), sl: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"), mk: MODELS.findIndex(m => m.file === "bg-sr-hr-bs-sl-mk.tzf"),
  ko: MODELS.findIndex(m => m.file === "ko.tzf"), vi: MODELS.findIndex(m => m.file === "vi.tzf"),
  nl: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"), sv: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"),
  no: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"), nn: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"),
  da: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"), is: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"),
  af: MODELS.findIndex(m => m.file === "nl-sv-no-da-is-af.tzf"),
  ja: MODELS.findIndex(m => m.file === "ja.tzf"),
  he: MODELS.findIndex(m => m.file === "he.tzf"),
  kk: MODELS.findIndex(m => m.file === "kk-ky.tzf"), ky: MODELS.findIndex(m => m.file === "kk-ky.tzf"),
  gu: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"), bn: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"),
  pa: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"), si: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"),
  or: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"), as: MODELS.findIndex(m => m.file === "gu-bn-pa-si-or-as.tzf"),
  ta: MODELS.findIndex(m => m.file === "ta-te-kn-ml.tzf"), te: MODELS.findIndex(m => m.file === "ta-te-kn-ml.tzf"),
  kn: MODELS.findIndex(m => m.file === "ta-te-kn-ml.tzf"), ml: MODELS.findIndex(m => m.file === "ta-te-kn-ml.tzf"),
  hu: MODELS.findIndex(m => m.file === "hu-fi-et.tzf"), fi: MODELS.findIndex(m => m.file === "hu-fi-et.tzf"),
  et: MODELS.findIndex(m => m.file === "hu-fi-et.tzf"),
  ro: MODELS.findIndex(m => m.file === "ro-sq.tzf"), sq: MODELS.findIndex(m => m.file === "ro-sq.tzf"),
  el: MODELS.findIndex(m => m.file === "el.tzf"),
  ka: MODELS.findIndex(m => m.file === "ka-hy.tzf"), hy: MODELS.findIndex(m => m.file === "ka-hy.tzf"),
  lt: MODELS.findIndex(m => m.file === "lt-lv.tzf"), lv: MODELS.findIndex(m => m.file === "lt-lv.tzf"),
  kmr: MODELS.findIndex(m => m.file === "ku.tzf"), ckb: MODELS.findIndex(m => m.file === "ku.tzf"), ku: MODELS.findIndex(m => m.file === "ku.tzf"),
  tt: MODELS.findIndex(m => m.file === "tt-ba.tzf"), ba: MODELS.findIndex(m => m.file === "tt-ba.tzf"),
  mn: MODELS.findIndex(m => m.file === "mn.tzf"),
  tg: MODELS.findIndex(m => m.file === "tg.tzf"),
  tk: MODELS.findIndex(m => m.file === "tk.tzf") };
const CODES = { nn: "no-Nynorsk", kmr: "ku-Kurmanji", ckb: "ku-Sorani" };
