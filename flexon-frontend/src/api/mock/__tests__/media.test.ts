/**
 * SYS-060 (D-25): the media API, tournament photos, the registration link, the entry form's photo field and
 * squad photos, with the permissions as row-level security will enforce them, persistence and tab sync.
 */
import { createMemoryStorage } from '../../../storage/memory';

import { AARAV, KABIR, PNG_1PX, TANVI, createHub, createTestMock, draft, must, photo, refusal } from './harness';

const dataUrl = (mime: string, bytes: number[]) => `data:${mime};base64,${btoa(String.fromCharCode(...bytes))}`;
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const JPEG = dataUrl('image/jpeg', [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...ascii('JFIF'), 0x00, 0x01, 0x01, 0x00]);
const WEBP = dataUrl('image/webp', [...ascii('RIFF'), 0x1a, 0x00, 0x00, 0x00, ...ascii('WEBPVP8 '), 0x0e, 0x00, 0x00, 0x00]);
const PDF = dataUrl('application/pdf', ascii('%PDF-1.7\n%stuff'));

const entryInput = (answers: Record<string, string> = {}) => ({
  tournamentId: 'diwali',
  categoryId: 'diwali-xd30',
  answers: { email: 't@example.com', gender: 'F', ...answers },
  partner: { name: 'Aarav Sen', mobile: AARAV },
  wantsPartner: false,
  team: null,
  acceptsRules: true as const,
});

describe('media.upload', () => {
  it('takes JPEG, PNG and WebP and answers an id, a URL and the size', async () => {
    const mock = createTestMock();
    await mock.organiser();
    for (const [file, mime] of [[JPEG, 'image/jpeg'], [PNG_1PX, 'image/png'], [WEBP, 'image/webp']] as const) {
      const ref = await must(mock.api.media.upload({ ...photo('tournament_gallery', 'diwali', file), width: 2048, height: 1536 }));
      expect([ref.mime, ref.width, ref.height, ref.bytes > 0, ref.url.length > 0]).toEqual([mime, 2048, 1536, true, true]);
      expect(ref.id).toMatch(/^media-\d{4}$/);
    }
  });

  it('refuses anything else, too much, or a file that is not what it says, and keeps nothing', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const { media } = mock.api;
    const cover = photo('tournament_cover', 'diwali');
    expect(await refusal(media.upload(photo('tournament_cover', 'diwali', PDF)))).toMatchObject({ code: 'unsupported_type', field: 'mime' });
    // PNG bytes sent as a JPEG, and a PDF dressed as a PNG.
    expect(await refusal(media.upload({ ...cover, file: PNG_1PX.replace('image/png', 'image/jpeg'), mime: 'image/jpeg' }))).toMatchObject({ code: 'unsupported_type', field: 'file' });
    expect(await refusal(media.upload({ ...cover, file: PDF.replace('application/pdf', 'image/png'), mime: 'image/png' }))).toMatchObject({ code: 'unsupported_type', field: 'file' });
    expect(await refusal(media.upload({ ...cover, bytes: 12 * 1024 * 1024 }))).toMatchObject({ code: 'too_large', field: 'bytes', params: { maxBytes: 8 * 1024 * 1024 } });
    // A 9 MB file that says it is small.
    const big = `${PNG_1PX}${'A'.repeat(12 * 1024 * 1024)}`;
    expect(await refusal(media.upload({ ...cover, file: big }))).toMatchObject({ code: 'too_large', field: 'file' });
    expect(await refusal(media.upload({ ...cover, bytes: cover.bytes + 1 }))).toMatchObject({ code: 'validation', field: 'bytes' });
    expect(await refusal(media.upload({ ...cover, file: 'https://example.com/a.png' }))).toMatchObject({ code: 'validation', field: 'file' });
    expect((await must(media.list({ ownerId: 'diwali' }))).total).toBe(0);
  });

  it('reads a Blob into the same photo', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const bytes = Uint8Array.from(atob(PNG_1PX.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    const answer = await mock.api.media.upload({ ...photo('tournament_cover', 'diwali'), file: new Blob([bytes], { type: 'image/png' }) });
    // React Native's test Blob cannot be read; a browser's can. Either way the answer is typed, never thrown.
    if (answer.ok) expect(answer.data.bytes).toBe(bytes.length);
    else expect(answer.error).toMatchObject({ code: 'validation', field: 'file' });
  });
});

