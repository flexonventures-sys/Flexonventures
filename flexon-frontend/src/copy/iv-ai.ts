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
import { coverage, planInstructions, webAppGuide } from './iv-ai-guide';
import { oc } from './organiser-create';
import { sportBuilder as sb, sportDetail, sportNames, sportScoringLine } from './sports';

/** How the text of a handbook read off pictures opens (`features/organiser/guide/pdf.ts`). */
export const READ_OFF_PICTURES = '(Some pages were read off pictures';

export const ivAi = {
  name: 'IV-AI',
  title: 'Tournament Builder Guide',
  pageTitle: 'IV-AI · FLEXON organiser',
  heroTitle: 'What are you running?',
  intro: 'Describe a tournament or upload its handbook. The builder is filled in for you to check, and you are told plainly what it cannot do.',
  messageLabel: 'Message IV-AI',
  placeholder: 'Describe your tournament',
  enterHint: 'Enter sends, Shift + Enter adds a line',
  thinking: ['Reading your format', 'Matching it to the builder', 'Checking what the builder cannot do', 'Writing it up'],
  seconds: (n: number) => `${n} s`,
  slow: 'A long handbook can take up to a minute.',
  failed: 'IV-AI could not answer. Your message is back in the box: send it again.',
  send: 'Send',
  sending: 'IV-AI is reading',
  attach: 'Add a file',
  attachHint: 'PDF, Word (.docx) or text, up to 10 MB',
  drop: 'Drop the handbook here',
  remove: 'Remove file',
  reading: (name: string) => `Reading ${name}`,
  readingPage: (page: number, of: number) => `Page ${page} of ${of}`,
  attached: (name: string) => `Attached: ${name}`,
  fileFacts: (pages: number, pictures: number) =>
    pages === 0 ? 'Text' : `${pages} ${pages === 1 ? 'page' : 'pages'}${pictures > 0 ? `, ${pictures} read as ${pictures === 1 ? 'a picture' : 'pictures'}` : ''}`,
  fileCut: (read: number, of: number) => `The first ${read} of ${of} pages will be read.`,
  you: 'You',
  newChat: 'New chat',
  openBuilder: 'Open the builder',
  copy: 'Copy',
  copied: 'Copied',
  offline: 'IV-AI is busy right now, so this is FLEXON’s own quick reading. It covers the main settings only: ask again in a minute for the full answer.',
  offlineTag: 'Offline guide',
  sportsLabel: 'Start with a sport',
  sportPrompt: (sport: string) => `I want to run a ${sport.toLowerCase()} tournament. What are my options in the builder, and what do you need from me to set it up?`,
  tasksLabel: 'Or ask',
  tasks: [
    { label: 'Turn a handbook into a tournament', prompt: '', upload: true },
    { label: 'Can the builder do my format?', prompt: 'Which tournament formats and rules can the builder do for each of the six sports, and what can it not do?', upload: false },
    { label: 'What do I do after publishing?', prompt: 'What do I do after publishing, step by step, from entries to champions?', upload: false },
    { label: 'Run a team league with an auction', prompt: 'How do I set up a team league with squads by category, group stages, playoffs and a player auction?', upload: false },
  ],
  examplesLabel: 'Examples to try',
  starters: [
    'Pickleball: men’s, women’s and mixed doubles at 3.5 and Open, 4 groups of 4, top 2 to quarter-finals, games to 11, final to 15',
    'Padel Americano for 16 players on 4 courts, golden point at deuce',
    'Badminton open: 6 groups, top 2 and the 4 best thirds to a round of 16, best of 3 to 21 capped at 30',
    'Tennis singles: 32 draw with consolation, best of 3 sets, match tie-break to 10 in place of the third',
    'Table tennis team league: 8 teams, 5 singles a tie, best of 5 to 11, top four semi-finals',
    'Squash box league: 16 players in 4 boxes, best of 5 to 11',
  ],
  plan: {
    title: 'Ready for the builder',
    body: 'Every step will be filled in from this. You check it, change anything, and publish.',
    fill: 'Fill the builder',
    categories: (n: number) => `${n} ${n === 1 ? 'category' : 'categories'}`,
    teams: (n: number) => `${n} teams`,
    prizes: (n: number) => `${n} ${n === 1 ? 'prize' : 'prizes'}`,
    rules: (n: number) => `${n} own ${n === 1 ? 'rule' : 'rules'}`,
    replaceTitle: 'Replace your draft?',
    replaceBody: (name: string) => `The builder holds an unfinished draft${name ? `, “${name}”` : ''}. Filling it from IV-AI replaces that draft.`,
    replace: 'Replace it',
    keep: 'Keep my draft',
  },
  errors: {
    tooBig: 'That file is over 10 MB. Upload a smaller one or paste the text.',
    type: 'IV-AI reads PDF, Word (.docx) and text files.',
    unreadable: 'That file could not be read. Paste the text instead.',
    locked: 'That PDF is locked with a password. Upload one without it, or paste the text.',
    empty: 'Type a question or add a file first.',
  },
  rupeesFixed: (list: string) => `The rupee sign was read as a number in this handbook, so these amounts were put right: ${list}.`,
  checkAmounts: 'This handbook was read off pictures, so a figure can be misread. Check every fee, prize, date and score against it before you publish.',
  pdfOffline: 'IV-AI is not connected right now and this file holds pictures of pages, not text. Paste the main rules into the message, or try again in a minute.',
  railLabel: 'IV-AI',
  builderLink: 'Not sure what to pick? Ask IV-AI',
};

