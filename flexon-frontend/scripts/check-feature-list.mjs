#!/usr/bin/env node
// Checks docs/feature_list.json and prints the build order. No dependencies.
//
//   node scripts/check-feature-list.mjs            validate, print counts and the build order
//   node scripts/check-feature-list.mjs --graph    also rewrite the generated block of docs/feature-graph.md
//   node scripts/check-feature-list.mjs --quiet    validate only, print violations and one summary line
//
// Exit code 1 on any violation (a stale docs/feature-graph.md is a violation unless --graph is given).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIST = join(root, 'docs', 'feature_list.json');
const INVENTORY = join(root, 'docs', 'feature-inventory.json');
const GRAPH = join(root, 'docs', 'feature-graph.md');
const START = '<!-- feature-graph:start -->';
const END = '<!-- feature-graph:end -->';

const args = new Set(process.argv.slice(2));
const writeGraph = args.has('--graph');
const quiet = args.has('--quiet');

const FIELDS = ['id', 'view', 'route', 'title', 'phase', 'deps', 'acceptance', 'status', 'evidence', 'owner', 'source', 'prototypeStatus', 'proposed'];
const STATUSES = ['todo', 'building', 'built', 'verified', 'done'];
const OWNERS = ['flexon-ui-builder', 'flexon-engine-tester', 'flexon-contract-keeper'];
const PROTOTYPE = ['built', 'fake', 'missing'];
const PHASES = {
  3: 'foundation and system',
  4: 'play',
  5: 'referee',
  6: 'organiser',
  7: 'team owner',
  8: 'ecosystem',
  9: 'matchday',
  10: 'hardening',
};
const CARRIED = ['view', 'route', 'title', 'source', 'prototypeStatus'];
// L-16: acceptance steps test behaviour and content, never positions, exact layout or tab order.
const POSITION = /\b(?:top|bottom)[- ](?:left|right)\b|\bto the (?:left|right) of\b|\b(?:first|second|third|fourth|fifth|last) tab\b|\btab order\b|\b(?:bottom|top) (?:tab )?bar\b|\bpixels? from\b/i;
// L-15: "web app", never "app". A quoted "app" (a step that tests the rule) and the folder app/ are allowed.
const hasBareApp = (text) => /(?<!web )\bapps?\b(?!\/)/i.test(text.replace(/"apps?"/gi, ''));

const violations = [];
const fail = (id, message) => violations.push(id ? `${id}: ${message}` : message);
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '');

// ---------- load ----------

let features = [];
try {
  features = JSON.parse(readFileSync(LIST, 'utf8'));
} catch (error) {
  fail(null, `cannot read docs/feature_list.json: ${error.message}`);
}
if (!Array.isArray(features)) {
  fail(null, 'docs/feature_list.json must be an array');
  features = [];
}
if (features.length === 0) fail(null, 'docs/feature_list.json has no features');

// ---------- per-feature checks ----------

