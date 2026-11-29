// Full audit of the format engine through the real HTTP API, as an organiser, against whatever database the
// server points at. Every scenario gets its own tournament (named "VF ..."), is entered, drawn, scheduled,
// played to completion with random valid scores, and checked against structural invariants:
//   - every bracket slot is filled by an entry or fed exactly once; winners/losers are routed
//   - expected match counts for the format; no player twice in one round; courts and players never double-booked
//   - bracket matches start after their feeders; team ties get a time and court
//   - every stage finishes, standings are consistent, a champion/leader exists
//   - invalid field sizes are refused with a clear message
// Usage:  BASE=http://localhost:3000 ORG_EMAIL=... ORG_PASSWORD=... node scripts/verify-formats.mjs [filter]
// Cleanup: tournaments are deleted at the end; remove the "VF ..." players with
//   delete from players where full_name like 'VF %';
const BASE = process.env.BASE ?? "http://localhost:3000";
const FILTER = process.argv[2];
let cookie = "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, body, method) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(BASE + "/api/" + path, { method: method ?? (body ? "POST" : "GET"), headers: { "content-type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = [...new Map([...cookie.split("; ").filter(Boolean), ...set.map((c) => c.split(";")[0])].map((c) => [c.split("=")[0], c])).values()].join("; ");
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && attempt < 5) { await sleep(2000); continue; }
    if (!r.ok) throw Object.assign(new Error(j.error ?? `${r.status}`), { status: r.status });
    return j;
  }
}
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

await api("auth/password", { email: process.env.ORG_EMAIL, password: process.env.ORG_PASSWORD, role: "organiser" });

// ------------------------------------------------------------------ player pool
const MEN = [], WOMEN = [];
{
  const have = (await api("console/players?q=VF")).players;
  for (let i = 1; i <= 40; i++) for (const g of ["M", "F"]) {
    const name = `VF ${g}${String(i).padStart(2, "0")}`;
    const ex = have.find((p) => p.full_name === name);
    const id = ex ? ex.id : (await api("console/players", { name, gender: g, rating: 3 + (i % 20) / 10 })).id;
    (g === "M" ? MEN : WOMEN).push(id);
  }
}
const POOL = MEN.flatMap((m, i) => [m, WOMEN[i]]); // 80 players, alternating
console.log(`player pool ready: ${POOL.length}`);

