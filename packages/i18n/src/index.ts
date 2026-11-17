// Translation catalogues for every supported language. English is the source language;
// `pnpm i18n:check` fails CI if any language is missing a key or has broken ICU syntax.

import enActivities from '../locales/en/activities.json';
import enActivityTypes from '../locales/en/activityTypes.json';
import enAuth from '../locales/en/auth.json';
import enChat from '../locales/en/chat.json';
import enCommon from '../locales/en/common.json';
import enErrors from '../locales/en/errors.json';
import enHome from '../locales/en/home.json';
import enNotifications from '../locales/en/notifications.json';
import enPlans from '../locales/en/plans.json';
import enSettings from '../locales/en/settings.json';
import enTribes from '../locales/en/tribes.json';

import srActivities from '../locales/sr-Latn/activities.json';
import srActivityTypes from '../locales/sr-Latn/activityTypes.json';
import srAuth from '../locales/sr-Latn/auth.json';
import srChat from '../locales/sr-Latn/chat.json';
import srCommon from '../locales/sr-Latn/common.json';
import srErrors from '../locales/sr-Latn/errors.json';
import srHome from '../locales/sr-Latn/home.json';
import srNotifications from '../locales/sr-Latn/notifications.json';
import srPlans from '../locales/sr-Latn/plans.json';
import srSettings from '../locales/sr-Latn/settings.json';
import srTribes from '../locales/sr-Latn/tribes.json';

export const supportedLocales = ['en', 'sr-Latn'] as const;
export type Locale = (typeof supportedLocales)[number];
export const defaultLocale: Locale = 'en';

export const namespaces = [
  'common',
  'auth',
  'home',
  'activities',
  'activityTypes',
  'tribes',
  'chat',
  'settings',
  'errors',
  'notifications',
  'plans',
] as const;
export type Namespace = (typeof namespaces)[number];
export const defaultNamespace: Namespace = 'common';

const en = {
  common: enCommon,
  auth: enAuth,
  home: enHome,
  activities: enActivities,
  activityTypes: enActivityTypes,
  tribes: enTribes,
  chat: enChat,
  settings: enSettings,
  errors: enErrors,
  notifications: enNotifications,
  plans: enPlans,
};

// Serbian must have exactly the same shape as English (enforced by the type below and by CI).
const srLatn: typeof en = {
  common: srCommon,
  auth: srAuth,
  home: srHome,
  activities: srActivities,
  activityTypes: srActivityTypes,
  tribes: srTribes,
  chat: srChat,
  settings: srSettings,
  errors: srErrors,
  notifications: srNotifications,
  plans: srPlans,
};

export const resources = { en, 'sr-Latn': srLatn } as const satisfies Record<Locale, typeof en>;
export type Resources = typeof en;

/** Picks the best supported locale from the device's preferred language tags. */
export function resolveLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const lower = tag.toLowerCase();
    if (lower.startsWith('sr') || lower.startsWith('hr') || lower.startsWith('bs') || lower.startsWith('cnr')) {
      return 'sr-Latn';
    }
    if (lower.startsWith('en')) return 'en';
  }
  return defaultLocale;
}

/**
 * UI schema keys look like "activityTypes.pikado.fields.format.label": the first segment
 * is the namespace. Returns the i18next key "activityTypes:pikado.fields.format.label".
 */
export function schemaKey(key: string): string {
  const [ns, ...rest] = key.split('.');
  return `${ns}:${rest.join('.')}`;
}
