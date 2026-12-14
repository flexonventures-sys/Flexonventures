/**
 * The live server (server/engine.ts) keeps its own list of handlers: every method of the contract must reach one,
 * or the live web app answers "There is no method" where the mock works. Also runs IV-AI's guide.ask on it.
 */
import { apiSpec } from '../../client';
import { initialDb, runCall, type Db } from '../../../../server/engine';

const ORGANISER = 'org@flexon.test';
const NOW = Date.parse('2026-10-01T06:30:00.000Z');

describe('live server: every contract method has a handler', () => {
  it('no method answers not_found', () => {
    const s = { db: initialDb([{ email: ORGANISER, name: 'Test organiser' }], NOW) as Db };
    const missing: string[] = [];
    for (const [ns, methods] of Object.entries(apiSpec)) {
      for (const name of Object.keys(methods)) {
        const out = runCall(s, { method: `${ns}.${name}`, input: {}, sessionKey: null, origin: 'test', now: NOW });
        if (!out.result.ok && out.result.error.code === 'not_found' && /There is no method/.test(out.result.error.message)) missing.push(`${ns}.${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('guide.ask answers an organiser with the offline guide', () => {
    const s = { db: initialDb([{ email: ORGANISER, name: 'Test organiser' }], NOW) as Db };
    let key: string | null = null;
    const call = (method: string, input: unknown) => {
      const out = runCall(s, { method, input, sessionKey: key, origin: 'test', now: NOW });
      key = out.sessionKey;
      return out;
    };
    const asked = call('auth.requestCode', { channel: 'email', role: 'organiser', email: ORGANISER }).result;
    if (!asked.ok) throw new Error(asked.error.message);
    const id = (asked.data as { id: string }).id;
    const code = (s.db.runtime.codeRequests.find((r) => r.id === id) as { code?: string } | undefined)?.code ?? '';
    const done = call('auth.verifyCode', { requestId: id, code }).result;
    if (!done.ok) throw new Error(done.error.message);
    const out = call('guide.ask', { messages: [{ role: 'user', text: 'Badminton doubles open, best of 3 to 21, 4 groups, top 2 to a knockout' }] });
    expect(out.result).toMatchObject({ ok: true, data: { source: 'offline', sport: 'badminton' } });
  });
});
