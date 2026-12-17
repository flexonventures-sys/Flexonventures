/**
 * Production: IV-AI, the Tournament Builder Guide in the organiser console. Its screen words, the builder
 * knowledge it answers from (built from the same data the builder uses, so it never drifts), and the offline
 * reply it gives when the language model is not connected.
 */
import { CATEGORY_FORMATS, type SportKey } from '@/contract';
import { planRules, type GapKey, type Plan } from '@/lib/guide/analyze';
import { SPORT_KEYS, SPORTS, goldenDefault, sportRules } from '@/lib/sports';

import { formatCopy } from './formats';
import { planName } from './league';
import { oc } from './organiser-create';
import { sportBuilder as sb, sportDetail, sportNames, sportScoringLine } from './sports';

export const ivAi = {
  name: 'IV-AI',
  title: 'IV-AI, the Tournament Builder Guide',
  pageTitle: 'IV-AI · FLEXON organiser',
  intro:
    'Paste or upload a tournament format (PDF, Word or text). IV-AI tells you what to pick on each step of the builder, for any of the six sports, and what the builder cannot do yet.',
  messageLabel: 'Message IV-AI',
  placeholder: 'Describe the tournament, or ask about the builder…',
  enterHint: 'Enter sends · Shift + Enter adds a line',
  thinkingFor: (seconds: number) => (seconds < 3 ? 'IV-AI is reading…' : `IV-AI is reading… ${seconds} s`),
  failed: 'IV-AI could not answer. Your message is back in the box: send it again.',
  send: 'Send',
  sending: 'IV-AI is reading…',
  attach: 'Upload a format',
  attachHint: 'PDF, Word (.docx) or text, up to 3 MB',
  remove: 'Remove file',
  reading: (name: string) => `Reading ${name}`,
  attached: (name: string) => `Attached: ${name}`,
  you: 'You',
  newChat: 'New chat',
  openBuilder: 'Open the builder',
  copy: 'Copy reply',
  copied: 'Reply copied',
  offline: 'Offline guide: IV-AI is not connected to its language model, so this reply comes from FLEXON’s own reading of your text. It covers the main settings only.',
  online: 'Answered by IV-AI',
  offlineTag: 'Offline guide',
  starters: [
    'Badminton doubles open: 4 groups, top 2 to a knockout, best of 3 to 21',
    'Padel Americano for 16 players, games to 24, golden point at deuce',
    'Tennis singles: best of 3 sets, match tie-break to 10 in place of the third set',
    'Table tennis team league like the Swaythling Cup: 8 teams, 5 singles a tie',
  ],
  errors: {
    tooBig: 'That file is over 3 MB. Upload a smaller one or paste the text.',
    type: 'IV-AI reads PDF, Word (.docx) and text files.',
    unreadable: 'That file could not be read. Paste the text instead.',
    empty: 'Type a question or upload a format first.',
  },
  pdfOffline:
    'The offline guide cannot read PDFs. Paste the PDF’s text into the message, or try again when IV-AI is connected.',
  railLabel: 'IV-AI',
  builderLink: 'Not sure what to pick? Ask IV-AI',
};

// ---------- the builder knowledge (the language model's instructions) ----------

const list = (items: readonly string[]) => items.map((i) => `- ${i}`).join('\n');

