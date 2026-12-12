/**
 * Player accounts on the live server (server/engine.ts): an organiser makes accounts by hand, unverified until the
 * player logs in with that mobile or email (which opens the same account); one mobile is never two accounts; a desk
 * entry only tags accounts that exist; an archived account is in no list, the organiser's included, but still logs in.
 */
import { initialDb, runCall, type Db } from '../../../../server/engine';

import { draft } from './harness';

const ORGANISER = 'org@flexon.test';
const NOW = Date.parse('2026-10-01T06:30:00.000Z');

function store() {
  const s = { db: initialDb([{ email: ORGANISER, name: 'Test organiser' }], NOW) as Db };
  let key: string | null = null;
  const call = (method: string, input: unknown) => {
    const out = runCall(s, { method, input, sessionKey: key, origin: 'test', now: NOW });
    if (out.sessionKey !== undefined) key = out.sessionKey;
    return out.result;
  };
  const ok = <T,>(method: string, input: unknown): T => {
    const r = call(method, input);
    if (!r.ok) throw new Error(`${method} ${r.error.code}: ${r.error.message}`);
    return r.data as T;
  };
  const login = (input: Record<string, unknown>) => {
    const id = ok<{ id: string }>('auth.requestCode', input).id;
    const code = (s.db.runtime.codeRequests.find((r) => r.id === id) as { code?: string } | undefined)?.code ?? '';
    return ok<{ playerId: string | null }>('auth.verifyCode', { requestId: id, code });
  };
  const organiser = () => {
    key = null;
    login({ channel: 'email', role: 'organiser', email: ORGANISER });
  };
  return { s, call, ok, login, organiser, logout: () => (key = null) };
}

type Profile = { player: { id: string; isMobileVerified: boolean }; contact: { mobile: string | null; mobileVerifiedAt: string | null; email: string | null; emailVerifiedAt: string | null } };

describe('live server: player accounts', () => {
  it('makes unverified accounts, refuses a second account on a mobile or email, and the first login opens the same account', () => {
    const { ok, call, login, organiser, logout } = store();
    organiser();
    const made = Array.from({ length: 25 }, (_, i) =>
      ok<Profile>('players.create', { name: `Player ${i + 1}`, mobile: `+9198765${String(10000 + i)}`, email: i % 2 === 0 ? `p${i}@club.in` : null, gender: i % 3 === 0 ? 'F' : 'M' }),
    );
    expect(made.every((p) => p.contact.mobileVerifiedAt === null && p.contact.emailVerifiedAt === null && !p.player.isMobileVerified)).toBe(true);
    expect(ok<{ total: number }>('players.listAll', { limit: 100 }).total).toBe(25);
    // One mobile, one account, whoever tries.
    expect(call('players.create', { name: 'Copy', mobile: '+919876510000', email: null, gender: 'M' })).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(call('players.create', { name: 'Copy', mobile: null, email: 'P0@club.in', gender: 'M' })).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(call('players.create', { name: 'Nobody', mobile: null, email: null, gender: 'M' })).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(call('players.changeMobile', { playerId: made[1]?.player.id, mobile: '+919876510000', reason: 'testing a taken number' })).toMatchObject({ ok: false, error: { code: 'conflict' } });
    // The organiser edits an account.
    expect(ok<Profile & { player: { name: string } }>('players.update', { playerId: made[1]?.player.id, patch: { name: 'Player Two' } }).player.name).toBe('Player Two');
    expect(call('players.update', { playerId: made[1]?.player.id, patch: { email: 'p0@club.in' } })).toMatchObject({ ok: false, error: { code: 'conflict' } });

    // The player logs in with the mobile the organiser registered: the same account, now verified.
    logout();
    expect(login({ channel: 'whatsapp', role: 'player', mobile: '+919876510000' }).playerId).toBe(made[0]?.player.id);
    const me = ok<Profile>('players.getMe', undefined);
    expect([me.contact.mobileVerifiedAt !== null, me.player.isMobileVerified]).toEqual([true, true]);
    // ... or with the email.
    logout();
    expect(login({ channel: 'email', role: 'player', email: 'p2@club.in' }).playerId).toBe(made[2]?.player.id);
    // A player cannot take a mobile another account has.
    expect(call('players.requestMobileChange', { mobile: '+919876510001' })).toMatchObject({ ok: false, error: { code: 'conflict' } });
    organiser();
    expect(ok<{ total: number }>('players.listAll', { limit: 100 }).total).toBe(25);
  });

  it('tags existing accounts into a tournament at the desk, never a new one, and once per category', () => {
    const { ok, call, organiser } = store();
    organiser();
    const cup = ok<{ id: string; categories: { id: string }[] }>('tournaments.create', draft({ type: 'doubles' }));
    const categoryId = cup.categories[0]?.id ?? '';
    const a = ok<Profile>('players.create', { name: 'Om Rai', mobile: '+919876500011', email: null, gender: 'M' }).player.id;
    const b = ok<Profile>('players.create', { name: 'Dev Rai', mobile: null, email: 'dev@club.in', gender: 'M' }).player.id;
    const desk = (input: Record<string, unknown>) => call('entries.addAtDesk', { tournamentId: cup.id, categoryId, players: [], teamName: null, isPaidAtDesk: true, ...input });
    expect(desk({ players: [{ name: 'New', mobile: '+919876500099' }, { name: 'Om Rai', mobile: '+919876500011' }] })).toMatchObject({ ok: false, error: { code: 'not_found' } });
    expect(desk({ playerIds: [a, a] })).toMatchObject({ ok: false, error: { code: 'validation' } });
    expect(desk({ playerIds: [a, b] })).toMatchObject({ ok: true, data: { status: 'confirmed' } });
    expect(desk({ playerIds: [a, b] })).toMatchObject({ ok: false, error: { code: 'duplicate_entry' } });
  });

  it('an archived account is in no list, the organiser directory included, and still logs in', () => {
    const { s, ok, call, login, organiser, logout } = store();
    organiser();
    const id = ok<Profile>('players.create', { name: 'Kept Away', mobile: '+919876500055', email: null, gender: 'M' }).player.id;
    const contact = s.db.contacts.find((c) => c.playerId === id);
    if (contact) contact.isArchived = true;
    expect(ok<{ total: number }>('players.listAll', { query: 'Kept' }).total).toBe(0);
    expect(ok<{ total: number }>('players.list', { query: 'Kept' }).total).toBe(0);
    expect(call('players.get', { playerId: id })).toMatchObject({ ok: false, error: { code: 'not_found' } });
    expect(call('players.create', { name: 'Copy', mobile: '+919876500055', email: null, gender: 'M' })).toMatchObject({ ok: false, error: { code: 'conflict' } });
    logout();
    expect(login({ channel: 'whatsapp', role: 'player', mobile: '+919876500055' }).playerId).toBe(id);
    expect(ok<{ name: string }>('players.get', { playerId: id }).name).toBe('Kept Away');
  });
});
