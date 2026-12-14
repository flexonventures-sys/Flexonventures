/**
 * Production: the builder for all six racquet sports, end to end on the mock backend. Each sport's tournament is
 * built with the builder's own functions, published, entered at the desk, drawn, scheduled, refereed to the end
 * and its results published; it then shows under its sport in the Tournaments list. Also each sport's scoring
 * choices in the builder (tie-break, cap, match tie-break, deuce) reach the category rules and the Rules lines.
 */
import { TournamentDraftSchema, type SportKey } from '@/contract';
import { sportRules, SPORT_KEYS, SPORTS } from '@/lib/sports';

import { accounts, createTestMock, must, playOut, refusal } from '../../../api/mock/__tests__/harness';

import { applyLeagueTemplate, extraRulesOf, finalRules, LEAGUE_TEMPLATES, setSport, setType, toPayload, validateStep, type WizardDraft } from './draft';
import { rulesText } from './summary';
import { fillStarters, starterDraft } from './testing';

const ready = (d: WizardDraft, name: string): WizardDraft => ({
  ...d,
  name,
  startsOn: '2026-10-10',
  endsOn: '2026-10-11',
  // One category, so one match decides it.
  categories: d.categories.map((c, i) => ({ ...c, isOffered: i === 0, limit: '4' })),
  form: { ...d.form, controls: { ...d.form.controls, opensOn: '2026-09-29', closesOn: '2026-10-05', approval: 'auto' } },
});
const stepErrors = (d: WizardDraft) => [1, 2, 3, 4, 5].flatMap((s) => Object.entries(validateStep(d, s)));

const PEOPLE = [
  ['Om Rai', '+919876500011'],
  ['Dev Rai', '+919876500012'],
  ['Jai Sethi', '+919876500013'],
  ['Ravi Sethi', '+919876500014'],
] as const;

describe('the builder starts each sport from its own rules', () => {
  it('a new sport resets the scoring; padel turns singles into doubles', () => {
    const base = starterDraft('singles', 'client-sport-0001', '2026-09-30');
    const padel = setSport(base, 'padel');
    expect([padel.sport, padel.type]).toEqual(['padel', 'doubles']);
    expect(padel.rules).toMatchObject({ scoring: 'rally', target: 6, bestOf: 3, serveEvery: 1 });
    expect([padel.golden, padel.goldenAt, padel.deuce]).toEqual([true, '6', 'golden']);
    const badminton = setSport(base, 'badminton');
    expect(finalRules(badminton, null)).toMatchObject({ target: 21, bestOf: 3, goldenPointAt: 29 });
    const tt = setSport(base, 'table_tennis');
    expect(finalRules(tt, null)).toMatchObject({ target: 11, bestOf: 5, serveEvery: 2, endChangeAt: 5 });
    expect(finalRules(tt, null).goldenPointAt).toBeUndefined();
    expect(setType(setSport(base, 'squash'), 'doubles').rules).toMatchObject({ target: 11, bestOf: 5, endChangeAt: null });
  });

  it('a padel league offers no singles matches in a tie', () => {
    const league = fillStarters(setSport(starterDraft('league', 'client-sport-0002', '2026-09-30'), 'padel'));
    expect(league.league?.tieMatches.some((k) => k === 'ms' || k === 'ws')).toBe(false);
  });

  it('tennis with a match tie-break, advantage deuce: the scoring line and the Rules lines', () => {
    const d = setSport(starterDraft('singles', 'client-sport-0003', '2026-09-30'), 'tennis');
    const withTb = { ...d, rules: { ...d.rules, decidingTarget: 10 }, deuce: 'advantage' as const };
    expect(rulesText(finalRules(withTb, null), 'tennis')).toBe('Best of 3 sets of 6 games, tie-break at 6–6, a match tie-break to 10 in place of the deciding set');
    expect(extraRulesOf(withTb).map((l) => l.label)).toEqual(['Tie-break', 'Deuce', 'Rest between matches']);
    expect(rulesText(finalRules(setSport(d, 'badminton'), null), 'badminton')).toBe('Best of 3 games to 21, rally scoring, win by 2, capped at 30');
  });

  it('the backend refuses a singles padel tournament', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const d = ready(starterDraft('doubles', 'client-sport-0004', '2026-09-30', 'padel'), 'Padel Open');
    const payload = TournamentDraftSchema.parse(toPayload(d));
    expect((await refusal(mock.api.tournaments.create({ ...payload, type: 'singles' }))).code).toBe('validation');
  });
});

const cases: [SportKey, 'singles' | 'doubles'][] = SPORT_KEYS.flatMap((sport): [SportKey, 'singles' | 'doubles'][] =>
  SPORTS[sport].hasSingles ? [[sport, 'singles'], [sport, 'doubles']] : [[sport, 'doubles']],
);