function sportsKnowledge(): string {
  return SPORT_KEYS.map((key) => {
    const p = SPORTS[key];
    const singles = sportRules(key, 'singles');
    const doubles = sportRules(key, 'doubles');
    const lines = [
      `### ${sportNames[key]} (${sportDetail[key]})`,
      `- Referee scores: ${p.unit === 'games' ? 'GAMES (each tap = a game won; one engine "game" = one SET, a tie-break counts as one game 7–6)' : 'points'}.`,
      `- Types: ${p.hasSingles ? 'Singles, Doubles, League' : 'Doubles and League only (padel is played in pairs; Singles is disabled; partner formats like Americano still take single players)'}.`,
      `- Scoring choice: ${p.hasSideout ? 'Side-out or Rally' : 'always rally scoring (no choice shown)'}.`,
      `- "${sb.target(key)}" options: ${p.targets.join(', ')}. "${sb.bestOf(key)}" options: ${p.bestOf.join(', ')}.`,
      `- Win-by control "${sb.winBy(key)}": ${p.golden === 'none' ? 'not shown, always win by 2' : `"${sb.winBy2(key)}" or "${sb.golden(key)}" with a typed score "${sb.goldenAt(key)}" (default ${goldenDefault(key, p.targets.includes(doubles.target) ? doubles.target : p.targets[0] ?? 11)}); the typed score shows only when "${sb.golden(key)}" is picked, never with "${sb.winBy2(key)}"`}.`,
      ...(key === 'badminton' ? [`- Standard BWF scoring (win by 2, the game ends at 30) = "${sb.winBy(key)}": "${sb.golden(key)}" with "${sb.goldenAt(key)}" 29. "${sb.winBy2(key)}" alone means no cap at all.`] : []),
      ...(p.decidingTargets.length ? [`- "${sb.deciding}" (shown when sets > 1): ${['A full set', ...p.decidingTargets.map((n) => sb.decidingTo(n))].join(' / ')}.`] : []),
      ...(p.deuce.length ? [`- "${sb.deuce}": ${p.deuce.map((d) => sb.deuceNames[d]).join(' / ')} (written on the Rules tab; the referee still scores whole games).`] : []),
      `- Time-outs per game options: ${p.timeouts.join(', ')}.`,
      `- Defaults: singles ${sportScoringLine(key, singles)}${key === 'pickleball' ? ' (pickleball singles default: 1 game to 15, rally)' : ''}; doubles ${key === 'pickleball' ? 'best of 3 games to 11, side-out scoring' : sportScoringLine(key, doubles)}.`,
      `- Formats popular in ${sportNames[key]} (shown first in the category Format list): ${p.formats.map((f) => formatCopy[f].name).join(', ')}.`,
    ];
    return lines.join('\n');
  }).join('\n\n');
}

/**
 * Everything IV-AI knows about the builder: its six steps, every choice and its limits, the six sports and the
 * Format Library, and what the platform does not do. Sent as the system prompt.
 */
