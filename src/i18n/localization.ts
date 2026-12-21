import { useEffect, useState } from "react";

export const LOCALE_STORAGE_KEY = "heapcare.locale";
export const LOCALE_CHANGED_EVENT = "heapcare:locale-changed";
export const DEFAULT_LOCALE = "en-IN" as const;
export const SUPPORTED_LOCALES = ["en-IN", "hi-IN", "mr-IN"] as const;
export type SupportedLocale = typeof SUPPORTED_LOCALES[number];
export type TranslationKey =
  | "language.label" | "language.en-IN" | "language.hi-IN" | "language.mr-IN"
  | "brand.subtitle" | "nav.primary" | "session.signIn" | "session.signOut";

const resources: Record<SupportedLocale, Partial<Record<TranslationKey, string>>> = {
  "en-IN": { "language.label": "Language", "language.en-IN": "English", "language.hi-IN": "Hindi", "language.mr-IN": "Marathi", "brand.subtitle": "HOSPITAL WORKSPACE", "nav.primary": "Primary navigation", "session.signIn": "Sign in", "session.signOut": "Sign out" },
  "hi-IN": { "language.label": "भाषा", "language.en-IN": "अंग्रेज़ी", "language.hi-IN": "हिन्दी", "language.mr-IN": "मराठी", "brand.subtitle": "अस्पताल कार्यक्षेत्र", "nav.primary": "मुख्य नेविगेशन", "session.signIn": "साइन इन", "session.signOut": "साइन आउट" },
  "mr-IN": { "language.label": "भाषा", "language.en-IN": "इंग्रजी", "language.hi-IN": "हिंदी", "language.mr-IN": "मराठी", "brand.subtitle": "रुग्णालय कार्यक्षेत्र", "nav.primary": "मुख्य नेव्हिगेशन", "session.signIn": "साइन इन", "session.signOut": "साइन आउट" }
};

export function isSupportedLocale(value: string | null | undefined): value is SupportedLocale {
  return !!value && SUPPORTED_LOCALES.includes(value as SupportedLocale);
}

export function readLocale(storage: Storage | undefined = typeof window === "undefined" ? undefined : window.localStorage): SupportedLocale {
  try {
    const stored = storage?.getItem(LOCALE_STORAGE_KEY);
    return isSupportedLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch { return DEFAULT_LOCALE; }
}

export function setLocale(locale: SupportedLocale, storage: Storage | undefined = typeof window === "undefined" ? undefined : window.localStorage): void {
  try { storage?.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* enhancement only */ }
  if (typeof document !== "undefined") document.documentElement.lang = locale;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LOCALE_CHANGED_EVENT));
}

export function translate(locale: SupportedLocale, key: TranslationKey): string {
  return resources[locale][key] ?? resources[DEFAULT_LOCALE][key] ?? key;
}

export function initializeLocale(): SupportedLocale {
  const locale = readLocale();
  if (typeof document !== "undefined") document.documentElement.lang = locale;
  return locale;
}

export function useLocale(): [SupportedLocale, (locale: SupportedLocale) => void] {
  const [locale, updateLocale] = useState<SupportedLocale>(() => initializeLocale());
  useEffect(() => setLocale(locale), [locale]);
  useEffect(() => {
    const sync = () => updateLocale(readLocale());
    window.addEventListener(LOCALE_CHANGED_EVENT, sync);
    return () => window.removeEventListener(LOCALE_CHANGED_EVENT, sync);
  }, []);
  return [locale, updateLocale];
}
