/**
 * The fixes of `docs/security-review.md` that live in the data boundary, as the mock enforces them and the backend
 * must (SEC-01 to SEC-06, SEC-11, SEC-13, SEC-15, SEC-17, SEC-18, SEC-20, SEC-22).
 */
import { ANSWERS_MAX, CODE_POLICY, SESSION_POLICY, channelCatalogue, SetPinInputSchema, SubmitScoreInputSchema, isGuessablePin, pinLockSecondsAfter } from '../../../contract';
import { createMemoryStorage } from '../../../storage/memory';

import { AARAV, KABIR, MINUTE, NEW_MOBILE, NOON, TANVI, codeOf, createHub, createTestMock, must, photo, refusal } from './harness';

const HOUR = 60 * MINUTE;
const mobile = (n: number) => `+9198765${String(n).padStart(5, '0')}`;
const playerCode = (mock: ReturnType<typeof createTestMock>, to: string) => mock.api.auth.requestCode({ channel: 'whatsapp', role: 'player', mobile: to });

describe('SEC-01: code requests are limited across requests', () => {
  it('doubles the wait for each code nobody used, and caps a destination at five an hour', async () => {
    const mock = createTestMock();
    const waits: number[] = [];
    for (let i = 0; i < CODE_POLICY.requestsPerHour; i += 1) {
      const request = await must(playerCode(mock, NEW_MOBILE));
      waits.push((Date.parse(request.resendAvailableAt) - Date.parse(await mock.controls.clock.now())) / 1000);
      // Asking again before the timer is refused, with when to try (the fifth is past the hour's cap instead).
      const early = await refusal(playerCode(mock, NEW_MOBILE));
      if (i < CODE_POLICY.requestsPerHour - 1) expect([early.code, early.params?.retryAt]).toEqual(['rate_limited', request.resendAvailableAt]);
      await mock.controls.clock.set(request.resendAvailableAt);
    }
    expect(waits).toEqual([30, 60, 120, 240, 480]);
    expect((await refusal(playerCode(mock, NEW_MOBILE))).code).toBe('rate_limited');
    // An hour after the first, one more may go.
    await mock.controls.clock.advance(HOUR);
    expect(await codeOf(playerCode(mock, NEW_MOBILE))).toBe('ok');
  });

  it('carries wrong codes over to the next request and locks the destination for an hour at ten', async () => {
    const mock = createTestMock();
    let request = await must(playerCode(mock, AARAV));
    for (let i = 0; i < CODE_POLICY.maxAttempts; i += 1) await mock.api.auth.verifyCode({ requestId: request.id, code: '000000' });
    await mock.controls.clock.set(request.resendAvailableAt);
    // A new request does not give five fresh attempts on top: the hour's allowance is what is left.
    request = await must(playerCode(mock, AARAV));
    expect(request.attemptsLeft).toBe(CODE_POLICY.failuresPerHour - CODE_POLICY.maxAttempts);
    for (let i = 0; i < request.attemptsLeft - 1; i += 1) expect(await codeOf(mock.api.auth.verifyCode({ requestId: request.id, code: '000000' }))).toBe('code_invalid');
    const locked = await refusal(mock.api.auth.verifyCode({ requestId: request.id, code: '000000' }));
    expect(locked.code).toBe('too_many_attempts');
    // Locked: even the right code and a new request are refused until the hour is up.
    await mock.controls.clock.set(request.resendAvailableAt);
    expect(await codeOf(playerCode(mock, AARAV))).toBe('too_many_attempts');
    await mock.controls.clock.set(String(locked.params?.retryAt));
    await mock.controls.clock.advance(1000);
    expect((await mock.player(AARAV)).role).toBe('player');
  });

  it('caps one device at twenty unused codes an hour, whatever the destinations', async () => {
    const mock = createTestMock();
    for (let i = 0; i < CODE_POLICY.requestsPerDevicePerHour; i += 1) await must(playerCode(mock, mobile(i)));
    expect((await refusal(playerCode(mock, mobile(99)))).code).toBe('rate_limited');
    // Another device is not held up by this one.
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const first = createTestMock({ channel, storage, deviceId: 'device-a' });
    const second = createTestMock({ channel, storage, deviceId: 'device-b' });
    for (let i = 0; i < CODE_POLICY.requestsPerDevicePerHour; i += 1) await must(playerCode(first, mobile(i)));
    await first.controls.flush();
    expect(await codeOf(playerCode(second, mobile(99)))).toBe('ok');
  });

  it('lets a person who logs in start again: a right code clears the destination', async () => {
    const mock = createTestMock();
    for (let i = 0; i < CODE_POLICY.requestsPerHour + 2; i += 1) expect((await mock.player(AARAV)).role).toBe('player');
  });
});