describe('tournament photos and links', () => {
  it('round-trip the cover and an ordered gallery through tournaments.update, get and list tiles', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const cover = await must(api.media.upload(photo('tournament_cover', 'diwali')));
    const [a, b, c] = [await must(api.media.upload(photo('tournament_gallery', 'diwali'))), await must(api.media.upload(photo('tournament_gallery', 'diwali', JPEG))), await must(api.media.upload(photo('tournament_gallery', 'diwali', WEBP)))];
    const set = await must(api.tournaments.update({ tournamentId: 'diwali', patch: { coverPhotoId: cover.id, galleryIds: [a.id, b.id, c.id] } }));
    expect([set.coverPhoto?.id, set.gallery.map((p) => p.id)]).toEqual([cover.id, [a.id, b.id, c.id]]);
    // Move the third first, then remove the second: two left, in the chosen order.
    await must(api.tournaments.update({ tournamentId: 'diwali', patch: { galleryIds: [c.id, a.id, b.id] } }));
    await must(api.media.remove({ mediaId: a.id }));
    await mock.as(null);
    const seen = await must(api.tournaments.get({ tournamentId: 'diwali' }));
    expect([seen.coverPhoto?.url, seen.gallery.map((p) => p.id)]).toEqual([cover.url, [c.id, b.id]]);
    const tile = (await must(api.tournaments.list({}))).items.find((t) => t.id === 'diwali');
    expect(tile?.coverPhoto?.id).toBe(cover.id);
    // No cover: the tiles show the court art.
    expect((await must(api.tournaments.get({ tournamentId: 'kol26' }))).coverPhoto).toBeNull();
    expect(seen.links).toEqual({ page: '/play/t/diwali', entry: '/play/enter/diwali', captain: null });
    expect(seen.share).toMatchObject({ name: 'Diwali Doubles Bash 2026', startsOn: seen.startsOn, endsOn: seen.endsOn, venueName: 'Flexon Arena, Salt Lake', feeUnit: 'pair' });
    expect(seen.share.feeFromPaise).toBe(Math.min(...seen.categories.filter((cat) => cat.isOffered).map((cat) => cat.feePaise)));
  });

  it('refuses a photo of another purpose or tournament, a repeat and more than twelve', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const shot = await must(api.media.upload(photo('tournament_gallery', 'diwali')));
    const other = await must(api.media.upload(photo('tournament_cover', 'kol26')));
    const update = (patch: object) => refusal(api.tournaments.update({ tournamentId: 'diwali', patch }));
    expect(await update({ coverPhotoId: shot.id })).toMatchObject({ code: 'validation', field: 'patch.coverPhotoId' });
    expect(await update({ coverPhotoId: other.id })).toMatchObject({ code: 'validation', field: 'patch.coverPhotoId' });
    expect(await update({ galleryIds: [shot.id, shot.id] })).toMatchObject({ code: 'validation', field: 'patch.galleryIds' });
    expect(await update({ galleryIds: Array(13).fill(shot.id) })).toMatchObject({ code: 'validation', field: 'patch.galleryIds' });
    expect(await update({ coverPhotoId: 'media-9999' })).toMatchObject({ code: 'not_found' });
  });

  it('moves the photos of a wizard draft to the tournament it publishes, and shows them once published', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const cover = await must(api.media.upload(photo('tournament_cover', 'wizard-0001')));
    const shot = await must(api.media.upload(photo('tournament_gallery', 'wizard-0001')));
    const cup = await must(api.tournaments.create(draft({ coverPhotoId: cover.id, galleryIds: [shot.id] })));
    expect([cup.coverPhoto?.id, cup.gallery.map((p) => p.id), cup.links.entry]).toEqual([cover.id, [shot.id], `/play/enter/${cup.id}`]);
    expect((await must(api.media.list({ ownerId: cup.id }))).total).toBe(2);
    await mock.as(null);
    expect((await must(api.media.list({ ownerId: cup.id }))).total).toBe(2);
    // The draft's owner id holds nothing now, and a visitor sees no draft photos anyway.
    expect((await must(api.media.list({ ownerId: 'wizard-0001' }))).total).toBe(0);
  });
});

describe('who may', () => {
  it('organiser: tournament photos; player: own entry photo; owner: own squad, as row-level security will', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.as(null);
    expect((await refusal(api.media.upload(photo('entry_photo', 'as')))).code).toBe('unauthenticated');
    await mock.referee(1);
    expect((await refusal(api.media.upload(photo('tournament_cover', 'diwali')))).code).toBe('forbidden');

    await mock.player(AARAV);
    expect((await refusal(api.media.upload(photo('tournament_cover', 'diwali')))).code).toBe('forbidden');
    expect((await refusal(api.media.upload(photo('entry_photo', 'km')))).code).toBe('forbidden');
    expect((await refusal(api.media.upload(photo('squad_photo', 'team-sls')))).code).toBe('forbidden');
    const mine = await must(api.media.upload(photo('entry_photo', 'as')));

    await mock.owner(AARAV);
    expect((await refusal(api.media.upload(photo('squad_photo', 'team-ntd')))).code).toBe('forbidden');
    expect((await refusal(api.media.upload(photo('entry_photo', 'as')))).code).toBe('forbidden');
    const squad = await must(api.media.upload(photo('squad_photo', 'team-sls')));
    // Kabir Mehta owns New Town Dinks: not Aarav's photos.
    await mock.owner(KABIR);
    expect((await refusal(api.media.remove({ mediaId: squad.id }))).code).toBe('forbidden');

    // Entry photos are seen by their player and organisers only; squad photos by anyone.
    await mock.player(TANVI);
    expect((await must(api.media.list({ ownerId: 'as' }))).total).toBe(0);
    expect((await refusal(api.media.remove({ mediaId: mine.id }))).code).toBe('forbidden');
    expect((await must(api.media.list({ ownerId: 'team-sls' }))).total).toBe(1);
    await mock.player(AARAV);
    expect((await must(api.media.list({ ownerId: 'as' }))).items.map((p) => p.id)).toEqual([mine.id]);

    await mock.organiser();
    expect((await must(api.media.list({ ownerId: 'as' }))).total).toBe(1);
    expect((await must(api.media.upload(photo('entry_photo', 'km')))).id).toBeTruthy();
    expect((await refusal(api.media.upload(photo('entry_photo', 'nobody')))).code).toBe('not_found');
    // The owner session this mock holds is Kabir Mehta's: pause his team and he can no longer add to it.
    await must(api.teams.setAccess({ teamId: 'team-ntd', isAccessOn: false }));
    await mock.as('owner');
    expect((await refusal(api.media.upload(photo('squad_photo', 'team-ntd')))).code).toBe('access_paused');
  });
});

