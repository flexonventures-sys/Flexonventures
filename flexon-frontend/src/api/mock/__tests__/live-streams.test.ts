/**
 * Live on PLAY: the YouTube live videos on FLEXON PLAY's home. Anyone reads what plays now (`site.getLiveStreams`);
 * only an organiser reads and saves the settings; links YouTube cannot play are refused naming the field; the switch
 * hides every video at once; each change is one `site_edit` line and one `site:home` `streams` event, in other tabs too.
 */
import { youtubeSourceOf } from '../../../contract';
import { createMemoryStorage } from '../../../storage/memory';

import { NOON, createHub, createTestMock, must, refusal } from './harness';

type Stream = { id: string; title: string; url: string; enabled: boolean };
const stream = (over: Partial<Stream> = {}): Stream => ({ id: 'live-court-1', title: 'Court 1 live', url: 'https://www.youtube.com/live/abcdefghijk?si=x', enabled: true, ...over });

describe('youtubeSourceOf', () => {
  it.each([
    ['https://www.youtube.com/live/abcdefghijk?si=share', { kind: 'video', id: 'abcdefghijk' }],
    ['https://youtube.com/watch?v=abcdefghijk&t=10', { kind: 'video', id: 'abcdefghijk' }],
    ['https://m.youtube.com/watch?v=abcdefghijk', { kind: 'video', id: 'abcdefghijk' }],
    ['https://youtu.be/abcdefghijk?si=x', { kind: 'video', id: 'abcdefghijk' }],
    ['https://www.youtube.com/embed/abcdefghijk', { kind: 'video', id: 'abcdefghijk' }],
    ['https://www.youtube.com/shorts/abcdefghijk', { kind: 'video', id: 'abcdefghijk' }],
    ['https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/live', { kind: 'channel', id: 'UCabcdefghijklmnopqrstuv' }],
  ])('reads %s', (link, source) => {
    expect(youtubeSourceOf(link)).toEqual(source);
  });

  it.each(['http://youtube.com/watch?v=abcdefghijk', 'https://www.youtube.com/@flexon/live', 'https://vimeo.com/123', 'https://youtube.com.evil.example/watch?v=abcdefghijk', 'https://youtu.be/short', 'not a link'])(
    'refuses %s',
    (link) => {
      expect(youtubeSourceOf(link)).toBeNull();
    },
  );
});

describe('site.getLiveStreams', () => {
  it('plays nothing until an organiser switches it on', async () => {
    const mock = createTestMock();
    await mock.as(null);
    expect(await must(mock.api.site.getLiveStreams())).toEqual({ streams: [] });
  });
});

describe('who may manage Live on PLAY', () => {
  it.each(['visitor', 'player', 'owner', 'referee'] as const)('refuses a %s the settings and every save', async (role) => {
    const mock = createTestMock();
    await mock.player();
    await mock.owner();
    await mock.referee(1);
    await mock.as(role === 'visitor' ? null : role);
    const code = role === 'visitor' ? 'unauthenticated' : 'forbidden';
    expect(await refusal(mock.api.site.getLiveStreamSettings())).toMatchObject({ code });
    expect(await refusal(mock.api.site.updateLiveStreamSettings({ isOn: true, streams: [stream()] as never }))).toMatchObject({ code });
    expect(await must(mock.api.site.getLiveStreams())).toEqual({ streams: [] });
  });
});

describe('site.updateLiveStreamSettings', () => {
  it('saves, logs, tells site:home, plays the videos that are on in order, and a repeat changes nothing', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const heard: string[] = [];
    mock.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    const streams = [stream(), stream({ id: 'live-court-2', title: 'Court 2', url: 'https://youtu.be/bcdefghijkl', enabled: false }), stream({ id: 'live-channel', title: 'FLEXON channel', url: 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/live' })];
    const saved = await must(mock.api.site.updateLiveStreamSettings({ isOn: true, streams: streams as never }));
    expect(saved).toMatchObject({ isOn: true, updatedAt: NOON });
    expect(saved.streams).toHaveLength(3);
    expect(heard).toEqual(['streams']);
    // PLAY gets ids to play, never the pasted link, and not the video that is off.
    expect(await must(mock.api.site.getLiveStreams())).toEqual({
      streams: [
        { id: 'live-court-1', title: 'Court 1 live', source: { kind: 'video', id: 'abcdefghijk' } },
        { id: 'live-channel', title: 'FLEXON channel', source: { kind: 'channel', id: 'UCabcdefghijklmnopqrstuv' } },
      ],
    });
    await must(mock.api.site.updateLiveStreamSettings({ isOn: true, streams: streams as never }));
    const log = await must(mock.api.audit.list({ action: 'site_edit' }));
    expect([log.total, heard.length]).toEqual([1, 1]);
    // The switch off hides every video but keeps them.
    await must(mock.api.site.updateLiveStreamSettings({ isOn: false, streams: streams as never }));
    expect(await must(mock.api.site.getLiveStreams())).toEqual({ streams: [] });
    expect((await must(mock.api.site.getLiveStreamSettings())).streams).toHaveLength(3);
    // A changed link plays the new video.
    await must(mock.api.site.updateLiveStreamSettings({ isOn: true, streams: [stream({ url: 'https://youtube.com/watch?v=zyxwvutsrqp' })] as never }));
    expect((await must(mock.api.site.getLiveStreams())).streams).toEqual([{ id: 'live-court-1', title: 'Court 1 live', source: { kind: 'video', id: 'zyxwvutsrqp' } }]);
  });

  it('refuses a link YouTube cannot play, a short title, a repeated id and a seventh video, naming the field', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const save = (streams: Stream[]) => refusal(mock.api.site.updateLiveStreamSettings({ isOn: true, streams: streams as never }));
    expect(await save([stream(), stream({ id: 'live-court-2', url: 'https://www.youtube.com/@flexon/live' })])).toMatchObject({ code: 'validation', field: 'streams.1.url' });
    expect(await save([stream({ title: 'x' })])).toMatchObject({ code: 'validation', field: 'streams.0.title' });
    expect(await save([stream(), stream()])).toMatchObject({ code: 'validation', field: 'streams.1.id' });
    expect(await save(Array.from({ length: 7 }, (_, i) => stream({ id: `live-court-${i + 1}` })))).toMatchObject({ code: 'validation' });
    expect((await must(mock.api.site.getLiveStreamSettings())).streams).toEqual([]);
  });
});

describe('another tab', () => {
  it('hears the change on site:home and plays the new video, logged in or not', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const organiser = createTestMock({ channel, storage });
    const visitor = createTestMock({ channel, storage });
    await organiser.organiser();
    await organiser.controls.flush();
    await visitor.as(null);
    const heard: string[] = [];
    visitor.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    await must(organiser.api.site.updateLiveStreamSettings({ isOn: true, streams: [stream()] as never }));
    expect(heard).toEqual(['streams']);
    expect((await must(visitor.api.site.getLiveStreams())).streams.map((s) => s.id)).toEqual(['live-court-1']);
  });
});
