/* eslint-disable import/no-named-as-default-member -- i18next's documented default-instance API */
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';

import { preferences } from './preferences';
import { defaultNamespace, namespaces, resolveLocale, resources, supportedLocales, type Locale } from '@organizer/i18n';

const LOCALE_KEY = 'organizer.locale';

function initialLocale(): Locale {
  const saved = preferences.get(LOCALE_KEY) as Locale | null;
  if (saved && (supportedLocales as readonly string[]).includes(saved)) return saved;
  return resolveLocale(getLocales().map((l) => l.languageTag));
}

void i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources,
    lng: initialLocale(),
    fallbackLng: 'en',
    supportedLngs: [...supportedLocales],
    ns: [...namespaces],
    defaultNS: defaultNamespace,
    // Missing keys must never silently show raw text: CI checks completeness, and in
    // development a missing key is logged loudly.
    saveMissing: __DEV__,
    missingKeyHandler: (lngs, ns, key) => {
      if (__DEV__) console.warn(`[i18n] missing key ${ns}:${key} for ${lngs.join(',')}`);
    },
    interpolation: { escapeValue: false },
    returnNull: false,
  });

export async function setLocale(locale: Locale) {
  preferences.set(LOCALE_KEY, locale);
  await i18n.changeLanguage(locale);
}

export default i18n;
