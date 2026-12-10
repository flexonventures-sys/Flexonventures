/**
 * The live server (server/engine.ts) has no payment gateway until Razorpay is connected: a registration form it
 * stores never collects the fee online, so a player's entry is settled without an order and the fee is taken at
 * the venue. Runs the real engine over a fresh store.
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
  const login = (input: Record<string, unknown>) => {
    const asked = call('auth.requestCode', input);
    if (!asked.ok) throw new Error(asked.error.message);
    const id = (asked.data as { id: string }).id;
    const code = (s.db.runtime.codeRequests.find((r) => r.id === id) as { code?: string } | undefined)?.code ?? '';
    const done = call('auth.verifyCode', { requestId: id, code });
    if (!done.ok) throw new Error(done.error.message);
    return done.data;
  };
  return { s, call, login, logout: () => (key = null) };
}

describe('live server: fees while online payment is not connected', () => {
  it('stores every form without online fee collection, and a paid category entry is settled without an order', () => {
    const { s, call, login, logout } = store();
    login({ channel: 'email', role: 'organiser', email: ORGANISER });
    const made = call('tournaments.create', draft({ type: 'singles', categories: [{ name: "Men's singles", discipline: 'singles', eligibility: 'men', maxEntries: 8, feePaise: 50_000, feeUnit: 'player' }] }, { collectsFee: true }));
    if (!made.ok) throw new Error(made.error.message);
    expect(s.db.forms.map((f) => f.form.controls.collectsFee)).toEqual([false]);
    expect(call('payments.pay', {})).toMatchObject({ ok: false, error: { code: 'not_implemented' } });

    const cup = made.data as { id: string; categories: { id: string }[] };
    logout();
    login({ channel: 'whatsapp', role: 'player', mobile: '+919876500011' });
    const entered = call('entries.create', { tournamentId: cup.id, categoryId: cup.categories[0]?.id ?? '', answers: {}, partner: null, wantsPartner: false, team: null, acceptsRules: true });
    if (!entered.ok) throw new Error(`${entered.error.code}: ${entered.error.message}`);
    const { entry, order } = entered.data as { entry: { status: string }; order: unknown };
    expect(order).toBeNull();
    expect(entry.status).not.toBe('pending_payment');
  });
});
