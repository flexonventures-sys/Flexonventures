#!/usr/bin/env node
// Writes docs/api-contract.md from the Zod schemas (src/contract), the method list (src/api/client.ts) and
// the backend notes on the Supabase stub (src/api/supabase). Nothing in the doc is typed by hand.
//
//   npm run docs:api            write the file
//   npm run docs:api -- --check exit 1 when the file on disk is stale (the contract test runs this)
//
// It also refuses to write when a method has no comment, or a stub method does not say what backs it, who
// may call it and which realtime channel carries its changes.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
// jiti (already a dev dependency through Tailwind) loads the TypeScript sources as they are.
const load = require('jiti')(fileURLToPath(import.meta.url));
const contract = load(join(root, 'src/contract/index.ts'));
const { apiSpec, mockOnlySpec } = load(join(root, 'src/api/client.ts'));
const OUT = join(root, 'docs/api-contract.md');

// ---------- schema names ----------

const named = new Map();
for (const [key, value] of Object.entries(contract).sort(([a], [b]) => a.localeCompare(b))) {
  if (key.endsWith('Schema') && value?._zod && !named.has(value)) named.set(value, key.slice(0, -'Schema'.length));
}
const schemaNames = Object.keys(contract).filter((key) => key.endsWith('Schema') && contract[key]?._zod).sort();

const def = (schema) => schema._zod.def;
const quote = (value) => (typeof value === 'string' ? `'${value}'` : String(value));
const isOptional = (schema) => ['optional', 'default', 'catch'].includes(def(schema).type);
const group = (text) => (text.includes(' | ') ? `(${text})` : text);

/** A TypeScript-like rendering. A schema that has a name is printed as its name, except at the top (`expand`). */
function show(schema, expand = false, indent = '') {
  if (!expand && named.has(schema)) return named.get(schema);
  const d = def(schema);
  switch (d.type) {
    case 'string':
      return d.format ? `string (${d.format})` : 'string';
    case 'number':
    case 'boolean':
    case 'void':
    case 'unknown':
      return d.type;
    case 'literal':
      return d.values.map(quote).join(' | ');
    case 'enum':
      return Object.values(d.entries).map(quote).join(' | ');
    case 'array':
      return `${group(show(d.element, false, indent))}[]`;
    case 'tuple':
      return `[${d.items.map((item) => show(item, false, indent)).join(', ')}]`;
    case 'nullable':
      return `${show(d.innerType, false, indent)} | null`;
    case 'optional':
    // A value the schema drops when it is wrong (IV-AI's plan) reads as what it should be.
    case 'catch':
      return show(d.innerType, false, indent);
    case 'pipe':
      // A preprocess step takes anything and hands it on: what it hands on is the shape.
      return show(def(d.in).type === 'transform' ? d.out : d.in, false, indent);
    case 'default':
      return `${show(d.innerType, false, indent)} (default ${JSON.stringify(d.defaultValue)})`;
    case 'record':
      return `Record<${show(d.keyType, false, indent)}, ${show(d.valueType, false, indent)}>`;
    case 'union':
      return d.options.map((option) => show(option, false, indent)).join(' | ');
    case 'lazy':
      return 'Json';
    case 'custom':
      // A custom schema says what it is through `.describe()` (the upload's `Blob`).
      return schema.description ?? 'unknown';
    case 'object': {
      const fields = Object.entries(d.shape).map(([key, field]) => `${key}${isOptional(field) ? '?' : ''}: ${show(field, false, `${indent}  `)}`);
      if (fields.length === 0) return '{}';
      // Named schemas are laid out a field a line; small inline shapes stay on one line.
      return expand ? `{\n${fields.map((f) => `${indent}  ${f};`).join('\n')}\n${indent}}` : `{ ${fields.join('; ')} }`;
    }
    default:
      throw new Error(`gen-api-contract: no rendering for a Zod "${d.type}" schema`);
  }
}

