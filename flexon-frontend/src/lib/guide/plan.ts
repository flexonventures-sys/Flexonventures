/**
 * Production: IV-AI's plan for the builder. `planFromText` reads one out of a language model's reply (a fenced JSON
 * block after the words) and `planFromReading` makes one from FLEXON's own offline reading. Pure.
 */
import { BuilderPlanSchema, type BuilderPlan, type FormatId } from '@/contract';

import type { Plan } from './analyze';

/** The fence the model is asked to put its plan in. */
export const PLAN_FENCE = 'flexon-plan';

/** Anything the builder could be filled with; a sport alone is not a plan. */
export const isUsefulPlan = (plan: BuilderPlan | null | undefined): plan is BuilderPlan =>
  !!plan && ((plan.categories?.length ?? 0) > 0 || !!plan.league || !!plan.stage || !!plan.scoring);

/** A JSON object cut out of text, forgiving what models get wrong: trailing commas, comments, a missing end. */
function readObject(raw: string): unknown {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  const body = raw
    .slice(start)
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,\s*([}\]])/g, '$1');
  const attempts = [body, body.slice(0, body.lastIndexOf('}') + 1)];
  for (const text of attempts) {
    try {
      return JSON.parse(text);
    } catch {
      // The next attempt, or none.
    }
  }
  return null;
}

type PlanScoring = NonNullable<BuilderPlan['scoring']>;
type PlanLeague = NonNullable<BuilderPlan['league']>;

/** A league as the format gives it: the total of "6 groups of 4", and matches in every stage that is played. */
function repairLeague(l: PlanLeague, given: string): PlanLeague {
  const drawn = /\b(\d{1,2})\s*(?:groups?|pools?)\s*(?:of|x|×|with)\s*(\d{1,2})\b/i.exec(given);
  const total = drawn ? Number(drawn[1]) * Number(drawn[2]) : 0;
  const said = l.teams ? new RegExp(`\\b${l.teams}\\s*(?:teams|franchises)\\b`, 'i').test(given) : false;
  const teams = total >= 2 && total <= 64 && !said ? total : l.teams;
  const groups = teams === total && drawn && !said ? Number(drawn[1]) : l.groups;
  const said1 = (re: RegExp) => Number(re.exec(given)?.[1] ?? 0) || null;
  const trump = l.trump ? (said1(/\btrump\b[^\n]{0,80}?\+\s*(\d)\b/i) ?? l.trump) : l.trump;
  const sweepBonus = said1(/\bsweep\b[^\n]{0,90}?(\d)\s*(?:bonus|extra)\b/i) ?? l.sweepBonus;
  // "Top 2 per group" is a knockout between the groups, each with its own table, not one table's first eight.
  const perGroup = (groups ?? 1) > 1 && (l.playoffs === 'seeded' || l.playoffs === 'page') && /\btop\s*(?:2|two)\b[^.\n]{0,20}\b(?:per|(?:of|from|in)\s+(?:each|every))\s+(?:group|pool)\b/i.test(given);
  const playoffs = perGroup ? ('cross_groups' as const) : l.playoffs;
  const knockout = !!playoffs && playoffs !== 'none';
  const stages = ['round_robin' as const, ...(playoffs === 'second_groups' ? ['second_group' as const] : []), ...(knockout ? ['playoffs' as const] : [])];
  const matches = l.matches ?? [];
  const covered = stages.every((s) => matches.some((m) => !m.stage || m.stage === s));
  const known = matches.every((m) => !m.stage || stages.includes(m.stage));
  return { ...l, teams, groups, trump, sweepBonus, playoffs, table: perGroup ? 'per_group' : l.table, matches: l.matches && !(covered && known) ? matches.map((m) => ({ ...m, stage: undefined })) : l.matches };
}

/**
 * A model's plan checked against the words it was made from: what the model guessed is taken out (a scoring type the
 * format never names) and what it lost is put back (a total of teams, the final's own score).
 */
