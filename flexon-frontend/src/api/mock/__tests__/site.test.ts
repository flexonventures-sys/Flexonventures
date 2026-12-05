/**
 * ORG-HOME (D-31): the FLEXON home's businesses. Anyone reads them; only an organiser edits or orders them;
 * FLEXON PLAY stays active; every change is one audit line and one `site:home` event, in this tab and the others.
 */
import { createMemoryStorage } from '../../../storage/memory';

import { PNG_1PX, createHub, createTestMock, must, refusal } from './harness';

const sitePhoto = (ownerId: string) => ({ purpose: 'site_photo' as const, ownerId, file: PNG_1PX, mime: 'image/png', bytes: atob(PNG_1PX.slice(PNG_1PX.indexOf(',') + 1)).length, width: 1, height: 1 });
const events = { key: 'events' as const, title: 'FLEXON EVENTS', line: 'Leagues and tournaments, planned and run end to end.', status: 'enquire' as const, photoId: 'media-home-events' };

describe('site.getHome', () => {
  it('gives anyone, logged in or not, the four businesses of the ecosystem image in order, with their pictures', async () => {
    const mock = createTestMock();
    const home = await must(mock.api.site.getHome());
    expect(home.businesses.map((b) => [b.key, b.title, b.status])).toEqual([
      ['play', 'FLEXON PLAY', 'active'],
      ['builds', 'FLEXON BUILDS', 'enquire'],
      ['events', 'FLEXON EVENTS', 'enquire'],
      ['venues', 'FLEXON VENUES', 'enquire'],
    ]);
    expect(home.businesses[0]?.line).toBe('Tournaments, player profiles, registrations, live scores and rankings.');
    // L-15: never "app".
    expect(JSON.stringify(home)).not.toMatch(/(?<!web )\bapps?\b/i);
    for (const b of home.businesses) expect([b.photo?.id, b.photo?.mime, b.photo?.url.endsWith(`/assets/images/home/${b.key}.webp`), b.actionLabel]).toEqual([`media-home-${b.key}`, 'image/webp', true, null]);
    // The pictures are public photos of their business.
    expect((await must(mock.api.media.list({ ownerId: 'venues', purpose: 'site_photo' }))).items.map((m) => m.id)).toEqual(['media-home-venues']);
  });
});

describe('who may change the home', () => {
  it.each(['visitor', 'player', 'owner', 'referee'] as const)('refuses a %s and changes nothing', async (role) => {
    const mock = createTestMock();
    await mock.player();
    await mock.owner();
    await mock.referee(1);
    await mock.as(role === 'visitor' ? null : role);
    const code = role === 'visitor' ? 'unauthenticated' : 'forbidden';
    expect(await refusal(mock.api.site.updateBusiness(events))).toMatchObject({ code });
    expect(await refusal(mock.api.site.reorderBusinesses({ keys: ['builds', 'play', 'events', 'venues'] }))).toMatchObject({ code });
    expect(await refusal(mock.api.media.upload(sitePhoto('events')))).toMatchObject({ code });
    await mock.organiser();
    expect((await must(mock.api.audit.list({ action: 'site_edit' }))).total).toBe(0);
    expect((await must(mock.api.site.getHome())).businesses.map((b) => b.key)).toEqual(['play', 'builds', 'events', 'venues']);
  });
});