describe('SEC-02, SEC-03: court PIN lockout', () => {
  it('locks one device for 1, 5, 15 then 60 minutes, never resets on a lock, and tells organisers', async () => {
    expect(CODE_POLICY.pinLockSteps).toEqual([60, 300, 900, 3600]);
    expect([5, 10, 15, 20, 25].map(pinLockSecondsAfter)).toEqual([60, 300, 900, 3600, 3600]);
    const mock = createTestMock();
    await mock.organiser();
    const heard: { failedToday: number; lockedUntil: string | null }[] = [];
    mock.api.realtime.subscribe('organiser:today', (event) => {
      if (event.type === 'pin_lockout') heard.push({ failedToday: event.failedToday, lockedUntil: event.lockedUntil });
    });
    const locks: number[] = [];
    for (let round = 0; round < 4; round += 1) {
      for (let i = 1; i < CODE_POLICY.pinMaxAttempts; i += 1) {
        const wrong = await refusal(mock.api.auth.loginReferee({ court: 1, pin: '0000' }));
        expect([wrong.code, wrong.params?.attemptsLeft]).toEqual(['pin_invalid', CODE_POLICY.pinMaxAttempts - i]);
      }
      const lock = await refusal(mock.api.auth.loginReferee({ court: 1, pin: '0000' }));
      expect(lock.code).toBe('too_many_attempts');
      const until = String(lock.params?.retryAt);
      locks.push((Date.parse(until) - Date.parse(await mock.controls.clock.now())) / 1000);
      // While locked, even the right PIN waits.
      expect(await codeOf(mock.api.auth.loginReferee({ court: 1, pin: '2580' }))).toBe('too_many_attempts');
      await mock.controls.clock.set(until);
    }
    expect(locks).toEqual([60, 300, 900, 3600]);
    // Each lock reached the organiser's board, with the court's count for the day.
    expect(heard.map((h) => [h.failedToday, h.lockedUntil !== null])).toEqual([[5, true], [10, true], [15, true], [20, true]]);
    // The right PIN after the lock logs in and starts the device's count again.
    await mock.as(null);
    await mock.referee(1);
  });

  it('locks only the device that guessed: the referee on another device still logs in, and a new PIN clears every lock', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const stranger = createTestMock({ channel, storage, deviceId: 'stranger' });
    const referee = createTestMock({ channel, storage, deviceId: 'referee-phone' });
    const desk = createTestMock({ channel, storage, deviceId: 'desk' });
    await desk.organiser();
    await desk.controls.flush();
    const heard: (string | null)[] = [];
    desk.api.realtime.subscribe('organiser:today', (event) => {
      if (event.type === 'pin_lockout') heard.push(event.lockedUntil);
    });
    for (let i = 0; i < CODE_POLICY.pinMaxAttempts; i += 1) await stranger.api.auth.loginReferee({ court: 2, pin: '1111' });
    await stranger.controls.flush();
    expect(await codeOf(stranger.api.auth.loginReferee({ court: 2, pin: '2580' }))).toBe('too_many_attempts');
    expect((await referee.referee(2)).court).toBe(2);
    // Misses from several devices add up for the court: the tenth tells organisers, with no lock (another device).
    for (let i = 0; i < CODE_POLICY.pinMaxAttempts - 1; i += 1) await referee.api.auth.loginReferee({ court: 2, pin: '1111' });
    await referee.referee(2);
    const third = createTestMock({ channel, storage, deviceId: 'third' });
    await third.api.auth.loginReferee({ court: 2, pin: '1111' });
    await third.controls.flush();
    expect(heard).toEqual([expect.stringMatching(/Z$/), null]);
    await referee.organiser();
    await must(referee.api.setup.setPin({ court: 2, pin: '4826' }));
    await referee.controls.flush();
    await stranger.as(null);
    expect(await codeOf(stranger.api.auth.loginReferee({ court: 2, pin: '4826' }))).toBe('ok');
  });

  it('refuses a guessable PIN and never makes one', async () => {
    for (const pin of ['0000', '1111', '1234', '9876', '0123', '1212', '1990', '2026']) expect([pin, isGuessablePin(pin)]).toEqual([pin, true]);
    for (const pin of ['2580', '4826', '7392', '5381', '1357']) expect([pin, isGuessablePin(pin)]).toEqual([pin, false]);
    expect(SetPinInputSchema.safeParse({ court: 1, pin: '1234' }).success).toBe(false);
    const mock = createTestMock();
    await mock.organiser();
    expect((await refusal(mock.api.setup.setPin({ court: 1, pin: '4321' }))).field).toBe('pin');
    for (let i = 0; i < 20; i += 1) {
      await must(mock.api.setup.setPin({ court: 1 }));
      const { code } = await must(mock.api.auth.demoCodeHint({ kind: 'court_pin', court: 1 }));
      expect([code, isGuessablePin(code)]).toEqual([code, false]);
    }
  });
});