describe('the entry form photo field', () => {
  it('when Required, refuses an entry without an uploaded entry photo of the player', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.organiser();
    const form = await must(api.tournaments.getForm({ tournamentId: 'diwali' }));
    await must(api.tournaments.updateForm({ tournamentId: 'diwali', form: { ...form, fields: form.fields.map((f) => (f.key === 'photo' ? { ...f, state: 'required' as const } : f)) } }));
    await mock.player(AARAV);
    const aaravs = await must(api.media.upload(photo('entry_photo', 'as')));
    await mock.player(TANVI);
    expect(await refusal(api.entries.create(entryInput()))).toMatchObject({ code: 'validation', field: 'answers.photo' });
    expect(await refusal(api.entries.create(entryInput({ photo: aaravs.id })))).toMatchObject({ code: 'validation', field: 'answers.photo' });
    const hers = await must(api.media.upload(photo('entry_photo', 'ts')));
    expect((await must(api.entries.create(entryInput({ photo: hers.id })))).entry.answers.photo).toBe(hers.id);
  });
});

describe('squad photos', () => {
  it('an owner uploads a squad photo and puts it on a squad player; it shows wherever the player does', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await mock.owner(AARAV);
    const ref = await must(api.media.upload(photo('squad_photo', 'team-sls')));
    const team = await must(api.teams.updateSquadPlayer({ teamId: 'team-sls', playerId: 'nb', photoId: ref.id }));
    expect(team.squad.find((m) => m.playerId === 'nb')?.photoUrl).toBe(ref.url);
    expect((await must(api.players.get({ playerId: 'nb' }))).photoUrl).toBe(ref.url);
    await mock.organiser();
    const elsewhere = await must(api.media.upload(photo('squad_photo', 'team-ntd')));
    expect(await refusal(api.teams.updateSquadPlayer({ teamId: 'team-sls', playerId: 'nb', photoId: elsewhere.id }))).toMatchObject({ code: 'validation', field: 'photoId' });
    await must(api.media.remove({ mediaId: ref.id }));
    expect((await must(api.players.get({ playerId: 'nb' }))).photoUrl).toBeNull();
  });
});

describe('persistence', () => {
  it('keeps the bytes through the storage interface, in snapshots and across tabs; a reset clears them', async () => {
    const [channel, storage] = [createHub(), createMemoryStorage()];
    const desk = createTestMock({ channel, storage });
    await desk.organiser();
    const cover = await must(desk.api.media.upload(photo('tournament_cover', 'diwali', JPEG)));
    await must(desk.api.tournaments.update({ tournamentId: 'diwali', patch: { coverPhotoId: cover.id } }));
    await desk.controls.flush();
    expect((await storage.keys('mock/')).filter((key) => key.endsWith(`mediaData/${cover.id}`))).toHaveLength(1);

    // Another tab, and a reload: the same photo.
    const reader = createTestMock({ channel: createHub(), storage });
    expect((await must(reader.api.tournaments.get({ tournamentId: 'diwali' }))).coverPhoto?.bytes).toBe(cover.bytes);
    const tab = createTestMock({ channel, storage });
    await tab.controls.ready();
    const shot = await must(desk.api.media.upload(photo('tournament_gallery', 'diwali')));
    await must(desk.api.tournaments.update({ tournamentId: 'diwali', patch: { galleryIds: [shot.id] } }));
    await tab.as(null);
    expect((await must(tab.api.tournaments.get({ tournamentId: 'diwali' }))).gallery.map((p) => p.id)).toEqual([shot.id]);

    const snapshot = await desk.controls.snapshot.export();
    expect(Object.keys(snapshot.db.mediaData).sort()).toEqual([cover.id, shot.id].sort());
    const fresh = createTestMock();
    await fresh.controls.snapshot.import(snapshot);
    expect((await must(fresh.api.tournaments.get({ tournamentId: 'diwali' }))).coverPhoto?.id).toBe(cover.id);

    await desk.controls.reset();
    await desk.controls.flush();
    expect((await must(desk.api.tournaments.get({ tournamentId: 'diwali' }))).coverPhoto).toBeNull();
    expect((await storage.keys('mock/')).filter((key) => key.includes('mediaData/'))).toEqual([]);
  });
});
