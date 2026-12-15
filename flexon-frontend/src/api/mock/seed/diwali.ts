import { type Category, QuestionIdSchema, RefundIdSchema } from '../../../contract';

import { type Builder, cid, DOUBLES_RULES, tid } from './builder';
import { iso, VENUE_TIME_ZONE } from './clock';
import { entryForm } from './forms';
import { ALL_MEN, ALL_WOMEN, userOf } from './people';

const T = tid('diwali');

/**
 * Diwali Doubles Bash 2026: upcoming, entries always open on the rolling matchday (D-04). The category
 * counts are the prototype's 18, 14, 11 and 7 of 20, so 50 of 80 places are taken (C-13).
 */
export function seedDiwali(b: Builder): void {
  const { clock, seed } = b;
  const category = (key: string, name: string, eligibility: Category['eligibility']): Category => ({
    id: cid(`diwali-${key}`),
    tournamentId: T,
    name,
    discipline: eligibility === 'mixed' ? 'mixed' : 'doubles',
    eligibility,
    maxEntries: 20,
    feePaise: 140_000,
    feeUnit: 'pair',
    isOffered: true,
    rules: DOUBLES_RULES,
  });
  const md = category('md35', "Men's doubles 3.5", 'men');
  const wd = category('wd35', "Women's doubles 3.5", 'women');
  const xdOpen = category('xdo', 'Mixed doubles open', 'mixed');
  const xd30 = category('xd30', 'Mixed doubles 3.0', 'mixed');

  seed.tournaments.push({
    id: T,
    name: 'Diwali Doubles Bash 2026',
    sport: 'pickleball',
    type: 'doubles',
    status: 'upcoming',
    venue: { name: 'Flexon Arena, Salt Lake', timeZone: VENUE_TIME_ZONE },
    courtCount: 4,
    startsOn: clock.day(24),
    endsOn: clock.day(25),
    format: { stage: 'groups', groupCount: 2, qualifiersPerGroup: 2, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
    league: null,
    categories: [md, wd, xdOpen, xd30],
    extraRules: [],
    champions: [],
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    isFeatured: false,
    publishedAt: clock.at(-16, '11:00'),
    schedulePublishedAt: null,
    resultsPublishedAt: null,
    createdAt: clock.at(-17, '15:00'),
    updatedAt: clock.at(-16, '11:00'),
  });
  seed.forms.push({
    tournamentId: T,
    form: entryForm(
      'doubles',
      {
        // The prototype opens entries on 1 Oct, the day after its own matchday; here they opened two weeks ago.
        opensAt: clock.at(-14, '09:00'),
        closesAt: clock.at(18, '23:59'),
        closedByOrganiserAt: null,
        approval: 'manual',
        whenFull: 'waitlist',
        collectsFee: true,
        refundPolicy: 'until_close',
        allowsPartnerRequests: true,
        partnerHoldHours: 48,
      },
      [{ id: QuestionIdSchema.parse('diwali-q1'), label: 'Preferred playing time', answerType: 'short', options: [], isRequired: false }],
    ),
  });
  b.addAudit({ at: clock.at(-16, '11:00'), action: 'tournament_publish', tournamentId: T });

  let made = 0;
  const when = (): [number, string] => {
    made += 1;
    return [-13 + (made % 12), `${9 + (made % 11)}:${made % 2 ? '05' : '35'}`];
  };
  const approve = (entryId: ReturnType<Builder['addEntry']>, at: string) => b.addAudit({ at, action: 'entry_approve', tournamentId: T, entryId });
  const pairs = (people: string[]) => Array.from({ length: Math.floor(people.length / 2) }, (_, i) => [people[2 * i], people[2 * i + 1]] as [string, string]);
  const invite = (name: string, mobile: string) => ({ name, mobile, holdUntil: iso(clock.snapshotMs + 30 * 3_600_000), confirmedAt: null, resendAvailableAt: null });

  // Men's doubles 3.5: 18 confirmed pairs, seeded 1 to 18 in the order they entered (the prototype's seeds),
  // and one withdrawal. Aditya Jain is not in it: the organiser can still make him Aarav Sen's partner.
  const withdrawing = ['dm', 'deep-majumdar'];
  const menLeft = ALL_MEN.filter((id) => !['as', 'km', 'aj', ...withdrawing].includes(id));
  const first = b.addEntry({ tournamentId: T, category: md, players: ['as', 'km'], made: [-12, '19:20'], number: 'FX-2471', seed: 1, answers: { 'diwali-q1': 'Mornings' } });
  approve(first, clock.at(-11, '10:00'));
  pairs(menLeft.slice(0, 34)).forEach((players, i) => b.addEntry({ tournamentId: T, category: md, players, made: when(), seed: i + 2 }));
  // The prototype's one refund: Dev Malhotra, injury, 1,400 rupees, not processed yet.
  const withdrawn = b.addEntry({ tournamentId: T, category: md, players: withdrawing, made: [-9, '18:00'], status: 'withdrawn' });
  const refunded = seed.payments.find((p) => p.entryId === withdrawn);
  if (refunded) {
    refunded.status = 'refund_pending';
    seed.refunds.push({
      id: RefundIdSchema.parse('refund-0001'),
      paymentId: refunded.id,
      entryId: withdrawn,
      tournamentId: T,
      amountPaise: refunded.amountPaise,
      reason: 'Injury',
      status: 'requested',
      requestedBy: userOf('dm'),
      requestedAt: clock.at(-1, '16:30'),
      processedAt: null,
      gatewayRefundId: null,
    });
    b.addAudit({ at: clock.at(-1, '16:30'), action: 'entry_withdraw', by: { role: 'player', player: 'dm' }, tournamentId: T, entryId: withdrawn, reason: 'Injury' });
    b.addAudit({ at: clock.at(-1, '16:30'), action: 'refund_request', by: { role: 'player', player: 'dm' }, tournamentId: T, entryId: withdrawn, paymentId: refunded.id, reason: 'Injury' });
  }

  // Women's doubles 3.5: 14 places held; Gupta / Pillai wait for review, one entry waits for a partner.
  const womenLeft = ALL_WOMEN.filter((id) => !['rk', 'ab', 'pg', 'kp'].includes(id));
  approve(b.addEntry({ tournamentId: T, category: wd, players: ['rk', 'ab'], made: [-12, '20:00'] }), clock.at(-11, '10:02'));
  b.addEntry({ tournamentId: T, category: wd, players: ['pg', 'kp'], made: [0, '10:42'], status: 'pending_review' });
  pairs(womenLeft.slice(0, 22)).forEach((players) => b.addEntry({ tournamentId: T, category: wd, players, made: when() }));
  b.addEntry({ tournamentId: T, category: wd, players: [womenLeft[22] ?? 'rk'], made: [-2, '21:15'], status: 'pending_partner', partnerInvite: invite('Anusha Pal', '+919830077003') });

  // Mixed doubles open: 11 places held; Banerjee / Roy wait for review. Aarav Sen has one Diwali entry, the
  // men's doubles one; Dev Malhotra is out injured.
  b.addEntry({ tournamentId: T, category: xdOpen, players: ['nb', 'ir'], made: [0, '11:18'], status: 'pending_review' });
  const mixedMen = ALL_MEN.filter((id) => !['nb', 'as', 'dm'].includes(id));
  const mixedWomen = ALL_WOMEN.filter((id) => id !== 'ir');
  const mixed = (i: number) => {
    const [man, woman] = [mixedMen[i], mixedWomen[i]];
    if (!man || !woman) throw new RangeError('diwali seed: not enough players for the mixed categories');
    return [man, woman];
  };
  for (let i = 0; i < 10; i += 1) b.addEntry({ tournamentId: T, category: xdOpen, players: mixed(i), made: when() });
  // Mixed doubles 3.0: 7 places held, by other players (Tanvi Shah is not one of them).
  for (let i = 10; i < 17; i += 1) b.addEntry({ tournamentId: T, category: xd30, players: mixed(i), made: when() });
}