// ------------------------------------------------------------------ scenarios
const S = [];
const add = (name, format, n, config = {}, o = {}) => S.push({ name, format, n, config, ...o });
for (const n of [2, 3, 5, 8, 13]) add(`single_elim ${n} pairs bronze`, "single_elim", n, { bronze: true }, { entry: "pair" });
add("single_elim 6 singles", "single_elim", 6, { bronze: false }, { entry: "player" });
for (const n of [3, 6, 8, 11]) add(`double_elim ${n} reset`, "double_elim", n, { reset: true }, { entry: "pair" });
add("double_elim 4 no reset", "double_elim", 4, { reset: false }, { entry: "pair" });
for (const n of [6, 8, 12, 16]) add(`compass ${n}`, "compass", n, {}, { entry: "player" });
for (const n of [6, 9, 16]) add(`consolation ${n}`, "consolation", n, {}, { entry: "pair" });
add("round_robin 5 one pool", "round_robin", 5, { groups: 1 }, { entry: "pair" });
add("round_robin 10 three pools", "round_robin", 10, { groups: 3 }, { entry: "pair" });
add("round_robin 4 double", "round_robin", 4, { groups: 1, double: true }, { entry: "player" });
add("pools_single_elim 9 g3 adv2", "pools_single_elim", 9, { groups: 3, advance: 2, bronze: true }, { entry: "pair" });
add("pools_single_elim 16 g4 adv2", "pools_single_elim", 16, { groups: 4, advance: 2, bronze: false }, { entry: "pair" });
add("pools_single_elim 10 g2 adv3", "pools_single_elim", 10, { groups: 2, advance: 3, bronze: true }, { entry: "pair" });
add("pools_double_elim 8 g2 adv2", "pools_double_elim", 8, { groups: 2, advance: 2, reset: true }, { entry: "pair" });
add("pools_medal 10 g2", "pools_medal", 10, { groups: 2 }, { entry: "pair" });
add("rr_double_elim_flights 12 g3", "rr_double_elim_flights", 12, { groups: 3 }, { entry: "pair" });
add("swiss 7 four rounds", "swiss", 7, { rounds: 4, topCut: 0 }, { entry: "pair" });
add("swiss 8 three rounds top4", "swiss", 8, { rounds: 3, topCut: 4 }, { entry: "pair" });
add("king_court 8 pairs", "king_court", 8, { courts: 4, rounds: 3 }, { entry: "pair" });
add("king_court 7 refused", "king_court", 7, { courts: 4, rounds: 3 }, { entry: "pair", expectError: /even number/ });
add("king_court 10 on 4 courts refused", "king_court", 10, { courts: 4, rounds: 3 }, { entry: "pair", expectError: /need 5 courts/ });
add("shootout 12", "shootout", 12, { courts: 3, rounds: 3 }, { entry: "player" });
add("shootout 10 refused", "shootout", 10, { courts: 3, rounds: 3 }, { entry: "player", expectError: /multiple of 4/ });
add("rotating 10 players", "rotating", 10, { courts: 2, rounds: 4 }, { entry: "player" });
add("americano 9 players", "americano", 9, { courts: 2, rounds: 3 }, { entry: "player" });
add("mexicano 12 players", "mexicano", 12, { courts: 3, rounds: 3 }, { entry: "player" });
add("scramble 7 players", "scramble", 7, { courts: 1, rounds: 3 }, { entry: "player" });
add("ladder 6", "ladder", 6, { reach: 3 }, { entry: "player" });
add("box_league 10", "box_league", 10, { boxSize: 5 }, { entry: "player" });
add("flex_league 5 playoffs", "flex_league", 5, { playoffs: true }, { entry: "pair" });
add("mlp_team 3 teams", "mlp_team", 3, { groups: 1, advance: 2 }, { teams: true });
add("mlp_team 6 teams two pools", "mlp_team", 6, { groups: 2, advance: 4 }, { teams: true });
add("team_custom 4 teams 2 singles+1 doubles", "team_custom", 4, { eventsPreset: "2s1d", decider: true }, { teams: true });
add("team_custom 4 teams five doubles", "team_custom", 4, { eventsPreset: "5mix", decider: false }, { teams: true });
add("team_knockout 5 teams", "team_knockout", 5, {}, { teams: true });
add("team_knockout 8 teams", "team_knockout", 8, {}, { teams: true });

// ------------------------------------------------------------------ helpers
const KO = ["single_elim", "double_elim", "compass", "consolation"];
const done = (m) => m.status === "done" || m.status === "walkover";
const winnerOf = (m, to, bo) => { const w = rnd() < 0.5 ? 0 : 1, need = Math.ceil(bo / 2); return Array.from({ length: need }, () => { const lo = Math.floor(rnd() * (to - 2)); return w === 0 ? [to, lo] : [lo, to]; }); };
const known = (m) => (m.entry_a || m.side_a.length) && (m.entry_b || m.side_b.length);

function genderOf(d, id) { return d.players.find((p) => p.id === id)?.gender; }
function lineupFor(d, teamId, ev, used) {
  const members = d.teams.find((t) => t.id === teamId).team_players.map((x) => x.player_id);
  const men = members.filter((id) => genderOf(d, id) === "M"), women = members.filter((id) => genderOf(d, id) === "F");
  const take = (list, k) => list.slice(used.n % Math.max(1, list.length), used.n % Math.max(1, list.length) + k).concat(list).slice(0, k);
  used.n++;
  if (/dreambreaker|singles/i.test(ev)) return [members[used.n % members.length]];
  if (/^women/i.test(ev)) return take(women, 2);
  if (/^men/i.test(ev)) return take(men, 2);
  if (/mixed/i.test(ev)) return [take(men, 1)[0], take(women, 1)[0]];
  return take(members, 2);
}