const byId = new Map();
features.forEach((f, index) => {
  const where = f && typeof f.id === 'string' ? f.id : `item ${index + 1}`;
  if (f === null || typeof f !== 'object' || Array.isArray(f)) return fail(where, 'is not an object');

  for (const key of FIELDS) if (!(key in f)) fail(where, `missing field "${key}"`);
  for (const key of Object.keys(f)) if (!FIELDS.includes(key)) fail(where, `unknown field "${key}"`);

  // ABC-123, or a named feature of a decision (ORG-HOME, D-31).
  if (typeof f.id !== 'string' || !/^[A-Z]{2,4}-(\d{3}|[A-Z]{3,8})$/.test(f.id)) fail(where, 'id must look like ABC-123 or ABC-NAME');
  else if (byId.has(f.id)) fail(where, 'duplicate id');
  else byId.set(f.id, f);

  if (typeof f.view !== 'string' || f.view === '') fail(where, 'view must be a non-empty string');
  if (typeof f.route !== 'string' || !/^(\*|\/)/.test(f.route)) fail(where, 'route must be "*" or start with "/"');
  if (typeof f.title !== 'string' || f.title.trim().length < 8) fail(where, 'title is missing or too short');
  if (!Number.isInteger(f.phase) || !(f.phase in PHASES)) fail(where, 'phase must be an integer from 3 to 10');

  if (!Array.isArray(f.deps) || f.deps.some((d) => typeof d !== 'string')) fail(where, 'deps must be an array of ids');
  else {
    if (new Set(f.deps).size !== f.deps.length) fail(where, 'deps has a repeated id');
    if (f.deps.includes(f.id)) fail(where, 'depends on itself');
  }

  if (!isStringArray(f.acceptance)) fail(where, 'acceptance must be an array of non-empty strings');
  else {
    if (f.acceptance.length < 3 || f.acceptance.length > 8) fail(where, `acceptance has ${f.acceptance.length} steps (3 to 8 allowed)`);
    f.acceptance.forEach((step, i) => {
      if (!step.startsWith(`${i + 1}. `)) fail(where, `acceptance step ${i + 1} must start with "${i + 1}. "`);
      if (step.length < 30) fail(where, `acceptance step ${i + 1} is too short to be runnable`);
      if (POSITION.test(step)) fail(where, `acceptance step ${i + 1} tests a position or tab order (L-16)`);
      if (hasBareApp(step)) fail(where, `acceptance step ${i + 1} says "app" (L-15: "web app" and "views")`);
    });
  }
  if (typeof f.title === 'string' && hasBareApp(f.title)) fail(where, 'title says "app" (L-15: "web app" and "views")');

  if (!STATUSES.includes(f.status)) fail(where, `status must be one of ${STATUSES.join(', ')}`);
  if (f.evidence !== null && (typeof f.evidence !== 'string' || f.evidence.trim() === '')) fail(where, 'evidence must be null or a path');
  if ((f.status === 'verified' || f.status === 'done') && f.evidence === null) fail(where, `status "${f.status}" needs evidence`);
  if (!OWNERS.includes(f.owner)) fail(where, `owner must be one of ${OWNERS.join(', ')}`);
  if (!isStringArray(f.source) || f.source.length === 0) fail(where, 'source must be a non-empty array of strings');
  if (!PROTOTYPE.includes(f.prototypeStatus)) fail(where, `prototypeStatus must be one of ${PROTOTYPE.join(', ')}`);
  if (typeof f.proposed !== 'boolean') fail(where, 'proposed must be true or false');
  else if (f.proposed && isStringArray(f.source) && !f.source.some((s) => s.startsWith('research §'))) {
    fail(where, 'a proposed feature must cite "research §..." in source');
  }
});

// ---------- dependency checks ----------

for (const f of byId.values()) {
  if (!Array.isArray(f.deps)) continue;
  for (const dep of f.deps) {
    const target = byId.get(dep);
    if (!target) {
      fail(f.id, `dependency ${dep} does not exist`);
      continue;
    }
    if (Number.isInteger(f.phase) && Number.isInteger(target.phase) && target.phase > f.phase) {
      fail(f.id, `is in phase ${f.phase} but depends on ${dep} in phase ${target.phase}`);
    }
    if (f.proposed === false && target.proposed === true) {
      fail(f.id, `is approved scope but depends on the proposed feature ${dep}`);
    }
  }
}

// ---------- inventory carry-over ----------

let carried = 0;
if (existsSync(INVENTORY)) {
  const inventory = JSON.parse(readFileSync(INVENTORY, 'utf8'));
  for (const item of inventory) {
    const f = byId.get(item.id);
    if (!f) {
      fail(item.id, 'is in docs/feature-inventory.json but not in the feature list');
      continue;
    }
    carried += 1;
    for (const key of CARRIED) {
      if (JSON.stringify(f[key]) !== JSON.stringify(item[key])) fail(item.id, `"${key}" differs from docs/feature-inventory.json`);
    }
    if (f.proposed === true) fail(item.id, 'comes from the inventory, so it cannot be proposed');
  }
}