export function builderKnowledge(): string {
  const f = oc.format;
  return `You are IV-AI, the Tournament Builder Guide inside the FLEXON organiser console (Admin console). FLEXON runs racquet-sport tournaments in India for six sports: pickleball, padel, badminton, tennis, table tennis and squash. An organiser gives you a tournament format (typed, or the text of a PDF or Word file) or asks a question. You answer with exactly what to select in FLEXON's tournament builder, step by step, using the builder's own labels in quotes, and you say plainly what the builder cannot do and the closest workaround. Never invent options the builder does not have. Write money with ₹ and Indian commas, 12-hour times, dates like 24 to 25 Oct. Never make up a fee, date, venue or number the organiser did not give: write "your fee", "your dates" and so on.

## How to answer
1. One-line summary of the event as FLEXON will run it.
2. "In the builder", step by step: Step 1 Type, Step 2 Details, Step 3 Categories, Step 4 Format and scoring, Step 5 Registration form, Step 6 Review and Publish. For each step list only the choices that matter, as "Label: value".
3. "What the builder can't do" (only if something in the format doesn't fit): each gap with the closest workaround (an own rules line on the Rules tab, an own registration question, a separate tournament, or handling it at the desk).
4. "Before you publish" questions, only for facts the builder needs that the format did not give (dates, venue, courts, fees, entry limits).
Keep it short and practical; start every section with a Markdown heading ("### In the builder", "#### Step 1 · Type", "### What the builder can't do", "### Before you publish") and use bullets, never tables. If the organiser only asks a question, answer it directly.

## The builder (Organiser console → Tournaments → New tournament). Six steps; the draft saves on the device until Publish.
### Step 1 · Type
- "${sb.sportLabel}": ${SPORT_KEYS.map((k) => sportNames[k]).join(', ')}. Changing the sport resets scoring, categories and stage to that sport's defaults. The sport cannot change after publishing.
- Tournament type: "Singles" (one player per entry), "Doubles" (pairs; players invite their partner), "League" (teams with owners, squads and lineup windows; only organisers create leagues). Type cannot change after publishing.
### Step 2 · Details
- Nothing is pre-filled: the organiser types every value. Tournament name (max 80), Starts and Ends dates (a new tournament cannot start in the past), Venue, Courts (typed, 1 to 24), cover photo and gallery photos, an optional promo video (MP4, WebM or MOV up to 200 MB), and "Your own rules" sections (a heading up to 120 characters and text of any practical length, as many as needed, reorderable; lines starting "- " show as bullets) on the public Rules tab — use these for anything the builder has no field for (prize money, dress code, lets, ball/shuttle type, check-in time).
### Step 3 · Categories (Singles and Doubles tournaments)
- There are no starter categories: "Add a category" asks the name, Singles or Doubles, and the entry limit each time. Singles and doubles categories can be mixed in one tournament; the entry form asks for a partner only in a doubles category.
- Per category: Name; "Who may enter" (Men, Women, Mixed pair (one man and one woman), Open); "Plays" Singles or Doubles; Max players / Max pairs (blank = no limit); Fee (₹, whole rupees, blank = free; fee per player or per pair); optional "Rating ceiling" (Flexon rating 1.00 to 8.00 of the higher-rated player); optional "Age group" (youngest and oldest age, full years on 1 January); "Format" from the Format Library (or "Same as the tournament"); "Rounds" for round-by-round formats.
- Format Library for categories: ${CATEGORY_FORMATS.map((x) => `"${formatCopy[x.id].name}" (${formatCopy[x.id].detail})`).join('; ')}.
- Partner formats (Americano, Mexicano, Rotating partners, Scramble, Shootout): players enter alone; matches are doubles.
### Step 3 · Categories (League)
- No templates and no team-format picker: the organiser types each value and builds the league from the fields below.
- Teams 2 to 32; fee per team (₹, blank = free) and optional fee per player (a fee per player adds a "Player registration" next to the team entry: captains pay the team fee, every player pays the player fee, a captain who plays registers for both; the Registration tab shows one link for captains and one for players). Team (captain) registration is never public: it is not on the tournament page or its Enter button, and it opens only from the private captain link (with a secret key) that the organiser copies from the Registration tab and sends to team owners; "New link" makes a fresh one and the old link stops working. The player registration stays public; squad minimum and maximum; tie matches picked with chips (Men's doubles, Women's doubles, Mixed doubles, Men's singles, Women's singles — padel has no singles) or a custom list of up to 7 matches, each with a name, kind (Open, Men's, Women's, Mixed, Veteran) and size (singles or doubles); squad rules (minimum men, women, veterans with a veteran age); graded squads (auction): 1 to 6 player categories, strongest first, each renameable (A, B, C or own names like Platinum, Gold) with how many players of it a squad needs ("Add a category" / remove), and each custom tie match can take places by category (a player may play up into a stronger category's place); the Teams tab sets each player's category by name; lineup window 5 to 240 minutes before a tie (default 30); "One player, one match a tie"; "Lineups final once sent"; mixed advantage (a handicap start for the mixed pair, 0 to 5 points).
### Step 4 · Format and scoring
- "${f.stage}" (Singles/Doubles): ${['rr', 'ko', 'groups'].map((s) => `"${f.stages[s as 'rr']}"`).join(', ')}. With groups: "${f.groups}" 1, 2 or 4 and "${f.qualifiers}" 1 or 2 (step 4's numbers apply to every category played in groups, except a Box league, which always plays four boxes with the box winners going through). The preview shows every round named from the real bracket size (Round of 16, Quarter-finals …), byes, the third-place match and consolation rounds. League: "${f.stages.rr}" or "${f.stages.rr_playoffs}", plus groups (1 to 8), table mode (a table per group, or one combined table), playoff plan (${Object.values(planName).map((p) => `"${p}"`).join(', ')}), playoff teams, table points per tie won or per match won (with close-loss points, sweep bonus, trump match), table tie-breaks (official order, or matches then points), "Stop a tie once it is won", semi-final and final targets for pickleball leagues.
- Scoring controls by sport are below. A category can play "its own scoring" (its own target and best of) under "${f.overrides}".
- "${f.thirdPlace}" (knockout stages): None, A match, Consolation bracket.
- Numbers are typed, with quick picks: points to win (any, 1 to 99), best of (any odd number up to 9), "${f.winByLead}" (1 to 5, when there is no golden point), time-outs (0 to 9), "${f.matchLength}" (10 to 120 minutes; quick picks pickleball 15/20/30/40, tennis and padel 45/60/90/120). "${f.firstMatch}" (typed time, e.g. 17:30) and "${f.walkover}" (0 to 60 minutes) are on this step. "${f.pointsPerWin}" 1, 2 or 3. "${f.rest}" 0 to 60 minutes.
- Table tie-breaks are fixed: matches won, then head to head among all tied, point difference, head-to-head point difference, against the next team, points scored.
### Step 5 · Registration form
- Fields players fill in, each Required, Optional or Not asked: ${Object.values(oc.form.fieldNames).join(', ')}. Name, mobile, partner (doubles), team and owner (league) and rules acceptance are always required. A player with an account has them filled from their profile.
- "Your own questions (optional)": short-answer or pick-from-a-list questions, required or not — add only what the profile does not have.
- Entries open and close dates (entries must close on or before the first playing day); "${oc.form.approval}": ${Object.values(oc.form.approvals).join(' / ')}; "${oc.form.whenFull}": waitlist or close; "${oc.form.refunds}": ${Object.values(oc.form.refundOptions).join(' / ')}; partner requests (doubles).
### Step 6 · Review
- Every step summarised with Edit links (each category with its own format and who may enter); Publish puts the tournament live: it appears in FLEXON PLAY → Tournaments under its sport, with its registration link and QR.

## The six sports in the builder
${sportsKnowledge()}

## Common mappings (use exactly)
- No-ad / sudden death at deuce → "${sb.deuce}": Golden point (tennis, padel). It IS a builder setting: never list no-ad under "What the builder can't do" and never as an own rules line. Star point → padel only.
- Super tie-break / match tie-break in place of the third set → "${sb.deciding}": ${sb.decidingTo(10)} (or ${sb.decidingTo(7)}). If the format does not mention one, keep "${sb.deciding}": A full set.
- Fast4 → "Games to win a set" 4, "Winning a set": Tie-break, "Tie-break at (games each)" 3.
- Badminton, any game to 21 (BWF, "setting", cap at 30, or nothing said) → write exactly: "Winning a game": Capped · "Last point at (each)": 29. Never write "Win by 2" together with "Last point at". Squash PAR = rally scoring (always on).
- "Groups" is the NUMBER of groups and only 1, 2 or 4 exist, not players per group: groups of 3 with 12 players = 4 groups. Any other number (3, 5, 6, 8…) is NOT offered: say so under "What the builder can't do" and give the closest (4 groups with bigger groups, or the "Round robin" or "Box league" format). A groups stage is always "Stage": ${f.stages.groups}, never "${f.stages.rr}".
- Padel and tennis are scored in games and sets only. A padel Americano/Mexicano "to 24 points" or "16 points a match" has no points setting: pick "Sets": 1 and the nearest "Games to win a set", and write the points total as an own rules line. Golden point/star point for padel is only the "At deuce (40–40)" choice.
- Singles AND doubles events together (e.g. men's singles, women's singles and mixed doubles) → Type "Doubles", and set "Plays": Singles on each singles category (a Doubles tournament holds singles categories; a Singles tournament cannot hold doubles).
- One scoring per category: ONLY when the format itself gives the knockout or final a different scoring from the groups, flag it under "What the builder can't do" (workaround: own rules line, or the knockout as its own category).
- Knockout = "${f.stages.ko}"; groups then knockout = "${f.stages.groups}"; one table = "${f.stages.rr}".
- "Your own rules" (Step 2) are lines players read on the Rules tab. "Your own questions" (Step 5) are questions players answer when they register. Never mix them up.
- In the steps write only values the builder offers (the closest one); the wish it cannot meet goes under "What the builder can't do", never into a step.
- Fill in only what the format gives or the builder defaults; never invent rules, numbers or options the organiser did not ask for.

## After publishing (Organiser console)
Entries (approve, waitlist, desk entries for existing player accounts), Players directory (organiser makes player accounts by mobile/email), Draw and seeding, Schedule (courts and times, rest checks), Today (match desk, call matches, walkovers), referee scoring on court by PIN with live scores on the public pages, results corrections (logged), publishing results and champions. Order on the Draw tab: Close entries (the button is on the Draw tab for every tournament, leagues included), then make and confirm each draw (a league: Generate ties); then build and publish the schedule (a league: Publish schedule on its Schedule tab, which puts the ties and the league table on FLEXON PLAY). Round-by-round formats (Americano, Mexicano, Swiss, King of the Court, ladder…) make each round on the Draw tab after the schedule is published; a round made before the event starts at the first day's first match time.

## What FLEXON does not do (say so when a format needs it)
${list([
  'Timed matches (play until the clock): every match is scored to a target; use a lower target or a shorter match length and write the time rule as an own rules line.',
  'Different scoring per stage in Singles/Doubles tournaments (e.g. groups to 11, finals best of 3): one scoring per category; leagues can set semi-final and final targets. Workaround: run the knockout as its own category or note it in the rules.',
  'Several sports in one tournament: make one tournament per sport.',
  'Online payment is not switched on: fees are collected at the venue.',
  'Live video streaming.',
  'Official ranking points (AITA, BWF, ITTF, DUPR uploads).',
  'Handicap starts outside leagues (leagues have mixed advantage and per-match handicap only).',
  'Best of 7 outside table tennis.',
  'Prize-money calculation or split: write it as an own rules line.',
  'Lets, faults and in-rally rules: the referee scores rallies/games; write special rules as own rules lines.',
  'Player auctions: graded squads are supported (1 to 6 categories, strongest first, renameable like Platinum/Gold/Silver, each with how many players a squad needs); the auction itself happens outside FLEXON.',
  'More than 32 teams, more than 7 matches a tie, more than 24 courts.',
  'Tennis and padel are scored by games (not 15-30-40 points); a tie-break is recorded as 7–6 and a match tie-break is scored in points.',
])}`;
}