export function repairPlan(plan: BuilderPlan, given: string, reading: Plan): BuilderPlan {
  const typed = /\brally\b|\bside[\s-]?out\b/i.test(given);
  const clean = <S extends PlanScoring | null | undefined>(s: S): S => (s && !typed ? { ...s, type: undefined } : s);
  const rounds = (r: BuilderPlan['roundScoring']): BuilderPlan['roundScoring'] => (r ? Object.fromEntries(Object.entries(r).map(([k, s]) => [k, clean(s)])) : r);
  const own = plan.roundScoring ?? null;
  const elsewhere = (plan.categories ?? []).some((c) => c.roundScoring?.final);
  const final = reading.finalTarget !== null && !own?.final && !elsewhere && reading.finalTarget !== plan.scoring?.target ? { ...(own ?? {}), final: { target: reading.finalTarget } } : own;
  return {
    ...plan,
    scoring: clean(plan.scoring),
    roundScoring: rounds(final),
    categories: plan.categories?.map((c) => ({ ...c, scoring: clean(c.scoring), roundScoring: rounds(c.roundScoring) })),
    league: plan.league && (plan.type ?? 'league') === 'league' ? repairLeague(plan.league, given) : undefined,
  };
}

/**
 * A rupee sign read off a picture as the digit 2, 3 or 7 makes ₹2,000 into 32,000. An entry fee of five digits does not
 * exist, so the first digit goes; prizes of the same handbook follow it, and a runner-up is never paid more than the
 * winner. The words say the same as the plan, and the organiser is told what was changed.
 */
export function repairRupees(plan: BuilderPlan, text: string): { plan: BuilderPlan; text: string; changed: string[] } {
  const swaps = new Map<number, number>();
  const cut = (n: number) => {
    const s = String(n);
    if (!/^[237]\d{4}$/.test(s) || s[1] === '0') return n;
    swaps.set(n, Number(s.slice(1)));
    return Number(s.slice(1));
  };
  const fee = <N extends number | null | undefined>(n: N) => (typeof n === 'number' ? cut(n) : n);
  const categories = plan.categories?.map((c) => ({ ...c, fee: fee(c.fee), earlyFee: fee(c.earlyFee), secondChance: c.secondChance ? { ...c.secondChance, fee: fee(c.secondChance.fee) } : c.secondChance }));
  const league = plan.league ? { ...plan.league, playerFee: fee(plan.league.playerFee) } : plan.league;
  const misread = swaps.size > 0;
  const prizesOf = <P extends { amount?: number | null | undefined }>(prizes: P[] | null | undefined) =>
    prizes?.map((p, i) => {
      const before = prizes[i - 1]?.amount;
      const over = typeof p.amount === 'number' && typeof before === 'number' && p.amount > before;
      return typeof p.amount === 'number' && (misread || over) ? { ...p, amount: cut(p.amount) } : p;
    });
  const inr = (n: number) => n.toLocaleString('en-IN');
  const fixed: BuilderPlan = { ...plan, categories: categories?.map((c) => ({ ...c, prizes: prizesOf(c.prizes) })), league: league ? { ...league, prizes: prizesOf(league.prizes) } : league };
  let words = text;
  for (const [was, now] of swaps) words = words.replace(new RegExp(`₹\\s?(?:${inr(was)}|${was})(?![\\d,])`, 'g'), `₹${inr(now)}`);
  return { plan: fixed, text: words, changed: [...swaps].map(([was, now]) => `${inr(was)} → ₹${inr(now)}`) };
}

/** Settings a model may still list as gaps, by the words its line opens with. */
const IS_SETTING = /\btrump\b|\bclose[\s-]loss|\bsweep\b|\bmixed (?:doubles |pair )?(?:advantage|head start)|\bscoring by round|\bdifferent scoring|\bwild\s?cards?\b|\bbest (?:third|next)|\bthird[\s-]place|\bsplit[\s-]age|\bearly[\s-](?:bird|fee)|\bsuper (?:8|12)\b|\bsecond group stage|\bre-?entry|\bsecond[\s-]chance|\bbount(?:y|ies)|\binvit|\bappearance (?:fee|money)|\bpurse|\bwinner[\s-]takes?[\s-]all|\bexhibition|\bsingle match|\bprize line/i;

