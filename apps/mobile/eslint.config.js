// Flat ESLint config: Expo's rules plus a hard ban on hardcoded UI text.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const i18next = require('eslint-plugin-i18next');

module.exports = defineConfig([
  expoConfig,
  {
    // eslint-plugin-react's 'detect' mode calls context.getFilename(), which ESLint 10 removed.
    // Pin the version to the installed React so detection never runs.
    settings: { react: { version: require('react/package.json').version } },
  },
  {
    ignores: ['dist/*', '.expo/*', 'web-build/*', 'babel.config.js', 'metro.config.js', 'tailwind.config.js'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { i18next },
    rules: {
      // Every user-facing string must come from the i18n catalogues.
      'i18next/no-literal-string': ['error', { mode: 'jsx-text-only' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
]);
