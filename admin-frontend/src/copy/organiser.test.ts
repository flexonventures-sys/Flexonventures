/**
 * The organiser views' strings carry no developer text: no decision codes such as "(C-17)" and no talk of
 * the API (design critique, global copy item).
 */
import fs from 'node:fs';
import path from 'node:path';

const FILES = ['organiser-create.ts', 'organiser-ops.ts', 'organiser-run.ts'];
/** The quoted strings of a source file (single quotes, double quotes and template literals). */
const stringsOf = (source: string): string[] => source.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) ?? [];

describe.each(FILES)('%s', (file) => {
  const source = fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const strings = stringsOf(source);

  it('has strings to check', () => {
    expect(strings.length).toBeGreaterThan(50);
  });

  it('names no decision code', () => {
    expect(strings.filter((s) => /\((C|D|L|G)-\d+\)/.test(s))).toEqual([]);
  });

  it('never mentions the API', () => {
    expect(strings.filter((s) => /\bAPI\b/.test(s))).toEqual([]);
  });

  it('says web app, never app on its own', () => {
    expect(strings.filter((s) => /(?<!web )\bapp\b/i.test(s))).toEqual([]);
  });
});
