import { setLocale, SUPPORTED_LOCALES, translate, type SupportedLocale, useLocale } from "./localization";

export function LocaleSelector() {
  const [locale, updateLocale] = useLocale();
  return <div className="locale-selector">
    <label htmlFor="locale-select">{translate(locale, "language.label")}</label>
    <select id="locale-select" value={locale} onChange={event => {
      const next = event.target.value as SupportedLocale;
      if (SUPPORTED_LOCALES.includes(next)) { setLocale(next); updateLocale(next); }
    }}>
      {SUPPORTED_LOCALES.map(option => <option key={option} value={option}>{translate(locale, `language.${option}` as const)}</option>)}
    </select>
  </div>;
}