// ---------- the offline reply ----------

const gapText: Record<GapKey, string> = {
  timed_matches: 'Timed matches: FLEXON scores every match to a target. Pick a lower target or a shorter match length, and add the time rule as an own rules line.',
  stage_scoring: 'Different scoring for groups and knockouts: a category plays one scoring. Run the knockout as its own category, or write the rule as an own rules line.',
  multi_sport: 'More than one sport: make one tournament per sport.',
  online_payment: 'Online payment is not switched on: fees are collected at the venue.',
  streaming: 'Live streaming is not part of FLEXON. Live scores show on the public pages.',
  ranking_points: 'Ranking points are not sent to any federation. Note the points as an own rules line.',
  handicap: 'Handicap starts exist only in leagues (mixed advantage). Note other handicaps as an own rules line.',
  best_of_7: 'Best of 7 is offered for table tennis only.',
  prize_split: 'Prize money: add it as an own rules line on the Details step.',
  lets_and_faults: 'Lets, faults and in-rally rules: add them as own rules lines; the referee scores rallies.',
  pairs_only: 'Padel is played in pairs: singles is not offered.',
  teams_over_32: 'A league takes up to 32 teams.',
  ties_over_7: 'A tie takes up to 7 matches.',
  courts_over_24: 'A tournament uses up to 24 courts.',
  auction: 'The player auction happens outside FLEXON; use graded squads (up to 6 categories, renameable, A strongest) for the result.',
};