/** A method's input or output: a name where there is one, else the shape on one line. Paged lists read `Filter & PageRequest` and `Page<Item>`. */
function inline(schema) {
  const d = def(schema);
  let text = show(schema);
  if (d.type === 'void') text = 'nothing';
  else if (d.type === 'object' && !named.has(schema)) {
    const keys = Object.keys(d.shape);
    if (keys.join() === 'items,nextCursor,total') text = `Page<${show(def(d.shape.items).element)}>`;
    else if (keys.includes('cursor') && keys.includes('limit')) {
      const filter = keys.filter((key) => key !== 'cursor' && key !== 'limit').map((key) => `${key}${isOptional(d.shape[key]) ? '?' : ''}: ${show(d.shape[key])}`);
      text = filter.length > 0 ? `{ ${filter.join('; ')} } & PageRequest` : 'PageRequest';
    }
  }
  return text.replaceAll('|', '\\|');
}

// ---------- comments ----------

/** The `/** ... *\/` block directly above each line that `pattern` matches, keyed by what `key` makes of the match. */
function comments(file, pattern, key) {
  const found = new Map();
  let pending = null;
  let open = null;
  for (const line of readFileSync(join(root, file), 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (open !== null) {
      if (trimmed.endsWith('*/')) {
        pending = [...open, trimmed.slice(0, -2)].map((l) => l.replace(/^\*\s?/, '').trim()).join(' ').trim();
        open = null;
      } else open.push(trimmed);
      continue;
    }
    if (trimmed.startsWith('/**')) {
      if (trimmed.endsWith('*/')) pending = trimmed.slice(3, -2).trim();
      else open = [trimmed.slice(3)];
      continue;
    }
    const match = line.match(pattern);
    const name = match ? key(match, line) : null;
    if (name) found.set(name, pending ?? '');
    if (trimmed !== '') pending = null;
  }
  return found;
}

let namespace = '';
let isMockOnly = false;
const clientDocs = comments('src/api/client.ts', /^ {2}(\w+): \{$|^ {4}(\w+): (?:read|write)\(|^export const (mockOnlySpec)/, (match) => {
  if (match[3]) isMockOnly = true;
  if (match[1]) namespace = match[1];
  return match[2] ? `${isMockOnly ? 'mock:' : ''}${namespace}.${match[2]}` : null;
});
const stubDocs = new Map(
  Object.keys(apiSpec).flatMap((ns) => [...comments(`src/api/supabase/${ns}.ts`, /^ {2}(\w+): \(/, (match) => match[1])].map(([name, text]) => [`${ns}.${name}`, text])),
);

const methods = Object.entries(apiSpec).flatMap(([ns, specs]) => Object.entries(specs).map(([name, spec]) => ({ ns, name, id: `${ns}.${name}`, spec })));
const problems = [
  ...methods.filter((m) => !clientDocs.get(m.id)).map((m) => `${m.id}: no comment in src/api/client.ts`),
  ...methods.filter((m) => !stubDocs.has(m.id)).map((m) => `${m.id}: not in src/api/supabase/${m.ns}.ts`),
  ...methods
    .filter((m) => stubDocs.has(m.id) && !/`[^`]+`.*Access: .+Realtime: .+/.test(stubDocs.get(m.id)))
    .map((m) => `${m.id}: the stub's comment must name what backs it, then "Access:" and "Realtime:"`),
  ...[...stubDocs.keys()].filter((id) => !methods.some((m) => m.id === id)).map((id) => `${id}: in the stub, not in apiSpec`),
];
if (problems.length > 0) {
  console.error(`gen-api-contract: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

// ---------- the document ----------

const ROLES = ['visitor', 'player', 'owner', 'referee', 'organiser'];
const allows = (access, role) => access.includes('anyone') || access.includes(role) || (access.includes('signed_in') && role !== 'visitor');
const who = (access) => access.map((a) => (a === 'anyone' ? 'anyone' : a === 'signed_in' ? 'any logged-in role' : a)).join(', ');
const errorCodes = contract.ApiErrorCodeSchema.options;
const prefixes = Object.keys(contract.channelEventSchemas);
const lines = [];
const add = (...text) => lines.push(...text);

add(
  '# FLEXON API contract',
  '',
  '<!-- Generated by scripts/gen-api-contract.mjs from src/contract/**, src/api/client.ts and src/api/supabase/**. Do not edit: run `npm run docs:api`. -->',
  '',
  'Every view of the web app reads and writes through one typed client, `ApiClient` (`src/api/client.ts`), with two adapters: the mock (in memory, seeded with the Kolkata data) and Supabase (a stub: every method signed and documented, none written yet). This file lists every method and realtime channel with its request and response shapes. The Zod schemas in `src/contract` are the source of truth; this file is generated from them, and a test fails when it is out of date.',
  '',
  `${methods.length} methods in ${Object.keys(apiSpec).length} namespaces, ${Object.values(mockOnlySpec).flatMap(Object.keys).length} mock-only method, ${prefixes.length} realtime channel families, ${schemaNames.length} schemas, ${errorCodes.length} error codes.`,
  '',
  '## Conventions',
  '',
  '- **Result.** Every method takes one input object (or nothing) and resolves to `{ ok: true, data }` or `{ ok: false, error }`. An adapter never throws for a failure it can name.',
  `- **Errors.** \`error\` is \`${show(contract.ApiErrorSchema, true).replace(/\s+/g, ' ')}\`. \`code\` is one of a closed set and is stable: views pick the sentence for a code from \`src/copy\`. \`field\` names the input field at fault; \`params\` holds the values the sentence needs.`,
  '- **Validation.** Input is checked against its schema before anything else (`validation`). Any method can also answer `unauthenticated`, `forbidden`, `not_found`, `rate_limited`, `network` or `internal`; the tables list what a method adds.',
  '- **Access.** "Who" is the role check; the method\'s text gives the row rule (own entries, own team, own court). The mock enforces both exactly as row-level security will.',
  `- **Lists.** A list that can grow takes \`${show(contract.PageRequestSchema, true).replace(/\s+/g, ' ')}\` with its filter and returns \`Page<T>\`: \`{ items: T[]; nextCursor: string | null; total: number }\`. \`limit\` is 20 when left out.`,
  '- **Ids** are branded strings. **Money** is integer paise. **Instants** are UTC ISO strings ending in `Z`, shown in the tournament\'s `venue.timeZone`; a **LocalDate** is a calendar day at the venue.',
  '- **Secrets.** No read shape holds a PIN, a login code or a link token. PINs and codes only travel inwards.',
  '- **Rules maths** (scoring, standings, draw, schedule, lineup window, money) is `src/lib`, used by the mock and meant for the Edge Functions too. A shape whose name is listed under "Engine shapes" comes from `src/contract/rules.ts`.',
  '',
  '## Error codes',
  '',
  errorCodes.map((code) => `\`${code}\``).join(', '),
  '',
  '## Methods',
  '',
);

for (const [ns, specs] of Object.entries(apiSpec)) {
  add(`### ${ns}`, '', '| Method | Kind | Who | Input | Output | Adds errors |', '|---|---|---|---|---|---|');
  for (const [name, spec] of Object.entries(specs)) {
    add(`| \`${ns}.${name}\` | ${spec.kind} | ${who(spec.access)} | ${inline(spec.input)} | ${inline(spec.output)} | ${spec.errors.map((e) => `\`${e}\``).join(', ')} |`);
  }
  add('');
  for (const name of Object.keys(specs)) {
    add(`- **\`${ns}.${name}\`** ${clientDocs.get(`${ns}.${name}`)}`, `  - Backend: ${stubDocs.get(`${ns}.${name}`)}`);
  }
  add('');
}

add('### Mock only', '', 'Methods the mock adapter has and the Supabase adapter never offers. A view shows its demo helper only when the method is there.', '', '| Method | Kind | Who | Input | Output |', '|---|---|---|---|---|');
for (const [ns, specs] of Object.entries(mockOnlySpec)) {
  for (const [name, spec] of Object.entries(specs)) {
    add(`| \`${ns}.${name}\` | ${spec.kind} | ${who(spec.access)} | ${inline(spec.input)} | ${inline(spec.output)} |`, '', `- **\`${ns}.${name}\`** ${clientDocs.get(`mock:${ns}.${name}`) ?? ''}`);
  }
}

add(
  '',
  '## Role matrix',
  '',
  'Whether a role may call a method at all. "yes" still means the row rule in the method\'s text: a player reaches only their own entries, an owner only their own team, a referee only their own court. A visitor is not logged in.',
  '',
  `| Method | ${ROLES.join(' | ')} |`,
  `|---|${ROLES.map(() => '---').join('|')}|`,
  ...methods.map((m) => `| \`${m.id}\` | ${ROLES.map((role) => (allows(m.spec.access, role) ? 'yes' : 'no')).join(' | ')} |`),
  '',
  '## Realtime',
  '',
  '`realtime.subscribe(channel, handler, onError?)` returns the function that stops listening; `realtime.onStatus(handler)` reports `connected`, `reconnecting` or `offline`. Build channel names with `channels` from `src/contract/realtime.ts`. A channel the caller may not hear delivers nothing and reports `forbidden` to `onError`. Every event has a `type`.',
  '',
  '**Clients only listen (SEC-05).** Every channel, the public ones too, is a private Supabase Realtime channel (`config: { private: true }`). RLS on `realtime.messages` gives `select` by topic as "Who may listen" says, and has no `insert` policy for `anon` or `authenticated`, so no client can send on any topic. Events come only from the backend: database changes (`postgres_changes`, `realtime.broadcast_changes` in triggers) and broadcasts that Edge Functions send with `realtime.send`. Presence is not trusted for anything. The web app still checks every payload against `channelEventSchemas`. No payload carries a device id, a scorer token, a PIN or a code (SEC-04).',
  '',
);
for (const prefix of prefixes) {
  const { pattern, access, backend } = contract.channelCatalogue[prefix];
  add(`### \`${pattern}\``, '', `- Who may listen: ${access}`, `- Backend: ${backend}`, '', '| Event | Payload |', '|---|---|');
  for (const option of def(contract.channelEventSchemas[prefix]).options) {
    const { type, ...rest } = def(option).shape;
    const payload = Object.entries(rest).map(([key, field]) => `${key}${isOptional(field) ? '?' : ''}: ${show(field)}`);
    add(`| \`${def(type).values[0]}\` | ${payload.length > 0 ? `\`{ ${payload.join('; ').replaceAll('|', '\\|')} }\`` : 'none'} |`);
  }
  add('');
}

const isEngine = (name) => {
  const rules = readFileSync(join(root, 'src/contract/rules.ts'), 'utf8');
  return rules.includes(`export const ${name} `);
};
add('## Schemas', '', 'Every schema exported from `src/contract`, by name. `?` marks a field that may be left out. A name inside a shape is another schema of this list.', '');
for (const section of ['Shapes', 'Engine shapes']) {
  add(`### ${section}`, '');
  if (section === 'Engine shapes') add('From `src/contract/rules.ts`, owned by the rules engines (D-10).', '');
  for (const key of schemaNames.filter((name) => isEngine(name) === (section === 'Engine shapes'))) {
    const name = key.slice(0, -'Schema'.length);
    const alias = named.get(contract[key]);
    add(`#### \`${name}\``, '', '```ts', alias === name ? show(contract[key], true) : alias, '```', '');
  }
}

const text = `${lines.join('\n').trimEnd()}\n`;
if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {
    // No file yet counts as stale.
  }
  if (current !== text) {
    console.error('docs/api-contract.md is out of date with the schemas. Run `npm run docs:api`.');
    process.exit(1);
  }
  console.log('docs/api-contract.md is up to date.');
} else {
  writeFileSync(OUT, text);
  console.log(`Wrote docs/api-contract.md: ${methods.length} methods, ${prefixes.length} channel families, ${schemaNames.length} schemas.`);
}