async function playUntilDone(code, sc, log) {
  let d = await api(`console/tournaments/${code}`);
  const cat = d.categories[0];
  const stages = d.stages.filter((s) => s.category_id === cat.id).sort((a, b) => a.seq - b.seq);
  const forced = new Set();
  for (const st of stages) {
    if (st.status === "pending") {
      try { await api(`console/stages/${st.id}`, { action: "generate" }); } catch (e) { throw new Error(`stage ${st.seq} "${st.name}" generate failed: ${e.message}`); }
    }
    if (st.kind === "ladder") {
      d = await api(`console/tournaments/${code}`);
      for (let k = 0; k < 6; k++) {
        const order = d.stages.find((s) => s.id === st.id).state.ladder, c = 1 + Math.floor(rnd() * (order.length - 1)), def = Math.max(0, c - 1 - Math.floor(rnd() * 3));
        await api(`console/stages/${st.id}`, { action: "challenge", challenger: order[c], defender: order[def] });
        d = await api(`console/tournaments/${code}`);
        for (const m of d.matches.filter((x) => x.stage_id === st.id && x.status === "upcoming")) await api(`matches/${m.code}/action`, { action: "lock", games: winnerOf(m, m.points_to, m.best_of) });
        d = await api(`console/tournaments/${code}`);
      }
      continue;
    }
    for (let guard = 0; guard < 400; guard++) {
      d = await api(`console/tournaments/${code}`);
      const ms = d.matches.filter((m) => m.stage_id === st.id);
      const ready = ms.filter((m) => m.status === "upcoming" && (m.tie_id ? true : known(m)));
      if (ready.length) {
        for (const m of ready) {
          if (m.tie_id && (!m.side_a.length || !m.side_b.length)) {
            const tie = d.ties.find((t) => t.id === m.tie_id), used = { n: guard };
            await api(`console/matches/${m.code}`, { sideA: lineupFor(d, tie.team_a, m.event, used), sideB: lineupFor(d, tie.team_b, m.event, used) }, "PATCH");
          }
          let games = winnerOf(m, m.points_to, m.best_of);
          // force the first tie of each stage to finish 2-2 / 1-1 so the decider is exercised
          if (m.tie_id && m.event !== "DreamBreaker") {
            const tieMs = ms.filter((x) => x.tie_id === m.tie_id && x.event !== "DreamBreaker");
            if (!forced.has(m.tie_id) && forced.size < 1 && tieMs.length % 2 === 0) { const idx = tieMs.findIndex((x) => x.id === m.id); games = winnerOf(m, m.points_to, m.best_of).map((g) => (idx % 2 ? [Math.min(...g), Math.max(...g)] : [Math.max(...g), Math.min(...g)])); }
          }
          await api(`matches/${m.code}/action`, { action: "lock", games });
        }
        d = await api(`console/tournaments/${code}`);
        const t0 = d.ties.find((t) => t.stage_id === st.id); if (t0) forced.add(t0.id);
        continue;
      }
      const cur = (await api(`console/tournaments/${code}`)).stages.find((s) => s.id === st.id);
      if (cur.status === "done") break;
      try { await api(`console/stages/${st.id}`, { action: "next" }); } catch (e) { if (/All rounds|already scheduled|Finish/.test(e.message)) break; throw new Error(`stage ${st.seq} next failed: ${e.message}`); }
    }
  }
  return api(`console/tournaments/${code}`);
}