// ---------- topological order (Kahn, earliest phase first, then file order) ----------

const indexOf = new Map(features.map((f, i) => [f?.id, i]));
const order = [];
{
  const pending = new Map();
  const dependants = new Map();
  for (const f of byId.values()) {
    const deps = (Array.isArray(f.deps) ? f.deps : []).filter((d) => byId.has(d) && d !== f.id);
    pending.set(f.id, new Set(deps).size);
    for (const d of new Set(deps)) {
      if (!dependants.has(d)) dependants.set(d, []);
      dependants.get(d).push(f.id);
    }
  }
  const rank = (id) => [byId.get(id).phase ?? 99, indexOf.get(id)];
  const before = (a, b) => {
    const [pa, ia] = rank(a);
    const [pb, ib] = rank(b);
    return pa - pb || ia - ib;
  };
  const ready = [...pending].filter(([, n]) => n === 0).map(([id]) => id);
  while (ready.length > 0) {
    ready.sort(before);
    const id = ready.shift();
    order.push(id);
    for (const next of dependants.get(id) ?? []) {
      pending.set(next, pending.get(next) - 1);
      if (pending.get(next) === 0) ready.push(next);
    }
  }
  if (order.length < byId.size) {
    const stuck = [...byId.keys()].filter((id) => !order.includes(id));
    // Walk from one stuck node along stuck dependencies until a node repeats: that loop is a cycle.
    const path = [];
    let at = stuck[0];
    while (!path.includes(at)) {
      path.push(at);
      at = byId.get(at).deps.find((d) => stuck.includes(d));
    }
    const cycle = [...path.slice(path.indexOf(at)), at];
    fail(null, `dependency cycle: ${cycle.join(' -> ')} (${stuck.length} features cannot be ordered)`);
  }
}

// ---------- generated graph block ----------

