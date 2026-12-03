const path = require('node:path');

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Keep Metro out of folders that are not source: the built export, test output
// and the read-only reference material. Nothing in the bundle may come from them.
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ignored = ['dist', 'test-results', 'playwright-report', 'reference', 'docs'].map(
  (folder) => new RegExp(`^${escape(path.join(__dirname, folder))}${escape(path.sep)}.*`),
);
const existing = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existing) ? existing : [existing]),
  ...ignored,
].filter(Boolean);

// zod's namespace exports pull in every error-message locale; the web app only uses English (zod's default).
const zodLocales = path.join(__dirname, 'scripts', 'metro', 'zod-locales-en.js');
const zodInternals = new RegExp(`${escape(path.join('node_modules', 'zod', 'v4'))}${escape(path.sep)}(classic|core)${escape(path.sep)}`);
// Web: the web app's own imports of react-native-reanimated go to a slim entry (scripts/metro/reanimated-web.js).
const reanimatedWeb = path.join(__dirname, 'scripts', 'metro', 'reanimated-web.js');
const ownCode = new RegExp(`^${escape(__dirname)}${escape(path.sep)}(src|app)${escape(path.sep)}`);
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '../locales/index.js' && zodInternals.test(context.originModulePath)) {
    return { type: 'sourceFile', filePath: zodLocales };
  }
  if (platform === 'web' && moduleName === 'react-native-reanimated' && ownCode.test(context.originModulePath)) {
    return { type: 'sourceFile', filePath: reanimatedWeb };
  }
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
