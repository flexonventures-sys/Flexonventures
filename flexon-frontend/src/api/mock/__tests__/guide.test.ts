/** Production: IV-AI (guide.ask) on the mock: organisers only, an offline plan in the builder's words. */
import { builderKnowledge } from '../../../copy/iv-ai';

import { AARAV, codeOf, createTestMock, must } from './harness';

describe('IV-AI, the Tournament Builder Guide', () => {
  it('answers an organiser with the builder steps for the sport and what it cannot do', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const reply = await must(
      mock.api.guide.ask({
        messages: [{ role: 'user', text: 'Map this onto the builder' }],
        attachment: { name: 'rules.docx', kind: 'text', text: 'Badminton singles knockout, best of 3 games to 21 capped at 30, a bronze match. Prize money ₹20,000. Timed matches of 30 minutes, whoever leads when time is up wins.' },
      }),
    );
    expect([reply.source, reply.sport]).toEqual(['offline', 'badminton']);
    expect(reply.text).toContain('Step 1 · Type');
    expect(reply.text).toContain('Sport: Badminton');
    expect(reply.text).toContain('Points to win a game: 21');
    expect(reply.text).toContain('Capped at 29');
    expect(reply.text).toContain('Third place: A match');
    expect(reply.text).toContain('Prize money');
    expect(reply.text).toContain('Timed matches');
  });

  it('a PDF needs the connected IV-AI; a plain question gets the sports', async () => {
    const mock = createTestMock();
    await mock.organiser();
    expect((await must(mock.api.guide.ask({ messages: [{ role: 'user', text: 'Read this' }], attachment: { name: 'f.pdf', kind: 'pdf', data: 'JVBERi0x' } }))).text).toContain('cannot read PDFs');
    expect((await must(mock.api.guide.ask({ messages: [{ role: 'user', text: 'What can you do?' }] }))).text).toContain('Table tennis');
  });

  it('is for organisers only, and checks its input', async () => {
    const mock = createTestMock();
    await mock.player(AARAV);
    expect(await codeOf(mock.api.guide.ask({ messages: [{ role: 'user', text: 'Hello' }] }))).toBe('forbidden');
    await mock.organiser();
    expect(await codeOf(mock.api.guide.ask({ messages: [{ role: 'assistant', text: 'Hello' }] }))).toBe('validation');
  });

  it('knows every sport, every format and every step', () => {
    const k = builderKnowledge();
    for (const word of ['Pickleball', 'Padel', 'Badminton', 'Tennis', 'Table tennis', 'Squash', 'Americano', 'Box league', 'Step 5 · Registration form', 'What FLEXON does not do', 'Match tie-break to 10']) expect(k).toContain(word);
  });
});
