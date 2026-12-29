// Turkish and English texts. build.py takes them from the strings.xml files of the Android app.

/** The counterpart of ui/settings/AppLanguage.kt. "system" follows the language of the phone. */
export const LANGUAGE_CHOICES = [
  { id: "system", label: "language_system" },
  { id: "tr", label: "language_turkish" },
  { id: "en", label: "language_english" },
];

/** The first language in `preferred`, like ["de-DE", "en-US"], that the site has, unless one was chosen. */
export function languageToShow(choice, preferred) {
  const isShown = (language) => language === "tr" || language === "en";
  if (isShown(choice)) return choice;
  return preferred.map((it) => it.split("-")[0].toLowerCase()).find(isShown) ?? "tr";
}

/** Fills in Android's placeholders: %1$s, %2$d and %% for a percent sign. */
const fill = (text, values) => text.replace(/%(?:(\d+)\$[ds]|%)/g, (_, number) => (number ? String(values[number - 1]) : "%"));

/** The texts of one language. `strings` has them by language and name, and by quantity for amounts. */
export function createTexts(strings, language) {
  const texts = strings[language];
  const quantity = new Intl.PluralRules(language);
  return {
    language,
    t: (name, ...values) => fill(texts[name], values),
    /** `values` are all the values of the text, if `count` isn't the only one. */
    plural: (name, count, ...values) => fill(texts[name][quantity.select(count)] ?? texts[name].other, values.length ? values : [count]),
    /** Rounds like Android: 4.35 is 4.4 there, but (4.35).toFixed(1) is 4.3 because it is stored as 4.3499999999999996. */
    formatScore(score) {
      const rounded = (Math.round(Number(`${score}e1`)) / 10).toFixed(1);
      return language === "tr" ? rounded.replace(".", ",") : rounded;
    },
  };
}
