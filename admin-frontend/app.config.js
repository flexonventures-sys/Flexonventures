// Expo reads app.json first and hands it here. The default is untouched: `web.output` stays `static` (the export
// nginx serves). `FLEXON_WEB_OUTPUT=single` (set only by scripts/build-artifact.mjs) makes a single-page export for
// the review artifact (D-27) with no lazy route chunks (the artifact frame cannot fetch a file), which the artifact
// build then turns into one self-contained index.html.
const single = (config) => ({
  ...config,
  web: { ...config.web, output: 'single' },
  plugins: (config.plugins ?? []).map((plugin) =>
    plugin === 'expo-router' || (Array.isArray(plugin) && plugin[0] === 'expo-router')
      ? ['expo-router', { ...(Array.isArray(plugin) ? plugin[1] : {}), asyncRoutes: false }]
      : plugin,
  ),
});

module.exports = ({ config }) =>
  process.env.FLEXON_WEB_OUTPUT === 'single' ? single(config) : config;