/** The reply with the lines under "What the builder can't do" that name a setting it does have taken out. */
export function dropFalseGaps(text: string): string {
  let inGaps = false;
  let kept = 0;
  let dropped = 0;
  let at = -1;
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (/^#{1,6}\s/.test(line)) {
      inGaps = /can(?:['’]?t|not) do/i.test(line);
      if (inGaps) at = out.length + 1;
    } else if (inGaps && /^\s*[-*•]\s/.test(line)) {
      if (IS_SETTING.test(line.split(/[:(–—]/)[0] ?? '')) {
        dropped += 1;
        continue;
      }
      kept += 1;
    }
    out.push(line);
  }
  if (dropped > 0 && kept === 0 && at >= 0) out.splice(at, 0, '', '- Nothing here: every rule of this format is a setting.');
  return out.join('\n');
}

/** The reply without its plan block, and the plan when it reads as one. */
export function planFromText(reply: string): { text: string; plan: BuilderPlan | null } {
  const fence = new RegExp('```\\s*(?:' + PLAN_FENCE + '|json)[^\\n]*\\n([\\s\\S]*?)(?:```|$)', 'i');
  const m = fence.exec(reply);
  if (!m) return { text: reply.trim(), plan: null };
  const parsed = BuilderPlanSchema.safeParse(readObject(m[1] ?? ''));
  // The heading a model may put over the block goes with it.
  const text = reply
    .replace(m[0], '')
    .replace(/\n#{1,6}[^\n]*(?:plan|json)[^\n]*\s*$/i, '')
    .trim();
  return { text, plan: parsed.success && isUsefulPlan(parsed.data) ? parsed.data : null };
}

const CATEGORY = {
  ms: { name: "Men's singles", plays: 'singles', who: 'men' },
  ws: { name: "Women's singles", plays: 'singles', who: 'women' },
  md: { name: "Men's doubles", plays: 'doubles', who: 'men' },
  wd: { name: "Women's doubles", plays: 'doubles', who: 'women' },
  xd: { name: 'Mixed doubles', plays: 'doubles', who: 'mixed' },
  os: { name: 'Open singles', plays: 'singles', who: 'open' },
  od: { name: 'Open doubles', plays: 'doubles', who: 'open' },
} as const;
const TIES: Record<string, { name: string; who: 'mens' | 'womens' | 'mixed'; players: 1 | 2 }> = {
  "men's doubles": { name: "Men's doubles", who: 'mens', players: 2 },
  "women's doubles": { name: "Women's doubles", who: 'womens', players: 2 },
  'mixed doubles': { name: 'Mixed doubles', who: 'mixed', players: 2 },
  "men's singles": { name: "Men's singles", who: 'mens', players: 1 },
  "women's singles": { name: "Women's singles", who: 'womens', players: 1 },
};
/** Formats the stage control says already. */
const STAGE_FORMATS: readonly FormatId[] = ['single_elim', 'round_robin', 'pools_single_elim', 'pools_medal', 'consolation'];

/** A plan from the offline reading; null when the text held no format. */
export function planFromReading(p: Plan): BuilderPlan | null {
  if (p.sport === null && p.type === null && p.stage === null && p.formatId === null) return null;
  const type = p.type ?? 'doubles';
  const format = p.formatId && !STAGE_FORMATS.includes(p.formatId) ? p.formatId : null;
  const kinds = p.categories.length > 0 ? p.categories : type === 'singles' ? (['os'] as const) : (['od'] as const);
  return BuilderPlanSchema.parse({
    sport: p.sport,
    type,
    courts: p.courts,
    stage: p.stage === 'rr_playoffs' ? null : p.stage,
    groups: p.groupCount,
    through: p.qualifiers,
    thirdPlace: p.thirdPlace,
    deuce: p.deuce,
    scoring: { type: p.scoring, target: p.target, bestOf: p.bestOf, goldenAt: p.golden, decidingTo: p.decidingTarget },
    roundScoring: p.finalTarget !== null ? { final: { target: p.finalTarget } } : null,
    categories: type === 'league' ? null : kinds.map((k) => ({ ...CATEGORY[k], fee: p.feeRupees, ratingMax: p.ratingCeiling, format })),
    league:
      type === 'league'
        ? {
            teams: p.teamCount,
            groups: p.groupCount,
            teamFee: p.feeRupees,
            matches: p.ties.length > 0 ? p.ties.flatMap((t) => TIES[t] ?? []) : null,
            playoffs: p.stage === 'rr_playoffs' ? ((p.groupCount ?? 1) > 1 ? 'cross_groups' : 'seeded') : 'none',
          }
        : null,
    approval: p.approval,
    whenFull: p.waitlist === true ? 'waitlist' : null,
  });
}