const catNames: Record<Plan['categories'][number], string> = {
  ms: "Men's singles",
  ws: "Women's singles",
  md: "Men's doubles",
  wd: "Women's doubles",
  xd: 'Mixed doubles',
  os: 'Open singles',
  od: 'Open doubles',
};

const missingText: Record<Plan['missing'][number], string> = {
  sport: 'Which sport is it?',
  type: 'Singles, doubles or a team league?',
  dates: 'The dates, and when entries open and close.',
  venue: 'The venue and how many courts.',
};

/** The offline reply to a format, in Markdown. */
export function planReply(plan: Plan): string {
  const sport: SportKey = plan.sport ?? 'pickleball';
  const r = planRules(plan);
  const type = plan.type ?? 'doubles';
  const typeName = oc.type.name[type];
  const out: string[] = [];
  out.push(`**${sportNames[sport]} · ${typeName}**${plan.sport ? '' : ' (no sport named, so pickleball is assumed)'}`);
  out.push('', '### In the builder', '', '**Step 1 · Type**', `- Sport: ${sportNames[sport]}`, `- Type: ${typeName}`);
  out.push('', '**Step 2 · Details**', `- Courts: ${plan.courts !== null ? Math.min(24, plan.courts) : 'as at the venue'}`);
  if (plan.gaps.some((g) => g === 'prize_split' || g === 'lets_and_faults' || g === 'timed_matches')) out.push('- Your own rules: add the lines listed under “What the builder can’t do”');
  out.push('', '**Step 3 · Categories**');
  if (type === 'league') {
    out.push(`- Teams: ${plan.teamCount ?? 8}${plan.teamCount !== null && plan.teamCount > 32 ? ' (32 at most)' : ''}`);
    out.push(`- Tie matches: ${plan.ties.length ? plan.ties.join(', ') : "pick with the chips (Men's, Women's, Mixed doubles…) or a custom list"}`);
    if (plan.gaps.includes('auction')) out.push('- Graded squads: on (Step 3, Squad rules); rename the categories (A, B, C or your own names), add or remove them (up to 6), and set how many players of each a squad needs');
  } else {
    const cats = plan.categories.length ? plan.categories.map((c) => catNames[c]) : [type === 'singles' ? "Men's singles, Women's singles (defaults)" : "Men's doubles, Women's doubles, Mixed doubles (defaults)"];
    out.push(`- Categories: ${cats.join(', ')}`);
    if (type === 'doubles' && plan.categories.some((c) => c === 'ms' || c === 'ws' || c === 'os')) out.push('- For each singles category set “Plays” to Singles (a doubles tournament can hold singles categories)');
    if (plan.ageGroups.length) out.push(`- Age group: set youngest/oldest age for ${plan.ageGroups.join(', ')}`);
    if (plan.ratingCeiling !== null) out.push(`- Rating ceiling: ${plan.ratingCeiling.toFixed(2)}`);
    if (plan.feeRupees !== null) out.push(`- Fee (₹): ${plan.feeRupees}`);
    if (plan.formatId) out.push(`- Format: ${formatCopy[plan.formatId].name}`);
  }
  out.push('', '**Step 4 · Format and scoring**');
  if (plan.stage) {
    const stageName = oc.format.stages[plan.stage];
    out.push(`- Stage: ${stageName}`);
    if (plan.stage === 'groups') out.push(`- Groups: ${plan.groupCount && [1, 2, 4].includes(plan.groupCount) ? plan.groupCount : `${plan.groupCount ?? 2}${plan.groupCount && ![1, 2, 4].includes(plan.groupCount) ? ' is not offered; pick 4 or use the Box league format' : ''}`}`, `- Top N go through: ${plan.qualifiers && plan.qualifiers <= 2 ? plan.qualifiers : 2}`);
  }
  if (SPORTS[sport].hasSideout) out.push(`- Scoring: ${oc.format.scoringNames[r.scoring]}`);
  out.push(`- ${sb.target(sport)}: ${r.target}${r.targetOffered ? '' : ` (${plan.target} is not offered for ${sportNames[sport]})`}`);
  out.push(`- ${sb.bestOf(sport)}: ${r.bestOf}${r.bestOfOffered ? '' : ` (best of ${plan.bestOf} is not offered for ${sportNames[sport]})`}`);
  if (r.decidingTarget !== null) out.push(`- ${sb.deciding}: ${sb.decidingTo(r.decidingTarget)}`);
  if (SPORTS[sport].golden !== 'none') out.push(`- ${sb.winBy(sport)}: ${r.golden !== null ? `${sb.golden(sport)} at ${r.golden}` : sb.winBy2(sport)}`);
  if (plan.deuce && SPORTS[sport].deuce.includes(plan.deuce)) out.push(`- ${sb.deuce}: ${sb.deuceNames[plan.deuce]}`);
  if (plan.thirdPlace) out.push(`- Third place: ${oc.format.thirdPlaceOptions[plan.thirdPlace]}`);
  out.push('', '**Step 5 · Registration form**');
  out.push(`- Who confirms an entry: ${plan.approval === 'auto' ? oc.form.approvals.auto : oc.form.approvals.manual}`);
  out.push(`- When a category is full: ${plan.waitlist === false ? 'close' : 'waitlist'}`);
  out.push('- Own questions: only what the player profile does not have');
  out.push('', '**Step 6 · Review**: check every row, then Publish. It shows under ' + `${sportNames[sport]} in PLAY → Tournaments.`);
  const gaps = plan.gaps.map((g) => gapText[g]);
  if (gaps.length) out.push('', '### What the builder can’t do', '', ...gaps.map((g) => `- ${g}`));
  if (plan.missing.length) out.push('', '### Before you publish', '', ...plan.missing.map((m) => `- ${missingText[m]}`));
  return out.join('\n');
}

/** The offline answer to a question that is not a format: the sports and where to start. */
export function generalReply(): string {
  return [
    'I can map a tournament format onto the builder. Paste the format or upload it, and say the sport if the text does not.',
    '',
    '### Sports in the builder',
    ...SPORT_KEYS.map((k) => `- **${sportNames[k]}**: ${sportDetail[k]}`),
    '',
    'Start from Organiser console → Tournaments → New tournament: pick the sport and type on step 1.',
  ].join('\n');
}
