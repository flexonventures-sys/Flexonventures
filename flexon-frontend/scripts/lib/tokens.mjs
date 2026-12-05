// Loads src/theme/tokens.ts (TypeScript) from plain Node scripts.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// fileURLToPath, not a string replace: file:///C:/... must become C:\... on Windows.
const jiti = require('jiti')(fileURLToPath(import.meta.url));

/** @type {typeof import('../../src/theme/tokens')} */
export const tokens = jiti('../../src/theme/tokens.ts');
