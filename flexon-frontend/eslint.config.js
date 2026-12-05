// https://docs.expo.dev/guides/using-eslint/
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores([
    'dist/**',
    'node_modules/**',
    '.expo/**',
    'test-results/**',
    'playwright-report/**',
    // Read-only source material and its tooling, owned by other work streams.
    'reference/**',
    'scripts/reference/**', 'e2e/tmp/**', 'dist-*/**', 'docs/**',
    'expo-env.d.ts',
    'nativewind-env.d.ts',
  ]),
  expoConfig,
  {
    // House rules: nothing unused, no `any`, no stray console output.
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
    },
  },
  {
    // Node scripts and config files.
    files: ['scripts/**/*.mjs', '*.config.js', '*.config.ts'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
      },
    },
    rules: { 'no-console': 'off' },
  },
  {
    // The service worker source: `CONFIG` is prepended by postexport-pwa.mjs.
    files: ['scripts/lib/sw-template.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        CONFIG: 'readonly',
        self: 'readonly',
        caches: 'readonly',
        fetch: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
  {
    // Playwright fixtures call a parameter named `use`; it is not a React hook.
    files: ['e2e/**/*.ts'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
]);