const short = (title, max = 44) => {
  const clean = title.replace(/[^A-Za-z0-9 ,.'+/:-]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trim()}…` : clean;
};
const node = (id) => id.replace('-', '_');
const ownerShort = (owner) => owner.replace('flexon-', '');

const DIAGRAMS = [
  { key: 'system', title: 'System', views: ['system'] },
  { key: 'eco', title: 'Home and ecosystem', views: ['home', 'builds', 'events', 'venues'] },
  { key: 'play', title: 'Play', views: ['play'] },
  { key: 'referee', title: 'Referee', views: ['referee'] },
  { key: 'organiser', title: 'Organiser', views: ['organiser'] },
  { key: 'owner', title: 'Team owner', views: ['owner'] },
  { key: 'matchday', title: 'Matchday', views: ['matchday'] },
];
const SYSTEM_GROUPS = {
  'flexon-ui-builder': ['sys_kit', 'System: kit, shell and platform'],
  'flexon-engine-tester': ['sys_engines', 'System: engines'],
  'flexon-contract-keeper': ['sys_data', 'System: contract, mock and data'],
};
function groupOf(f) {
  if (f.view === 'system') return SYSTEM_GROUPS[f.owner] ?? ['sys_other', 'System: other'];
  const d = DIAGRAMS.find((x) => x.views.includes(f.view));
  return d ? [d.key, d.title] : [`view_${f.view}`, f.view];
}

function buildGraphBlock() {
  const list = order.map((id) => byId.get(id));
  const out = [];
  out.push(`Generated by \`node scripts/check-feature-list.mjs --graph\` from \`docs/feature_list.json\`. Do not edit between the markers.`);
  out.push('');
  out.push(`${list.length} features, ${list.reduce((n, f) => n + f.deps.length, 0)} dependencies. An arrow points from a feature to the feature that needs it. A dashed border marks a proposed feature (not approved yet); a dashed, rounded box is a feature of another view.`);
  out.push('');

  // Overview of groups.
  const groups = new Map();
  const groupEdges = new Map();
  for (const f of list) {
    const [key, title] = groupOf(f);
    if (!groups.has(key)) groups.set(key, { title, count: 0, proposed: 0 });
    groups.get(key).count += 1;
    if (f.proposed) groups.get(key).proposed += 1;
    for (const dep of f.deps) {
      const [from] = groupOf(byId.get(dep));
      if (from === key) continue;
      const edge = `${from}>${key}`;
      groupEdges.set(edge, (groupEdges.get(edge) ?? 0) + 1);
    }
  }
  out.push('### Overview: feature groups');
  out.push('');
  out.push('The number on an arrow is how many dependencies cross between the two groups.');
  out.push('');
  out.push('```mermaid');
  out.push('flowchart LR');
  for (const [key, g] of groups) {
    const note = g.proposed > 0 ? `, ${g.proposed} proposed` : '';
    out.push(`  ${key}["${g.title}<br/>${g.count} features${note}"]`);
  }
  for (const [edge, count] of [...groupEdges].sort()) {
    const [from, to] = edge.split('>');
    out.push(`  ${from} -->|${count}| ${to}`);
  }
  out.push('```');
  out.push('');

  // One diagram per view.
  const known = new Set(DIAGRAMS.flatMap((d) => d.views));
  const extra = [...new Set(list.map((f) => f.view))].filter((v) => !known.has(v)).map((v) => ({ key: v, title: v, views: [v] }));
  for (const d of [...DIAGRAMS, ...extra]) {
    const own = list.filter((f) => d.views.includes(f.view));
    if (own.length === 0) continue;
    const ownIds = new Set(own.map((f) => f.id));
    const outside = new Set();
    const edges = [];
    for (const f of own) {
      for (const dep of f.deps) {
        if (!ownIds.has(dep)) outside.add(dep);
        edges.push(`  ${node(dep)} --> ${node(f.id)}`);
      }
    }
    out.push(`### ${d.title} (${own.length} features)`);
    out.push('');
    out.push('```mermaid');
    out.push('flowchart LR');
    out.push('  classDef proposed stroke-dasharray: 5 4;');
    out.push('  classDef outside stroke-dasharray: 2 3;');
    for (const phase of Object.keys(PHASES).map(Number)) {
      const inPhase = own.filter((f) => f.phase === phase);
      if (inPhase.length === 0) continue;
      out.push(`  subgraph ${d.key}_p${phase}["Phase ${phase}: ${PHASES[phase]}"]`);
      for (const f of inPhase) out.push(`    ${node(f.id)}["${f.id}<br/>${short(f.title)}"]`);
      out.push('  end');
    }
    for (const id of [...outside].sort()) out.push(`  ${node(id)}(["${id}"])`);
    out.push(...edges);
    const proposed = own.filter((f) => f.proposed).map((f) => node(f.id));
    if (proposed.length > 0) out.push(`  class ${proposed.join(',')} proposed;`);
    if (outside.size > 0) out.push(`  class ${[...outside].sort().map(node).join(',')} outside;`);
    out.push('```');
    out.push('');
  }

  // Build order.
  out.push('### Build order');
  out.push('');
  out.push('Topological: every feature comes after everything it depends on. Inside a phase the order is the file order of `docs/feature_list.json` wherever the dependencies allow it. Features marked (proposed) are built only once the owner approves them.');
  out.push('');
  let n = 0;
  for (const phase of Object.keys(PHASES).map(Number)) {
    const inPhase = list.filter((f) => f.phase === phase);
    if (inPhase.length === 0) continue;
    out.push(`#### Phase ${phase}: ${PHASES[phase]} (${inPhase.length})`);
    out.push('');
    for (const f of inPhase) {
      n += 1;
      const after = f.deps.length > 0 ? ` After: ${f.deps.join(', ')}.` : '';
      out.push(`${n}. \`${f.id}\` ${f.title}${f.proposed ? ' (proposed)' : ''}. Owner: ${ownerShort(f.owner)}.${after}`);
    }
    out.push('');
  }
  return out.join('\n').trimEnd();
}

const GRAPH_HEADER = `# FLEXON frontend: feature graph

Which feature needs which, and the order to build them in. The source is \`docs/feature_list.json\`; everything between the two marker comments below is generated from it.

${START}
${END}
`;

// A marker counts only when it is a whole line, so the text may mention the markers.
const markerAt = (text, marker) => {
  const at = `\n${text}\n`.indexOf(`\n${marker}\n`);
  return at < 0 ? -1 : at;
};

if (violations.length === 0) {
  const block = buildGraphBlock();
  const hadFile = existsSync(GRAPH);
  let file = hadFile ? readFileSync(GRAPH, 'utf8').replace(/\r\n/g, '\n') : null;
  if (file === null && writeGraph) file = GRAPH_HEADER;
  const start = file === null ? -1 : markerAt(file, START);
  const end = file === null ? -1 : markerAt(file, END);
  if (file === null) {
    fail(null, 'docs/feature-graph.md does not exist: run with --graph');
  } else if (start < 0 || end < 0 || start > end) {
    fail(null, `docs/feature-graph.md needs the lines "${START}" and "${END}", in that order`);
  } else if (writeGraph) {
    const next = `${file.slice(0, start + START.length)}\n${block}\n${file.slice(end)}`;
    if (next !== file || !hadFile) writeFileSync(GRAPH, next);
    if (!quiet) console.log(`docs/feature-graph.md: generated block written (${block.split('\n').length} lines).\n`);
  } else {
    const current = file.slice(start + START.length, end).trim();
    if (current !== block) fail(null, 'docs/feature-graph.md is out of date: run node scripts/check-feature-list.mjs --graph');
  }
}

// ---------- report ----------

const count = (key) => {
  const map = new Map();
  for (const f of byId.values()) {
    const k = typeof key === 'function' ? key(f) : f[key];
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
};
const table = (title, map, label = (k) => k) => {
  console.log(title);
  const width = Math.max(...[...map.keys()].map((k) => String(label(k)).length));
  for (const [k, n] of map) console.log(`  ${String(label(k)).padEnd(width)}  ${String(n).padStart(4)}`);
  console.log('');
};

if (!quiet && byId.size > 0) {
  const proposed = [...byId.values()].filter((f) => f.proposed === true).length;
  console.log(`docs/feature_list.json: ${byId.size} features (${carried} carried over from the inventory, ${byId.size - carried - proposed} added, ${proposed} proposed)\n`);
  table('By view', count('view'));
  table('By status', new Map(STATUSES.map((s) => [s, count('status').get(s) ?? 0])));
  table('By phase', new Map(Object.keys(PHASES).map((p) => [Number(p), count('phase').get(Number(p)) ?? 0])), (p) => `${p} ${PHASES[p]}`);
  table('By owner', count('owner'));

  if (order.length === byId.size) {
    console.log('Build order (topological, grouped by phase)');
    let n = 0;
    for (const phase of Object.keys(PHASES).map(Number)) {
      const inPhase = order.filter((id) => byId.get(id).phase === phase);
      if (inPhase.length === 0) continue;
      console.log(`\n  Phase ${phase}: ${PHASES[phase]} (${inPhase.length})`);
      for (const id of inPhase) {
        n += 1;
        const f = byId.get(id);
        console.log(`  ${String(n).padStart(3)}. ${id.padEnd(8)} [${f.status}]${f.proposed ? ' (proposed)' : ''} ${short(f.title, 70)}`);
      }
    }
    console.log('');
  }
}

if (violations.length > 0) {
  console.error(`${violations.length} violation${violations.length === 1 ? '' : 's'}:`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(`OK: ${byId.size} features, no violations.`);