describe('every sport and type runs end to end', () => {
  it.each(cases)('%s %s: build, publish, enter, draw, schedule, referee, results, listed under its sport', async (sport, type) => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const d = ready(starterDraft(type, `client-${sport}-${type}`, '2026-09-30', sport), `${sport} ${type} open`);
    expect(stepErrors(d)).toEqual([]);
    const cup = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
    expect(cup.sport).toBe(sport);
    const rules = cup.categories[0]?.rules;
    const expected = sportRules(sport, type);
    expect(rules).toMatchObject({ target: expected.target, bestOf: expected.bestOf, scoring: expected.scoring });
    const categoryId = cup.categories[0]?.id ?? '';

    await accounts(api, PEOPLE);
    const sides = type === 'singles' ? [[PEOPLE[0]], [PEOPLE[2]]] : [[PEOPLE[0], PEOPLE[1]], [PEOPLE[2], PEOPLE[3]]];
    for (const side of sides) {
      await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId, players: side.map(([name, mobile]) => ({ name, mobile })), teamName: null, isPaidAtDesk: true }));
    }
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    await must(api.draw.generate({ categoryId, groupCount: 1, qualifiersPerGroup: 1 }));
    await must(api.draw.confirm({ categoryId }));
    await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: d.format.matchMinutes }));
    expect((await must(api.schedule.publish({ tournamentId: cup.id }))).matchCount).toBe(1);
    const [match] = (await must(api.matches.list({ tournamentId: cup.id }))).items;
    await must(api.matches.start({ matchId: match?.id ?? '', firstServer: 0, court: 4 }));
    const final = await playOut(mock, match?.id ?? '', 'desk-laptop');
    // Straight games (sets in tennis and padel) to the target: a badminton cap or a tie-break is never reached.
    const needed = Math.ceil(expected.bestOf / 2);
    expect(final.score.games).toEqual(Array.from({ length: needed }, () => [expected.target, 0]));
    await must(api.scoring.confirm({ matchId: match?.id ?? '', deviceId: 'desk-laptop' }));
    const done = await must(api.tournaments.publishResults({ tournamentId: cup.id }));
    expect([done.status, done.champions.length]).toEqual(['completed', 1]);

    // The Tournaments list: under its own sport, not under another.
    await mock.as(null);
    const mine = await must(api.tournaments.list({ sport, status: 'completed', limit: 50 }));
    expect(mine.items.map((t) => t.id)).toContain(cup.id);
    const other = SPORT_KEYS.find((s) => s !== sport) ?? 'pickleball';
    expect((await must(api.tournaments.list({ sport: other, limit: 50 }))).items.map((t) => t.id)).not.toContain(cup.id);
    expect((await must(api.tournaments.countBySport())).find((c) => c.sport === sport)?.tournamentCount).toBeGreaterThan(0);
  });

  it('tennis: the desk takes a result with a match tie-break and refuses one without', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const base = ready(starterDraft('singles', 'client-tennis-tb', '2026-09-30', 'tennis'), 'Tennis tie-break open');
    const d = { ...base, rules: { ...base.rules, decidingTarget: 10 } };
    const cup = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
    expect(cup.categories[0]?.rules).toMatchObject({ target: 6, goldenPointAt: 6, decidingTarget: 10 });
    const categoryId = cup.categories[0]?.id ?? '';
    await accounts(api, PEOPLE);
    for (const p of [PEOPLE[0], PEOPLE[2]]) await must(api.entries.addAtDesk({ tournamentId: cup.id, categoryId, players: [{ name: p[0], mobile: p[1] }], teamName: null, isPaidAtDesk: true }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: cup.id, isClosed: true }));
    await must(api.draw.generate({ categoryId, groupCount: 1, qualifiersPerGroup: 1 }));
    await must(api.draw.confirm({ categoryId }));
    await must(api.schedule.build({ tournamentId: cup.id, firstMatchTime: '09:00', matchMinutes: 90 }));
    await must(api.schedule.publish({ tournamentId: cup.id }));
    const [match] = (await must(api.matches.list({ tournamentId: cup.id }))).items;
    const matchId = match?.id ?? '';
    await must(api.matches.start({ matchId, firstServer: 0, court: 4 }));
    expect((await playOut(mock, matchId, 'desk-laptop')).score.games).toEqual([[6, 0], [6, 0]]);
    await must(api.scoring.confirm({ matchId, deviceId: 'desk-laptop' }));
    expect((await refusal(api.matches.correctResult({ matchId, games: [[6, 4], [3, 6], [6, 3]], reason: 'Scored on paper' }))).code).toBe('validation');
    const fixed = await must(api.matches.correctResult({ matchId, games: [[7, 6], [3, 6], [10, 8]], reason: 'Scored on paper' }));
    expect(fixed.result?.games).toEqual([[7, 6], [3, 6], [10, 8]]);
  });
});

describe('team leagues in every sport', () => {
  it.each(SPORT_KEYS)('%s: every league template publishes with the sport’s own scoring', async (sport) => {
    const mock = createTestMock();
    await mock.organiser();
    for (const template of LEAGUE_TEMPLATES) {
      const base = starterDraft('league', `client-${sport}-${template}`, '2026-09-30', sport);
      const d = { ...ready(applyLeagueTemplate(base, template), `${sport} ${template} league`), categories: [] };
      expect(stepErrors(d)).toEqual([]);
      const made = await must(mock.api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
      expect([made.sport, made.type]).toEqual([sport, 'league']);
      expect(made.categories[0]?.rules.target).toBe(sportRules(sport, 'doubles').target);
      if (!SPORTS[sport].hasSingles) expect(made.league?.tieMatches.every((m) => m.players === 2)).toBe(true);
    }
  });
});
