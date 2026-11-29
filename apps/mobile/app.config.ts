import type { ConfigContext, ExpoConfig } from 'expo/config';

// One codebase, four environments. APP_ENV is set by EAS build profiles (eas.json) and
// by the GitHub Actions pipelines; each environment gets its own app id so all of them
// can be installed side by side.
type AppEnv = 'local' | 'dev' | 'stg' | 'prod';
const APP_ENV = (process.env.EXPO_PUBLIC_APP_ENV ?? 'local') as AppEnv;

const suffix: Record<AppEnv, string> = { local: '.local', dev: '.dev', stg: '.stg', prod: '' };
const nameSuffix: Record<AppEnv, string> = { local: ' (Local)', dev: ' (Dev)', stg: ' (Staging)', prod: '' };

// Expo (EAS) project in the organizerco organization. Not a secret; the env var can override it.
const EAS_OWNER = 'organizerco';
// `||`, not `??`: CI passes an empty string when the GitHub variable is unset.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || '4362e85d-af07-4b24-89ae-bf0f3b073263';

const BRAND_ANTHRACITE = '#2B2D2F';
const BRAND_BEIGE = '#E8DFD0';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `Organizer.co${nameSuffix[APP_ENV]}`,
  slug: 'organizer-co',
  owner: EAS_OWNER,
  scheme: 'organizer',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/branding/app-icon-ios-1024.png',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'fingerprint' },
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  ios: {
    bundleIdentifier: `co.organizer.app${suffix[APP_ENV]}`,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: `co.organizer.app${suffix[APP_ENV]}`,
    googleServicesFile: process.env.GOOGLE_SERVICES_FILE,
    icon: './assets/branding/app-icon-android-512.png',
    adaptiveIcon: {
      foregroundImage: './assets/branding/android-adaptive-foreground-432.png',
      backgroundColor: BRAND_BEIGE,
    },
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
    ['expo-image-picker', { cameraPermission: false, microphonePermission: false }],
    ['expo-notifications', { color: BRAND_ANTHRACITE, defaultChannel: 'default' }],
    [
      'expo-splash-screen',
      {
        image: './assets/branding/splash-blank.png',
        imageWidth: 64,
        backgroundColor: '#FFFFFF',
        dark: {
          image: './assets/branding/splash-blank.png',
          backgroundColor: BRAND_ANTHRACITE,
        },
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
    eas: { projectId: EAS_PROJECT_ID },
  },
});
