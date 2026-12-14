import { RegistrationFormSchema } from '@/contract';

import {
  draftFromTournament,
  extraRulesOf,
  finalRules,
  setType,
  toPayload,
  validateStep,
  WizardDraftSchema,
} from './draft';
import { fillStarters, starterDraft } from './testing';

const make = () => starterDraft('doubles', 'client-123456', '2026-11-27');
/** A draft that can become a payload: entry dates set. */
const ready = () => {
  const d = make();
  d.form.controls = { ...d.form.controls, opensOn: '2026-11-27', closesOn: '2026-12-12' };
  return d;
};

describe('wizard draft', () => {
  it('starts a doubles draft with the three doubles categories and the doubles defaults', () => {
    const d = make();
    expect(d.categories.map((c) => [c.name, c.limit, c.fee])).toEqual([
      ["Men's doubles", '24', '1400'],
      ["Women's doubles", '16', '1400'],
      ['Mixed doubles', '24', '1400'],
    ]);
    expect(d.format).toMatchObject({
      stage: 'groups',
      groupCount: 2,
      qualifiersPerGroup: 2,
      matchMinutes: 30,
      pointsPerWin: 2,
    });
    expect(d.rules).toMatchObject({
      scoring: 'sideout',
      target: 11,
      bestOf: 3,
      timeoutsPerGame: 2,
    });
    expect(d.restMinutes).toBe('10');
    expect(d.form.fields.find((f) => f.key === 'partner')).toMatchObject({
      isLocked: true,
      state: 'required',
    });
    expect(WizardDraftSchema.parse(d)).toEqual(d);
  });

  it('resets categories, form and stage when the type changes (C-18)', () => {
    const d = { ...make(), name: 'Winter Open' };
    const singles = setType(d, 'singles');
    expect(singles.name).toBe('Winter Open');
    // No presets (Part A rule 3): a new type starts with no categories.
    expect(singles.categories).toEqual([]);
    expect(singles.rules).toMatchObject({ scoring: 'rally', target: 15, bestOf: 1 });
    expect(singles.form.fields.some((f) => f.key === 'partner')).toBe(false);
    expect(singles.form.controls.allowsPartnerRequests).toBe(false);
    const league = setType(d, 'league');
    expect(league.format.stage).toBe('rr');
    expect(league.league).toMatchObject({ fee: '', squadMin: '', squadMax: '' });
    expect(league.league?.tieMatches).toEqual([]);
    expect(league.form.fields.filter((f) => f.isLocked).map((f) => f.key)).toEqual([
      'name',
      'mobile',
      'team',
      'owner',
      'rules',
    ]);
    expect(setType(d, 'doubles')).toBe(d);
  });

  it('refuses a missing name and an end before the start on Details', () => {
    const d = make();
    expect(validateStep({ ...d, name: ' ' }, 1).name).toBe('Give the tournament a name.');
    const e = validateStep(
      { ...d, name: 'Winter Open', startsOn: '2026-12-14', endsOn: '2026-12-13' },
      1,
    );
    expect(e.endsOn).toBe('The tournament cannot end before it starts.');
    expect(
      validateStep({ ...d, name: 'Winter Open', startsOn: '2026-12-13', endsOn: '2026-12-14' }, 1),
    ).toEqual({});
  });

  it('needs one category on, a name and a limit of at least 1', () => {
    const d = make();
    expect(
      validateStep({ ...d, categories: d.categories.map((c) => ({ ...c, isOffered: false })) }, 2)
        .categories,
    ).toBe('Pick at least one category.');
    const bad = { ...d, categories: [{ ...d.categories[0]!, name: '', limit: '0' }] };
    const errors = validateStep(bad, 2);
    expect(errors[`cat.${bad.categories[0]!.key}.name`]).toBe('Give the category a name.');
    expect(errors[`cat.${bad.categories[0]!.key}.limit`]).toBe('The limit is a whole number from 1 to 512, or blank for no limit.');
  });

  it('checks the league squad and the tie', () => {
    const d = fillStarters(setType(make(), 'league'));
    const league = d.league!;
    expect(validateStep({ ...d, league: { ...league, squadMin: '11' } }, 2).squadMin).toBe(
      'The fewest players cannot be more than the most.',
    );
    expect(validateStep({ ...d, league: { ...league, tieMatches: [] } }, 2).tieMatches).toBe(
      'Choose at least one match for each tie.',
    );
  });

  it('checks the rest and the entry dates', () => {
    const d = make();
    expect(validateStep({ ...d, restMinutes: '61' }, 3).restMinutes).toBe(
      'Rest must be between 0 and 60 minutes.',
    );
    expect(validateStep({ ...d, restMinutes: '-1' }, 3).restMinutes).toBe(
      'Rest must be between 0 and 60 minutes.',
    );
    const same = {
      ...d,
      form: {
        ...d.form,
        controls: { ...d.form.controls, opensOn: '2026-12-01', closesOn: '2026-12-01' },
      },
    };
    expect(validateStep(same, 4).closesOn).toBe('Entries must close after they open.');
  });

  it('gives a category override its own scoring and the golden point of its own target', () => {
    const d = { ...make(), golden: true };
    expect(finalRules(d, null)).toMatchObject({ target: 11, goldenPointAt: 10, winBy: 2 });
    expect(finalRules(d, { scoring: 'rally', target: 15, bestOf: 1 })).toMatchObject({
      scoring: 'rally',
      target: 15,
      bestOf: 1,
      goldenPointAt: 14,
      timeoutsPerGame: 2,
    });
    const plain = finalRules({ ...d, golden: false }, { scoring: 'rally', target: 21, bestOf: 1 });
    expect(plain.timeoutsPerGame).toBe(3);
    expect('goldenPointAt' in plain).toBe(false);
  });

  it('builds the payload the API takes, with only the categories that are on, in paise', () => {
    const d = { ...make(), name: 'Winter Open', startsOn: '2026-12-13', endsOn: '2026-12-14' };
    d.categories[1] = { ...d.categories[1]!, limit: '12', fee: '1200' };
    d.categories[2] = { ...d.categories[2]!, isOffered: false };
    d.form.controls = { ...d.form.controls, opensOn: '2026-11-27', closesOn: '2026-12-12' };
    const p = toPayload(d);
    expect(p.categories.map((c) => [c.name, c.maxEntries, c.feePaise, c.feeUnit])).toEqual([
      ["Men's doubles", 24, 140_000, 'pair'],
      ["Women's doubles", 12, 120_000, 'pair'],
    ]);
    expect(p.form.controls.opensAt).toBe('2026-11-27T03:30:00.000Z');
    expect(p.form.controls.closesAt).toBe('2026-12-12T18:29:00.000Z');
    expect(p.league).toBeNull();
    expect(p.clientId).toBe('client-123456');
  });

  it('writes third place and rest as rules lines, and reads them back', () => {
    const d = { ...make(), thirdPlace: 'match' as const, restMinutes: '20' };
    const lines = extraRulesOf(d);
    expect(lines.map((l) => l.label)).toEqual(['Third place', 'Rest between matches']);
    expect(lines[1]!.text).toBe('At least 20 minutes between a side’s matches.');
    expect(
      extraRulesOf({ ...d, format: { ...d.format, stage: 'rr' } }).map((l) => l.label),
    ).toEqual(['Rest between matches']);
  });

  it('puts third place and the minimum rest in the format (ORG-068, D-C27)', () => {
    const d = { ...ready(), thirdPlace: 'consolation' as const, restMinutes: '20' };
    expect(toPayload(d).format).toMatchObject({ thirdPlace: 'consolation', minRestMinutes: 20 });
    const rr = { ...d, format: { ...d.format, stage: 'rr' as const } };
    expect(toPayload(rr).format).toMatchObject({ thirdPlace: 'none', minRestMinutes: 20 });
  });

  it('allows a rest of 0 to 60 minutes only', () => {
    expect(validateStep({ ...make(), restMinutes: '60' }, 3)).toEqual({});
    expect(validateStep({ ...make(), restMinutes: '0' }, 3)).toEqual({});
    expect(validateStep({ ...make(), restMinutes: '61' }, 3).restMinutes).toBe(
      'Rest must be between 0 and 60 minutes.',
    );
    expect(validateStep({ ...make(), restMinutes: '-5' }, 3).restMinutes).toBeDefined();
  });

  it('writes the golden point as a public rules line', () => {
    const lines = extraRulesOf({ ...make(), golden: true });
    expect(lines.find((l) => l.label === 'Golden point')?.text).toBe('Golden point at 10–10.');
    expect(extraRulesOf(make()).some((l) => l.label === 'Golden point')).toBe(false);
    // A golden point the organiser set later than one below the target (DPL: 14–14 in a game to 11).
    expect(extraRulesOf({ ...make(), golden: true, goldenAt: '14' }).find((l) => l.label === 'Golden point')?.text).toBe('Golden point at 14–14.');
  });

  it('adds the organiser’s own rules lines after the derived ones, skips blank ones, and reads them back on copy', () => {
    const d = { ...make(), ownRules: [{ label: 'Eligibility', text: 'Members of a Calcutta social club.' }, { label: ' ', text: '' }, { label: 'Prizes', text: 'Gold Cup winner ₹60,000.' }] };
    const lines = extraRulesOf(d);
    expect(lines.slice(-2)).toEqual([{ label: 'Eligibility', text: 'Members of a Calcutta social club.' }, { label: 'Prizes', text: 'Gold Cup winner ₹60,000.' }]);
    const p = toPayload({ ...ready(), startsOn: '2026-12-13', endsOn: '2026-12-14' });
    const copy = draftFromTournament({ ...p, league: null, venue: { name: p.venueName }, extraRules: lines, categories: [] }, RegistrationFormSchema.parse(p.form), 'client-copy-000001');
    expect(copy.ownRules.map((r) => r.label)).toEqual(['Eligibility', 'Prizes']);
    expect(WizardDraftSchema.parse({ ...make(), ownRules: undefined }).ownRules).toEqual([]);
  });

  it('carries a rating ceiling and an age group, and checks them (ORG-077)', () => {
    const d = ready();
    d.categories[0] = { ...d.categories[0]!, ceiling: '3.50', minAge: '', maxAge: '' };
    d.categories[1] = { ...d.categories[1]!, ceiling: '', minAge: '35', maxAge: '' };
    const p = toPayload({ ...d, startsOn: '2026-12-13', endsOn: '2026-12-14' });
    expect(p.categories[0]).toMatchObject({ ratingCeiling: 3.5, ageGroup: null });
    expect(p.categories[1]).toMatchObject({
      ratingCeiling: null,
      ageGroup: { minAge: 35, maxAge: null },
    });
    expect(p.categories[2]).toMatchObject({ ratingCeiling: null, ageGroup: null });
    const bad = make();
    const key0 = bad.categories[0]!.key;
    const key1 = bad.categories[1]!.key;
    bad.categories[0] = { ...bad.categories[0]!, ceiling: '9' };
    bad.categories[1] = { ...bad.categories[1]!, minAge: '40', maxAge: '30' };
    const errors = validateStep(bad, 2);
    expect(errors[`cat.${key0}.ceiling`]).toBe('A rating ceiling is a number from 1.00 to 8.00.');
    expect(errors[`cat.${key1}.age`]).toBe('The lowest age is above the highest.');
  });

  it('duplicates a tournament without its dates and photos (ORG-072)', () => {
    const base = make();
    const payload = toPayload({
      ...base,
      name: 'Summer Slam 2026',
      startsOn: '2026-06-01',
      endsOn: '2026-06-02',
      form: {
        ...base.form,
        controls: { ...base.form.controls, opensOn: '2026-05-01', closesOn: '2026-05-30' },
      },
    });
    const copy = draftFromTournament(
      {
        name: payload.name,
        type: 'doubles',
        venue: { name: payload.venueName },
        courtCount: 4,
        format: payload.format,
        league: null,
        extraRules: [{ label: 'Third place', text: 'A match between the semi-final losers.' }],
        categories: payload.categories.map((c) => ({
          ...c,
          rules: base.rules,
          isOffered: c.isOffered ?? true,
        })),
      },
      RegistrationFormSchema.parse(payload.form),
      'client-copy-0001',
    );
    expect(copy.name).toBe('Summer Slam 2026 (copy)');
    expect([
      copy.startsOn,
      copy.endsOn,
      copy.form.controls.opensOn,
      copy.form.controls.closesOn,
    ]).toEqual(['', '', '', '']);
    expect([copy.coverPhotoId, copy.galleryIds]).toEqual([null, []]);
    expect(copy.step).toBe(1);
    expect(copy.thirdPlace).toBe('match');
    expect(copy.categories.map((c) => c.name)).toEqual([
      "Men's doubles",
      "Women's doubles",
      'Mixed doubles',
    ]);
  });
});
