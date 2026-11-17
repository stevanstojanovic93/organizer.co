import type { ConfigContext, ExpoConfig } from 'expo/config';

// One codebase, four environments. APP_ENV is set by EAS build profiles (eas.json) and
// by the GitHub Actions pipelines; each environment gets its own app id so all of them
// can be installed side by side.
type AppEnv = 'local' | 'dev' | 'stg' | 'prod';
const APP_ENV = (process.env.EXPO_PUBLIC_APP_ENV ?? 'local') as AppEnv;

const suffix: Record<AppEnv, string> = { local: '.local', dev: '.dev', stg: '.stg', prod: '' };
const nameSuffix: Record<AppEnv, string> = { local: ' (Local)', dev: ' (Dev)', stg: ' (Staging)', prod: '' };

const BRAND_ANTHRACITE = '#2B2D2F';
const BRAND_BEIGE = '#E8DFD0';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `Organizer.co${nameSuffix[APP_ENV]}`,
  slug: 'organizer-co',
  scheme: 'organizer',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'appVersion' },
  updates: process.env.EAS_PROJECT_ID ? { url: `https://u.expo.dev/${process.env.EAS_PROJECT_ID}` } : undefined,
  ios: {
    bundleIdentifier: `co.organizer.app${suffix[APP_ENV]}`,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: `co.organizer.app${suffix[APP_ENV]}`,
    adaptiveIcon: { backgroundColor: BRAND_ANTHRACITE },
    // Sensitive screens can opt out of screenshots per org later; allow backups off.
    allowBackup: false,
  },
  web: {
    // Single-page app: language and theme come from the device, so pages are not
    // pre-rendered in one language at build time.
    output: 'single',
    bundler: 'metro',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    'expo-secure-store',
    ['expo-notifications', { color: BRAND_ANTHRACITE }],
    [
      'expo-splash-screen',
      {
        backgroundColor: BRAND_BEIGE,
        dark: { backgroundColor: BRAND_ANTHRACITE },
      },
    ],
    [
      '@sentry/react-native/expo',
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    appEnv: APP_ENV,
    eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
  },
});