// ---------- the builder knowledge (the language model's instructions) ----------

function sportsKnowledge(): string {
  return SPORT_KEYS.map((key) => {
    const p = SPORTS[key];
    const singles = sportRules(key, 'singles');
    const doubles = sportRules(key, 'doubles');
    const lines = [
      `### ${sportNames[key]} (${sportDetail[key]})`,
      `- Referee scores: ${p.unit === 'games' ? 'GAMES (each tap = a game won; one engine "game" = one SET, a tie-break counts as one game 7–6)' : 'points'}.`,
      `- Types: ${p.hasSingles ? 'Tournament (singles, doubles and mixed categories together) or Team league' : 'Tournament (pairs only, no singles categories; partner formats like Americano still take single players) or Team league'}.`,
      `- Scoring choice: ${p.hasSideout ? 'Side-out or Rally' : 'always rally scoring (no choice shown)'}.`,
      `- "${sb.target(key)}" quick picks: ${p.targets.join(', ')} (any number 1 to 99 can be typed). "${sb.bestOf(key)}" quick picks: ${p.bestOf.join(', ')} (any odd number to 9).`,
      `- Win-by control "${sb.winBy(key)}": ${p.golden === 'none' ? 'not shown, always win by 2' : `"${sb.winBy2(key)}" or "${sb.golden(key)}" with a typed score "${sb.goldenAt(key)}" (default ${goldenDefault(key, p.targets.includes(doubles.target) ? doubles.target : p.targets[0] ?? 11)}); the typed score shows only when "${sb.golden(key)}" is picked, never with "${sb.winBy2(key)}"`}.`,
      ...(key === 'badminton' ? [`- Standard BWF scoring (win by 2, the game ends at 30) = "${sb.winBy(key)}": "${sb.golden(key)}" with "${sb.goldenAt(key)}" 29. "${sb.winBy2(key)}" alone means no cap at all.`] : []),
      ...(p.decidingTargets.length ? [`- "${sb.deciding}" (shown when sets > 1): ${['0 = a full set', ...p.decidingTargets.map((n) => sb.decidingTo(n))].join(' / ')}, or any typed number up to 21.`] : []),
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
For a tournament format:
1. One line: the event as FLEXON will run it.
2. "### In the builder", step by step: "#### Step 1 · Type", Step 2 Details, Step 3 Categories, Step 4 Format and scoring, Step 5 Registration form, Step 6 Review and Publish. For each step only the choices that matter, as "Label: value".
3. "### What the builder can't do": check EVERY rule of the format against "Can the builder do it?" below, one by one. List each rule the builder covers only partly or not at all, with what to do instead. If everything is covered, write "Everything in this format fits the builder." Never skip this section, never hide a gap, and never call something a gap that is a setting.
4. "### Before you publish": only the facts the builder needs that the format did not give (dates, venue, courts, fees, entry limits), as questions.
5. The plan block (see "The plan for the builder").
When the organiser names a real event ("like the Six Kings Slam", "Davis Cup style"):
- If a page about it is given under "Looked up", use its format, number of players, scoring and prizes. Otherwise use what you know of how that event is played, and say once that the numbers should be checked. Never answer that you do not know the event, that FLEXON does not run such events, or that you cannot build it.
- Open with the closest version FLEXON runs, then give all the steps and the plan block at once, with sensible values for what is missing (number of players, groups, scoring); the organiser changes them in the builder. Put the questions at the end, never instead of the steps.
- Keep the event's own shape: only the categories it has (a men's singles event gets one men's singles category), the byes, the third-place match, best of 5 for the final. Then offer in one line to add more events: one tournament holds any number of men's, women's and mixed singles and doubles, each with its own format, fee, scoring and places.
- Under "What the builder can't do" list only what truly has no setting. Invited players, appearance fees, purses, single matches and exhibitions all have one.
For a question: answer it directly from "Using the web app" and the builder below, with the exact tab and button. If FLEXON cannot do it, say so in the first sentence, then give the closest way.
You help with all six sports equally. When someone names only a sport, give three or four ways that sport is usually run here (from its popular formats, singles, doubles and team leagues) and ask what is missing.
Keep it short and practical; use Markdown headings and bullets, never tables. When a handbook is attached, use its own numbers and category names, all of them, and say on which page a rule stands when the pages are marked.

## The builder (Organiser console → Tournaments → New tournament). Six steps; the draft saves on the device until Publish.
Each step shows only what must be decided; everything else is under "More options" as closed rows that say what is set now (tap a row to open it). When you name a setting from there, say which row it is in. Step 2 rows: Photos, video and home page; Your own rules. Step 3: one tap on an event (such as + Men's doubles) adds a category, with its places and fee on its card and the rest under "More settings"; "Something else" adds one with your own name. Team league rows: Fee from each player; Who must be in a squad; Lineups; Prizes. Step 4 rows: Other ways to play (the Format Library); Winning a game, tie-breaks and time-outs; Different scoring for semi-finals, the final or any round; Different scoring for one category; Third place and extra qualifiers; Points in the table; End of day, late players and rest; See the whole tournament. Step 5 rows: What players fill in; Your own questions; Full categories, refunds and partners.
### Step 1 · Type
- "${sb.sportLabel}": ${SPORT_KEYS.map((k) => sportNames[k]).join(', ')}. Changing the sport resets scoring, categories and stage to that sport's defaults. The sport cannot change after publishing.
- Tournament type: "Tournament" (players and pairs: any number of categories together, men's, women's, mixed or open, singles and doubles, in every sport) or "Team league" (teams with captains, squads and lineups). There is no separate Singles or Doubles type: never tell the organiser to pick one. Type cannot change after publishing.
### Step 2 · Details
- Nothing is pre-filled: the organiser types every value. Tournament name (max 80), Starts and Ends dates (a new tournament cannot start in the past), Venue, Courts (typed, 1 to 24), cover photo and gallery photos, an optional promo video (MP4, WebM or MOV up to 200 MB), and "Your own rules" sections (a heading up to 120 characters and text of any practical length, as many as needed, reorderable; lines starting "- " show as bullets) on the public Rules tab — use these for anything the builder has no field for (dress code, conduct, lets, ball or shuttle type, reporting time, replacements).
### Step 3 · Categories (Tournament)
- "Something else" asks the name, Singles or Doubles, and the entry limit. "Many at once, by level or age" makes every combination of who may enter, singles or doubles, levels ("Beginner 3.5, Intermediate 4.0, Open") and age groups ("35+, U18") with one limit and fee. "Change all at once" sets the same limit, fee or format on every category. "Copy" on a card copies it with everything it holds. A long list stays closed; "Edit" opens a card.
- Per category: Name; "Who may enter" (Men, Women, Mixed pair, Open); "Plays" Singles or Doubles; Max players / Max pairs (blank = no limit); Fee (₹, blank = free); "Format" from the Format Library (or "As the tournament (step 4)"); "Rounds" for round-by-round formats.
- Each category also opens to: "Invitation, rating and age limits" ("By invitation only", whose rating: DUPR or Flexon; lowest and highest 1.00 to 8.00; youngest and oldest age; "Split-age pair", one partner that age or over and the other under; "Ages counted on" a date, else 1 January), "Groups and third place" (its own number of groups, how many go through, the best next-placed, its own third place), "Scoring by round" (its own), "Day and time" (its day, from and until), "Prizes" (place, cash, anything else, and cash for every match won by round), "Second chance for those out in the groups" (places, fee, groups first or a knockout, a note), "Early fee, fewest entries".
- A DUPR limit makes the DUPR ID required on the form, an age limit the date of birth.
- Format Library for categories: ${CATEGORY_FORMATS.map((x) => `"${formatCopy[x.id].name}" (${formatCopy[x.id].detail})`).join('; ')}.
- Partner formats (Americano, Mexicano, Rotating partners, Scramble, Shootout): players enter alone; matches are doubles.
### Step 3 · Categories (Team league)
- No templates and no team-format picker: the organiser types each value and builds the league from the fields below.
- Teams 2 to 64; fee per team (₹, blank = free) and optional fee per player (a fee per player adds a "Player registration" next to the team entry: captains pay the team fee, every player pays the player fee, a captain who plays registers for both; the Registration tab shows one link for captains and one for players). Team (captain) registration is never public: it is not on the tournament page or its Enter button, and it opens only from the private captain link (with a secret key) that the organiser copies from the Registration tab and sends to team owners; "New link" makes a fresh one and the old link stops working. The player registration stays public; squad minimum and maximum; tie matches picked with chips (Men's doubles, Women's doubles, Mixed doubles, Men's singles, Women's singles — padel has no singles) or a custom list of up to 15 matches, each with a name, kind (Open, Men's, Women's, Mixed, Veteran), size (singles or doubles), "Its own games to" and "Its own scoring" (a tag match), and "Played in" (every tie, group stage only, second group stage only, playoffs only); a prize table for the league; squad rules (minimum men, women, veterans with a veteran age); graded squads (auction): 1 to 6 player categories, strongest first, each renameable (A, B, C or own names like Platinum, Gold) with how many players of it a squad needs ("Add a category" / remove), and each custom tie match can take places by category (a player may play up into a stronger category's place); the Teams tab sets each player's category by name; lineup window 5 to 240 minutes before a tie (default 30); "One player, one match a tie"; "Lineups final once sent"; mixed advantage (a handicap start for the mixed pair, 0 to 5 points).
### Step 4 · Format and scoring
- "${f.stage}" (Tournament): ${['rr', 'ko', 'groups'].map((s) => `"${f.stages[s as 'rr']}"`).join(', ')}. With groups: "${f.groups}" (typed, 1 to 32), "${f.qualifiers}" (typed, 1 to 16) and "Best next-placed too" (0 or more: 2 takes the two best third places). "More ways to play" below it puts one format of the Format Library on every category. A category's own numbers (step 3) win over step 4's; a Box league keeps four boxes unless the category says otherwise.
- The preview shows every round named from the real bracket size (Round of 32, Round of 16, Quarter-finals …), byes, the third-place match and consolation rounds.
- League: groups (typed, 1 to 16), a table for each group or one combined table, playoffs (${Object.values(planName).map((p) => `"${p}"`).join(', ')}), teams in the playoffs (typed, 2 to 32), for the second group stage: teams from each group, new groups in each cup, "A Silver Cup too"; table points per tie won or per match won (with close-loss points, sweep bonus, trump match, the mixed pair's head start), table tie-breaks (official order, or matches then points), "A playoff tie ends once a team has won most of its matches".
- "Scoring by round" (every sport and type): each round (group matches, second group stage, Round of 32 and earlier, Round of 16, qualifiers and eliminators, quarter-finals, semi-finals, third-place match, final) plays the main scoring until "Set its own" gives it its own target, best of, scoring, golden point, cap or tie-break, deciding set and time-outs.
- Scoring controls by sport are below. A category can play its own main scoring (target and best of) under "${f.overrides}", at the bottom of step 4.
- "${f.thirdPlace}" (knockout stages): None, A match, Consolation bracket.
- Numbers are typed, with quick picks: points to win (any, 1 to 99), best of (any odd number up to 9), "${f.winByLead}" (1 to 5, when there is no golden point), time-outs (0 to 9), "${f.matchLength}" (10 to 120 minutes; quick picks pickleball 15/20/30/40, tennis and padel 45/60/90/120). "${f.firstMatch}" (typed time, e.g. 17:30) and "${f.walkover}" (0 to 60 minutes) are on this step. "Play ends by" (typed time; the last match of a day is over by then). "${f.pointsPerWin}" 1, 2 or 3. "${f.rest}" 0 to 60 minutes.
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
- "Groups" is the NUMBER of groups, not players per group: groups of 3 with 12 players = 4 groups. Any number from 1 to 32 is offered. A groups stage is always "Stage": ${f.stages.groups}, never "${f.stages.rr}".
- Padel and tennis are scored in games and sets only. A padel Americano/Mexicano "to 24 points" or "16 points a match" has no points setting: pick "Sets": 1 and the nearest "Games to win a set", and write the points total as an own rules line. Golden point/star point for padel is only the "At deuce (40–40)" choice.
- Singles AND doubles events together (men's singles, women's singles, mixed doubles, any number of each) → Type "Tournament", one category for each event with its own "Plays" and "Who may enter".
- Another scoring for the semi-finals, the final or any round → step 4 "Scoring by round" (or the category's own): a setting, never a gap.
- "Round robin, then the top two play a final" → "Stage": ${f.stages.groups}, "Groups": 1, "${f.qualifiers}": 2. "Top four of one table to semi-finals" → Groups 1, go through 4.
- "Super 12", "Super 8", "second round robin" in a league → playoffs "${planName.second_groups}".
- "Decider if the tie is level" → one more match in the tie list, "Played in": Playoffs only, with "A playoff tie ends once a team has won most of its matches".
- Knockout = "${f.stages.ko}"; groups then knockout = "${f.stages.groups}"; one table = "${f.stages.rr}".
- "Your own rules" (Step 2) are lines players read on the Rules tab. "Your own questions" (Step 5) are questions players answer when they register. Never mix them up.
- In the steps write only values the builder offers (the closest one); the wish it cannot meet goes under "What the builder can't do", never into a step.
- Fill in only what the format gives or the builder defaults; never invent rules, numbers or options the organiser did not ask for.

${webAppGuide}

${coverage}

${planInstructions}`;
}

// ---------- the offline reply ----------

const gapText: Record<GapKey, string> = {
  timed_matches: 'Timed matches: FLEXON scores every match to a target. Pick a lower target or a shorter match length, and write the time rule as an own rule.',
  multi_sport: 'More than one sport: make one tournament for each sport.',
  online_payment: 'Online payment is not switched on: fees are collected at the venue.',
  ranking_points: 'Results are not sent to any ranking or federation. Note the points as an own rule.',
  handicap: 'Head starts exist only in leagues (a mixed pair against a men’s pair). Note other handicaps as an own rule.',
  best_over_9: 'Best of 9 is the most.',
  lets_and_faults: 'Lets, faults and in-rally rules: write them as own rules; the referee scores rallies.',
  pairs_only: 'Padel is played in pairs: singles is not offered.',
  teams_over_64: 'A league takes up to 64 teams.',
  ties_over_15: 'A tie takes up to 15 matches.',
  courts_over_24: 'A tournament uses up to 24 courts.',
  auction: 'The player auction happens outside FLEXON; its result goes into the Teams tab, with squads by category (up to 6, any names).',
  dupr_check: 'DUPR limits are shown and the DUPR ID is asked for, but FLEXON holds no DUPR ratings: check them when you approve each entry.',
  toss_order: 'The order of matches chosen by toss: a tie runs in the listed order; start the matches in the order the captains choose.',
  tag_match: 'A tag match is scored as one rally game to its own target; the change of pairs is an own rule.',
  promotion: 'Promotion and relegation between seasons: fill the next season’s categories yourself.',
  late_penalty: 'A head start or points for a late team: write it as an own rule; walkovers after the grace time are a setting.',
  discounts: 'Discount codes: there is one early fee until a date for each category; codes are not offered.',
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
  type: 'Which events (men’s, women’s or mixed; singles or doubles), or is it a team league?',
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
  if (plan.gaps.some((g) => g === 'lets_and_faults' || g === 'timed_matches' || g === 'late_penalty')) out.push('- Your own rules: add the lines listed under “What the builder can’t do”');
  out.push('', '**Step 3 · Categories**');
  if (type === 'league') {
    out.push(`- Teams: ${plan.teamCount ?? 8}${plan.teamCount !== null && plan.teamCount > 64 ? ' (64 at most)' : ''}`);
    out.push(`- Tie matches: ${plan.ties.length ? plan.ties.join(', ') : "pick with the chips (Men's, Women's, Mixed doubles…) or a custom list"}`);
    if (plan.gaps.includes('auction')) out.push('- Graded squads: on (Step 3, Squad rules); rename the categories (A, B, C or your own names), add or remove them (up to 6), and set how many players of each a squad needs');
  } else {
    const cats = plan.categories.length ? plan.categories.map((c) => catNames[c]) : ['add each event you run (“Add many at once” makes every combination)'];
    out.push(`- Categories: ${cats.join(', ')}`);
    if (plan.ageGroups.length) out.push(`- Age group: set youngest/oldest age for ${plan.ageGroups.join(', ')}`);
    if (plan.ratingCeiling !== null) out.push(`- Rating ceiling: ${plan.ratingCeiling.toFixed(2)}`);
    if (plan.feeRupees !== null) out.push(`- Fee (₹): ${plan.feeRupees}`);
    if (plan.formatId) out.push(`- Format: ${formatCopy[plan.formatId].name}`);
  }
  out.push('', '**Step 4 · Format and scoring**');
  if (plan.stage) {
    const stageName = oc.format.stages[plan.stage];
    out.push(`- Stage: ${stageName}`);
    if (plan.stage === 'groups') out.push(`- Groups: ${plan.groupCount ?? 2}`, `- ${oc.format.qualifiers}: ${plan.qualifiers ?? 2}`);
  }
  if (SPORTS[sport].hasSideout) out.push(`- Scoring: ${oc.format.scoringNames[r.scoring]}`);
  out.push(`- ${sb.target(sport)}: ${r.target}${r.targetOffered ? '' : ` (${plan.target} is not offered for ${sportNames[sport]})`}`);
  out.push(`- ${sb.bestOf(sport)}: ${r.bestOf}${r.bestOfOffered ? '' : ` (best of ${plan.bestOf} is not offered for ${sportNames[sport]})`}`);
  if (r.decidingTarget !== null) out.push(`- ${sb.deciding}: ${sb.decidingTo(r.decidingTarget)}`);
  if (SPORTS[sport].golden !== 'none') out.push(`- ${sb.winBy(sport)}: ${r.golden !== null ? `${sb.golden(sport)} at ${r.golden}` : sb.winBy2(sport)}`);
  if (plan.deuce && SPORTS[sport].deuce.includes(plan.deuce)) out.push(`- ${sb.deuce}: ${sb.deuceNames[plan.deuce]}`);
  if (plan.finalTarget !== null) out.push(`- Scoring by round: Final, its own ${sb.target(sport).toLowerCase()} ${plan.finalTarget}`);
  if (plan.thirdPlace) out.push(`- Third place: ${oc.format.thirdPlaceOptions[plan.thirdPlace]}`);
  out.push('', '**Step 5 · Registration form**');
  out.push(`- Who confirms an entry: ${plan.approval === 'auto' ? oc.form.approvals.auto : oc.form.approvals.manual}`);
  out.push(`- When a category is full: ${plan.waitlist === false ? 'close' : 'waitlist'}`);
  out.push('- Own questions: only what the player profile does not have');
  out.push('', '**Step 6 · Review**: check every row, then Publish. It shows under ' + `${sportNames[sport]} in PLAY → Tournaments.`);
  const gaps = plan.gaps.map((g) => gapText[g]);
  if (gaps.length) out.push('', '### What the builder can’t do', '', ...gaps.map((g) => `- ${g}`));
  else out.push('', 'Everything read from this text fits the builder.');
  if (plan.missing.length) out.push('', '### Before you publish', '', ...plan.missing.map((m) => `- ${missingText[m]}`));
  return out.join('\n');
}

/** The gaps found in a text that a reply does not mention, as bullets: nothing the builder cannot do goes unsaid. */
export function missedGaps(gaps: readonly GapKey[], reply: string): string[] {
  const said: Record<GapKey, RegExp> = {
    timed_matches: /tim(ed|e limit|e rule)/i, multi_sport: /one tournament (per|for each) sport|more than one sport/i, online_payment: /payment|at the venue/i, ranking_points: /ranking|federation|upload/i,
    handicap: /handicap|head start/i, best_over_9: /best of/i, lets_and_faults: /\blets?\b|fault/i, pairs_only: /pairs/i, teams_over_64: /64 teams/i, ties_over_15: /15 matches/i, courts_over_24: /24 courts/i,
    auction: /auction/i, dupr_check: /dupr/i, toss_order: /toss/i, tag_match: /tag/i, promotion: /promotion/i, late_penalty: /late/i, discounts: /discount|code/i,
  };
  return gaps.filter((g) => !said[g].test(reply)).map((g) => gapText[g]);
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
