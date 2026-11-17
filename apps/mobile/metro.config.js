// Expo detects the pnpm monorepo automatically (watch folders and node_modules paths).
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withSentry(withNativeWind(config, { input: './src/global.css' }));

function withSentry(metroConfig) {
  try {
    const { withSentryConfig } = require('@sentry/react-native/metro');
    return withSentryConfig(metroConfig);
  } catch {
    return metroConfig;
  }
}