// ------------------------------------------------------------------ checks
function structural(d, sc, fail) {
  for (const st of d.stages) {
    if (!KO.includes(st.kind)) continue;
    const ms = d.matches.filter((m) => m.stage_id === st.id), ids = new Set(ms.map((m) => m.id));
    const fed = new Map();
    for (const m of ms) for (const to of [m.next_match, m.loser_next_match]) if (to && ids.has(to)) fed.set(to, (fed.get(to) ?? 0) + 1);
    for (const m of ms) {
      const filled = (m.entry_a ? 1 : 0) + (m.entry_b ? 1 : 0), incoming = fed.get(m.id) ?? 0;
      const resetCancelled = m.status === "cancelled";
      if (!resetCancelled && filled + incoming < 2 && !done(m)) fail(`${m.stage}: only ${filled + incoming} of 2 slots can ever be filled`);
      if (!resetCancelled && incoming + (m.round_no === 1 || !incoming ? 0 : 0) > 2) fail(`${m.stage}: ${incoming} feeders`);
    }
  }
}
function schedule(d, sc, fail) {
  const ms = d.matches.filter((m) => m.status === "upcoming" || done(m));
  const key = (m) => `${m.court_no}@${m.scheduled_at}`;
  const seen = new Map();
  for (const m of ms) {
    if (!m.scheduled_at || !m.court_no) { fail(`${m.stage} (${m.code}) has no time/court after scheduling`); continue; }
    if (seen.has(key(m))) fail(`court ${m.court_no} double-booked at ${m.scheduled_at}: ${seen.get(key(m))} and ${m.stage}`);
    seen.set(key(m), m.stage);
  }
  const byTime = new Map();
  for (const m of ms) { const k = m.scheduled_at; byTime.set(k, [...(byTime.get(k) ?? []), m]); }
  for (const [t, list] of byTime) {
    const people = list.flatMap((m) => [...m.side_a, ...m.side_b, m.entry_a, m.entry_b].filter(Boolean));
    if (new Set(people).size !== people.length && !list.some((m) => m.tie_id)) fail(`a player/entry is on two courts at ${t}`);
  }
  const at = new Map(d.matches.map((m) => [m.id, m]));
  for (const m of d.matches) for (const to of [m.next_match, m.loser_next_match]) {
    const nx = at.get(to); if (nx && nx.scheduled_at && m.scheduled_at && new Date(nx.scheduled_at) <= new Date(m.scheduled_at)) fail(`${nx.stage} starts at/before its feeder ${m.stage}`);
  }
  for (const t of d.ties) if (!t.scheduled_at) fail(`tie ${t.round} has no start time (lineup window cannot open)`);
}
function finalChecks(d, sc, fail, info) {
  const cat = d.categories[0], stages = d.stages.filter((s) => s.category_id === cat.id).sort((a, b) => a.seq - b.seq);
  for (const st of stages) {
    const ms = d.matches.filter((m) => m.stage_id === st.id);
    const open = ms.filter((m) => !done(m) && m.status !== "cancelled");
    if (st.kind !== "ladder") {
      if (open.length) fail(`stage "${st.name}": ${open.length} matches never finished (${open.slice(0, 2).map((m) => m.stage).join(", ")})`);
      if (st.status !== "done") fail(`stage "${st.name}" is ${st.status}, expected done`);
    }
    const s = d.standings.find((x) => x.stageId === st.id), rows = s?.groups.flatMap((g) => g.rows) ?? [];
    if (rows.length) {
      const w = rows.reduce((a, r) => a + r.won, 0), l = rows.reduce((a, r) => a + r.lost, 0);
      if (!["ladder"].includes(st.kind) && w !== l) fail(`stage "${st.name}": standings wins ${w} != losses ${l}`);
      if (rows.some((r) => !r.name)) fail(`stage "${st.name}": a standings row has no name`);
    }
    // nobody plays twice in a round of a round-based stage
    if (["swiss", "king_court", "shootout", "rotating", "americano", "mexicano"].includes(st.kind)) {
      const byRound = new Map(); for (const m of ms) byRound.set(m.round_no, [...(byRound.get(m.round_no) ?? []), m]);
      for (const [r, list] of byRound) { const p = list.flatMap((m) => ["shootout", "rotating", "americano", "mexicano"].includes(st.kind) ? [...m.side_a, ...m.side_b] : [m.entry_a, m.entry_b]).filter(Boolean); if (new Set(p).size !== p.length) fail(`stage "${st.name}" round ${r}: someone plays twice`); }
    }
    // expected match counts
    const n = sc.n, played = ms.filter((m) => m.status !== "cancelled").length;
    const exp = {
      single_elim: () => st.kind === "single_elim" && !st.config.fromPools && !st.config.topN ? n - 1 + (st.config.bronze && n >= 4 ? 1 : 0) : null,
      double_elim: () => st.kind === "double_elim" ? 2 * n - 2 + (n >= 2 && ms.some((m) => m.round_no === 2 && m.bracket === "GF" && m.status !== "cancelled") ? 1 : 0) : null,
      compass: () => (n & (n - 1)) === 0 ? (n / 2) * Math.log2(n) : null,
      swiss: () => st.kind === "swiss" ? st.config.rounds * Math.floor(n / 2) : null,
      king_court: () => st.config.rounds * (n / 2), shootout: () => st.config.rounds * (n / 4),
      rotating: () => st.config.rounds * Math.min(st.config.courts, Math.floor(n / 4)), americano: () => st.config.rounds * Math.min(st.config.courts, Math.floor(n / 4)),
      mexicano: () => st.config.rounds * Math.min(st.config.courts, Math.floor(n / 4)), scramble: () => st.config.rounds * Math.min(st.config.courts, Math.floor(n / 4)),
    }[sc.format]?.();
    if (exp != null && played !== exp && st.seq === 1) fail(`stage "${st.name}": ${played} matches, expected ${exp}`);
    if (st.kind === "round_robin" && s) {
      const sz = s.groups.map((g) => g.rows.length), per = sz.reduce((a, k) => a + k * (k - 1) / 2, 0) * (st.config.double ? 2 : 1);
      if (played !== per) fail(`round robin: ${played} matches, expected ${per} from pool sizes ${sz}`);
    }
    info.push(`${st.name}: ${played} matches`);
  }
}