describe('site.updateBusiness', () => {
  it('saves the fields, logs the change with before and after, and tells site:home', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const heard: string[] = [];
    mock.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    const saved = await must(mock.api.site.updateBusiness({ ...events, status: 'coming_soon', actionLabel: 'Plan an event' }));
    expect([saved.line, saved.status, saved.actionLabel, saved.photo?.id]).toEqual([events.line, 'coming_soon', 'Plan an event', 'media-home-events']);
    expect((await must(mock.api.site.getHome())).businesses[2]).toMatchObject({ key: 'events', line: events.line, status: 'coming_soon' });
    expect(heard).toEqual(['home']);
    const log = await must(mock.api.audit.list({ action: 'site_edit' }));
    expect(log.total).toBe(1);
    expect(log.items[0]).toMatchObject({ actor: { role: 'organiser' }, before: { key: 'events', status: 'enquire' }, after: { key: 'events', status: 'coming_soon', line: events.line } });
    // The same save again changes nothing: no second line, no event.
    await must(mock.api.site.updateBusiness({ ...events, status: 'coming_soon', actionLabel: 'Plan an event' }));
    expect([(await must(mock.api.audit.list({ action: 'site_edit' }))).total, heard.length]).toEqual([1, 1]);
  });

  it('keeps FLEXON PLAY active: any other status is play_status_locked; the others take any status', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const play = { key: 'play' as const, title: 'FLEXON PLAY', line: 'Tournaments, player profiles, registrations, live scores and rankings.', photoId: 'media-home-play' };
    for (const status of ['enquire', 'coming_soon'] as const) expect(await refusal(mock.api.site.updateBusiness({ ...play, status }))).toMatchObject({ code: 'play_status_locked', field: 'status' });
    expect((await must(mock.api.site.getHome())).businesses[0]?.status).toBe('active');
    expect((await must(mock.api.site.updateBusiness({ ...play, status: 'active', title: 'FLEXON PLAY HUB' }))).title).toBe('FLEXON PLAY HUB');
    for (const status of ['active', 'enquire', 'coming_soon'] as const) expect((await must(mock.api.site.updateBusiness({ ...events, status }))).status).toBe(status);
  });

  it('checks the line and the picture', async () => {
    const mock = createTestMock();
    await mock.organiser();
    expect(await refusal(mock.api.site.updateBusiness({ ...events, line: 'x'.repeat(141) }))).toMatchObject({ code: 'validation', field: 'line' });
    expect(await refusal(mock.api.site.updateBusiness({ ...events, line: '  short  ' }))).toMatchObject({ code: 'validation', field: 'line' });
    // Another business's picture, or a tournament photo, is not this business's picture.
    expect(await refusal(mock.api.site.updateBusiness({ ...events, photoId: 'media-home-venues' }))).toMatchObject({ code: 'validation', field: 'photoId' });
    // A new picture uploaded for the business is taken; none at all is too.
    const fresh = await must(mock.api.media.upload(sitePhoto('events')));
    expect((await must(mock.api.site.updateBusiness({ ...events, photoId: fresh.id }))).photo?.id).toBe(fresh.id);
    expect((await must(mock.api.site.updateBusiness({ ...events, photoId: null }))).photo).toBeNull();
    // A picture only an organiser adds, and only for a business that exists.
    expect(await refusal(mock.api.media.upload(sitePhoto('kolkata')))).toMatchObject({ code: 'not_found' });
  });

  it('takes a removed picture off its business and tells site:home', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const heard: string[] = [];
    mock.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    await must(mock.api.media.remove({ mediaId: 'media-home-builds' }));
    expect((await must(mock.api.site.getHome())).businesses[1]?.photo).toBeNull();
    expect(heard).toEqual(['home']);
  });
});

describe('site.reorderBusinesses', () => {
  it('puts the businesses in the new order, logs it and tells site:home', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const heard: string[] = [];
    mock.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    const home = await must(mock.api.site.reorderBusinesses({ keys: ['builds', 'play', 'events', 'venues'] }));
    expect(home.businesses.map((b) => b.key)).toEqual(['builds', 'play', 'events', 'venues']);
    expect((await must(mock.api.site.getHome())).businesses.map((b) => b.key)).toEqual(['builds', 'play', 'events', 'venues']);
    expect(heard).toEqual(['home']);
    const [entry] = (await must(mock.api.audit.list({ action: 'site_edit' }))).items;
    expect(entry).toMatchObject({ before: { order: ['play', 'builds', 'events', 'venues'] }, after: { order: ['builds', 'play', 'events', 'venues'] } });
    // The same order again is no change.
    await must(mock.api.site.reorderBusinesses({ keys: ['builds', 'play', 'events', 'venues'] }));
    expect([(await must(mock.api.audit.list({ action: 'site_edit' }))).total, heard.length]).toEqual([1, 1]);
  });

  it('refuses an order that leaves a business out, names one twice or names one that does not exist', async () => {
    const mock = createTestMock();
    await mock.organiser();
    expect(await refusal(mock.api.site.reorderBusinesses({ keys: ['play', 'builds', 'events'] as never }))).toMatchObject({ code: 'validation', field: 'keys' });
    expect(await refusal(mock.api.site.reorderBusinesses({ keys: ['play', 'play', 'events', 'venues'] }))).toMatchObject({ code: 'validation', field: 'keys' });
    expect(await refusal(mock.api.site.reorderBusinesses({ keys: ['play', 'builds', 'events', 'shop'] as never }))).toMatchObject({ code: 'validation' });
    expect((await must(mock.api.site.getHome())).businesses.map((b) => b.key)).toEqual(['play', 'builds', 'events', 'venues']);
  });
});

describe('another tab', () => {
  it('hears the change on site:home and reads the new home, logged in or not', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const organiser = createTestMock({ channel, storage });
    const visitor = createTestMock({ channel, storage });
    await organiser.organiser();
    await organiser.controls.flush();
    await visitor.as(null);
    const heard: string[] = [];
    visitor.api.realtime.subscribe('site:home', (event) => heard.push(event.type));
    await must(organiser.api.site.updateBusiness({ ...events, status: 'coming_soon' }));
    await must(organiser.api.site.reorderBusinesses({ keys: ['builds', 'play', 'events', 'venues'] }));
    expect(heard).toEqual(['home', 'home']);
    const home = await must(visitor.api.site.getHome());
    expect(home.businesses.map((b) => `${b.key} ${b.status}`)).toEqual(['builds enquire', 'play active', 'events coming_soon', 'venues enquire']);
  });
});