describe('SEC-04: the scorer lock is a token bound to the session', () => {
  it('never puts a device id on a channel or in an answer anyone else can read', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const heard: unknown[] = [];
    mock.api.realtime.subscribe('match:m101', (event) => heard.push(event));
    const claimed = await must(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'secret-phone-id' }));
    expect(claimed.scorerToken).toMatch(/^scorer-[0-9a-f]{32}$/);
    expect(claimed.lockedBy).toMatch(/^lock-/);
    const court = await must(mock.api.scoring.getCourt({ court: 1 }));
    expect(court.scorer?.scorerToken).toBeUndefined();
    expect(JSON.stringify([heard, court])).not.toContain('secret-phone-id');
    expect(JSON.stringify(heard)).not.toContain(claimed.scorerToken ?? 'none');
  });

  it('refuses a write without the token while the scorer is held, and a token from another session', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    const claimed = await must(mock.client.scoring.claim({ matchId: 'm101', deviceId: 'phone-a' } as never));
    const event = { type: 'rally' as const, winner: 0 as const, clientId: 'k:54', seq: 54, at: NOON };
    expect(await codeOf(mock.client.scoring.submit({ matchId: 'm101', events: [event] } as never))).toBe('scorer_locked');
    // The same court's PIN on another phone is another session: the first token is no use to it.
    await mock.as(null);
    await mock.referee(1);
    expect(await codeOf(mock.client.scoring.submit({ matchId: 'm101', scorerToken: claimed.scorerToken, events: [event] } as never))).toBe('scorer_locked');
  });

  it('lets a referee take over only with the PIN again, counted like a login', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    await must(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-a' }));
    expect(await codeOf(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-b', force: true }))).toBe('scorer_locked');
    expect(await codeOf(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-b', force: true, pin: '0000' }))).toBe('pin_invalid');
    const taken = await must(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-b', force: true, pin: '2580' }));
    expect(taken.scorerToken).toBeDefined();
    await mock.organiser();
    expect((await must(mock.api.audit.list({ matchId: 'm101', action: 'scorer_takeover' }))).total).toBe(1);
  });

  it('gives the scorer back when the referee logs out', async () => {
    const mock = createTestMock();
    await mock.referee(1);
    await must(mock.api.scoring.claim({ matchId: 'm101', deviceId: 'phone-a' }));
    await must(mock.api.auth.logout());
    await mock.organiser();
    expect((await must(mock.api.scoring.getCourt({ court: 1 }))).scorer?.lockedBy).toBeNull();
  });
});

describe('SEC-05: channels are read-only for clients', () => {
  it('says so for every channel in the catalogue', async () => {
    for (const entry of Object.values(channelCatalogue)) expect(entry.access).toContain('Nobody may send');
  });
});

describe('SEC-06: a code request tells nothing about who is registered', () => {
  it('sends nothing to an unregistered owner mobile or organiser email, and answers the same shape', async () => {
    const mock = createTestMock();
    const owner = await must(mock.api.auth.requestCode({ channel: 'whatsapp', role: 'owner', mobile: TANVI }));
    const organiser = await must(mock.api.auth.requestCode({ channel: 'email', role: 'organiser', email: 'not-on-the-list@example.com' }));
    const real = await must(mock.api.auth.requestCode({ channel: 'whatsapp', role: 'owner', mobile: KABIR }));
    for (const request of [owner, organiser]) expect(Object.keys(request).sort()).toEqual(Object.keys(real).sort());
    expect([owner.isNewAccount, organiser.isNewAccount, real.isNewAccount]).toEqual([false, false, false]);
    await mock.organiser();
    const sent = (await must(mock.api.alerts.listOutbox({ limit: 50 }))).items.filter((m) => m.kind === 'login_code');
    expect(sent.map((m) => m.sentTo)).toEqual(expect.arrayContaining([expect.stringContaining(KABIR.slice(-4))]));
    expect(sent.some((m) => m.sentTo.endsWith(TANVI.slice(-4)) || m.sentTo.includes('example.com'))).toBe(false);
  });
});

describe('SEC-11: sessions end when idle and at an absolute limit', () => {
  it('ends an organiser session after 12 idle hours, moves the end on with use, and never past 7 days', async () => {
    expect(SESSION_POLICY.organiser).toEqual({ idleHours: 12, absoluteDays: 7 });
    const mock = createTestMock();
    const session = await mock.organiser();
    expect(Date.parse(session.expiresAt) - Date.parse(session.startedAt)).toBe(12 * HOUR);
    await mock.controls.clock.advance(11 * HOUR);
    const moved = await must(mock.api.auth.getSession());
    expect(Date.parse(moved?.expiresAt ?? '') - Date.parse(session.startedAt)).toBe(23 * HOUR);
    for (let step = 0; step < 16; step += 1) {
      await mock.controls.clock.advance(11 * HOUR);
      await mock.api.auth.getSession();
    }
    // Used every 11 hours, it still ends 7 days after the login.
    expect(await must(mock.api.auth.getSession())).toBeNull();
    await mock.controls.clock.set(NOON);
    const fresh = await mock.organiser();
    await mock.controls.clock.advance(12 * HOUR + 1000);
    expect(await must(mock.api.auth.getSession())).toBeNull();
    expect(fresh.role).toBe('organiser');
  });

  it('ends a referee session at midnight at the venue', async () => {
    const mock = createTestMock();
    const session = await mock.referee(1);
    expect(session.expiresAt).toBe('2026-09-30T18:30:00.000Z');
  });
});

describe('SEC-13: uploads', () => {
  it('refuses SVG, also when it says it is a PNG', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const svg = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')}`;
    expect(await codeOf(mock.api.media.upload(photo('tournament_gallery', 'kol26', svg)))).toBe('unsupported_type');
    const disguised = `data:image/png;base64,${svg.slice(svg.indexOf(',') + 1)}`;
    expect(await codeOf(mock.api.media.upload(photo('tournament_gallery', 'kol26', disguised)))).toBe('unsupported_type');
  });

  it('keeps no EXIF of a JPEG that skipped the resize', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const exif = '\xff\xe1\x00\x10Exif\x00\x00GPS:22.5';
    const jpeg = `data:image/jpeg;base64,${btoa(`\xff\xd8${exif}\xff\xdb\x00\x03\x00\xff\xda\x00\x02pixels\xff\xd9`)}`;
    const stored = await must(mock.api.media.upload(photo('tournament_gallery', 'kol26', jpeg)));
    expect(stored.url.startsWith('data:') ? atob(stored.url.slice(stored.url.indexOf(',') + 1)) : '').not.toContain('Exif');
    expect(stored.bytes).toBe(atob(jpeg.slice(jpeg.indexOf(',') + 1)).length - exif.length);
  });
});

describe('SEC-15: enquiries', () => {
  it('takes at most five an hour from one device, and a repeat of the same one is free', async () => {
    const mock = createTestMock();
    const enquiry = (n: number) => ({ clientId: `enquiry-sec-${n}`, name: 'Rina Shah', mobile: mobile(n), email: 'rina@example.com', message: 'A court for our club, please.', pillar: 'venues' as const });
    for (let n = 0; n < 5; n += 1) await must(mock.api.enquiries.create(enquiry(n)));
    expect(await codeOf(mock.api.enquiries.create(enquiry(0)))).toBe('ok');
    expect((await refusal(mock.api.enquiries.create(enquiry(5)))).code).toBe('rate_limited');
    await mock.controls.clock.advance(HOUR);
    expect(await codeOf(mock.api.enquiries.create(enquiry(6)))).toBe('ok');
  });
});

describe('SEC-17: a changed login mobile', () => {
  it('tells the old and the new number', async () => {
    const mock = createTestMock();
    await mock.organiser();
    await must(mock.api.players.changeMobile({ playerId: 'as', mobile: NEW_MOBILE, reason: 'New SIM' }));
    const told = (await must(mock.api.alerts.listOutbox({ limit: 10 }))).items.filter((m) => m.kind === 'login_changed').map((m) => m.sentTo.slice(-4));
    expect(told).toEqual(expect.arrayContaining([AARAV.slice(-4), NEW_MOBILE.slice(-4)]));
  });
});

describe('SEC-18: ids and tokens nobody can guess', () => {
  it('makes code request ids and link tokens from 128 random bits', async () => {
    const mock = createTestMock();
    const [a, b] = [await must(playerCode(mock, mobile(1))), await must(playerCode(mock, mobile(2)))];
    expect(a.id).toMatch(/^code-[0-9a-f]{32}$/);
    expect(a.id).not.toBe(b.id);
  });
});

describe('SEC-20, SEC-22: bounded inputs', () => {
  it('refuses a clientId over 120 characters and an entry with more than 40 answers', () => {
    const long = { type: 'rally', winner: 0, clientId: 'x'.repeat(121), seq: 0, at: NOON };
    expect(SubmitScoreInputSchema.safeParse({ matchId: 'm101', events: [long] }).success).toBe(false);
    expect(SubmitScoreInputSchema.safeParse({ matchId: 'm101', events: [{ ...long, clientId: 'x'.repeat(120) }] }).success).toBe(true);
    expect(ANSWERS_MAX).toBe(40);
  });

  it('answers validation for too many answers', async () => {
    const mock = createTestMock();
    await mock.player(AARAV);
    const answers = Object.fromEntries(Array.from({ length: ANSWERS_MAX + 1 }, (_, i) => [`q${i}`, 'yes']));
    expect(await codeOf(mock.api.entries.create({ tournamentId: 'diwali', categoryId: 'diwali-wd35', answers, partner: null, wantsPartner: true, team: null, acceptsRules: true }))).toBe('validation');
  });
});