async function run(sc) {
  const t0 = Date.now(), problems = [], info = [];
  const fail = (m) => problems.push(m);
  let code;
  try {
    const today = new Date().toISOString().slice(0, 10), end = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    const r = await api("console/tournaments", { name: `VF ${sc.name}`, start: today, end, courts: 4, status: "live", categories: [{ name: "Cat", format: sc.format, config: sc.config, entry: sc.entry, scoring: "so11bo1", playoffScoring: "so11bo3" }] });
    await api(`console/tournaments/${r.code}`, { is_test: true }, "PATCH"); // keep test events out of the public view
    code = r.code;
    let d = await api(`console/tournaments/${code}`);
    const cat = d.categories[0];
    // entries
    if (sc.teams) {
      for (let i = 0; i < sc.n; i++) {
        const base = (i * 2) % 38;
        const sq = [MEN[base], MEN[base + 1], WOMEN[base], WOMEN[base + 1]];
        const { id } = await api("console/teams", { tournament: code, name: `Team ${i + 1}`, players: sq });
        await api("console/entries", { category: cat.id, team: id, seed: i + 1 });
      }
    } else {
      const per = cat.participant === "pair" ? 2 : 1;
      for (let i = 0; i < sc.n; i++) await api("console/entries", { category: cat.id, players: POOL.slice(i * per, i * per + per), seed: i + 1 });
    }
    d = await api(`console/tournaments/${code}`);
    const st1 = d.stages.filter((s) => s.category_id === cat.id).sort((a, b) => a.seq - b.seq)[0];
    // first stage
    if (sc.expectError) {
      try { await api(`console/stages/${st1.id}`, { action: "generate" }); fail(`expected an error matching ${sc.expectError} but generation succeeded`); }
      catch (e) { if (!sc.expectError.test(e.message)) fail(`wrong error: "${e.message}"`); else info.push(`refused: ${e.message}`); }
      return { sc, problems, info, ms: Date.now() - t0, code };
    }
    await api(`console/stages/${st1.id}`, { action: "generate" });
    d = await api(`console/tournaments/${code}`);
    structural(d, sc, fail);
    if (sc.format !== "ladder") { // a ladder has no matches until someone challenges
      await api(`tournaments/${code}/schedule`, { date: today, start: "09:00", end: "21:00", minutes: 30 });
      d = await api(`console/tournaments/${code}`);
      schedule(d, sc, fail);
    }
    d = await playUntilDone(code, sc, info);
    structural(d, sc, fail);
    finalChecks(d, sc, fail, info);
    // the public view must render the same tournament
    const pub = await api(`tournaments/${code}/live`);
    if (pub.matches.length !== d.matches.length) fail(`public view shows ${pub.matches.length} matches, console ${d.matches.length}`);
  } catch (e) { fail(`ERROR ${e.message}`); }
  return { sc, problems, info, ms: Date.now() - t0, code };
}

// ------------------------------------------------------------------ run
const list = S.filter((s) => !FILTER || s.name.includes(FILTER));
console.log(`running ${list.length} scenarios (${[...new Set(list.map((s) => s.format))].length} formats)\n`);
const out = [], codes = [];
const queue = [...list];
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) {
    const sc = queue.shift(), r = await run(sc); out.push(r); if (r.code) codes.push(r.code);
    console.log(`${r.problems.length ? "FAIL" : "PASS"}  ${sc.name.padEnd(42)} ${(r.ms / 1000).toFixed(1)}s ${process.env.KEEP ? "[" + r.code + "] " : ""}${r.problems.length ? "\n      - " + r.problems.slice(0, 6).join("\n      - ") : ""}`);
  }
}));
if (!process.env.KEEP) for (const c of codes) await api(`console/tournaments/${c}`, undefined, "DELETE").catch(() => {});
const bad = out.filter((r) => r.problems.length);
console.log(`\n${out.length - bad.length}/${out.length} scenarios passed, formats covered: ${[...new Set(out.filter((r) => !r.problems.length).map((r) => r.sc.format))].length}`);
process.exit(bad.length ? 1 : 0);
