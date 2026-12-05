// Metro resolves zod's `../locales/index.js` here (metro.config.js): `z.locales` keeps only English, the one locale
// the web app configures (zod's default), instead of all 50 (about 290 KB of minified JavaScript). Nothing in src
// reads `z.locales`; to offer another language, export it here too.
export { default as en } from '../../node_modules/zod/v4/locales/en.js';
