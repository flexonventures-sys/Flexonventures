/**
 * The resize helper's web logic, with the browser's decoder and canvas replaced by fakes (a real canvas is
 * covered by the wizard's Playwright run). The test runner resolves `../resize` to the native stub, so the
 * web file is loaded by its full name.
 */
import { MEDIA_MAX_BYTES } from '../../../contract';
import { centredCrop, checkFile, clampCrop, fitWithin } from '../fit';
import * as native from '../resize.native';

const web = jest.requireActual<typeof import('../resize')>('../resize.ts');

const fileOf = (type: string, size = 10) => new Blob([new Uint8Array(size)], { type });

/** A browser that decodes any file at `width` x `height` and writes the types in `writes`. */
function fakeTools(width: number, height: number, writes: string[] = ['image/webp', 'image/jpeg']) {
  const calls: { crop: unknown; size: unknown; mime: string }[] = [];
  const tools: import('../resize').ImageTools = {
    decode: async () => ({ width, height, source: {} as CanvasImageSource }),
    encode: async (_source, crop, size, mime) => {
      calls.push({ crop, size, mime });
      // A browser that cannot write a type answers PNG, as canvas.toBlob does.
      return fileOf(writes.includes(mime) ? mime : 'image/png', 1234);
    },
  };
  return { tools, calls };
}

describe('the sizing rules', () => {
  it('fit the longest edge, never larger than the image', () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });

  it('crop a cover to 16:9 in the middle, and keep a crop inside the image', () => {
    expect(centredCrop(4000, 3000)).toEqual({ x: 0, y: 375, width: 4000, height: 2250 });
    expect(centredCrop(1000, 2000)).toEqual({ x: 0, y: 719, width: 1000, height: 563 });
    expect(clampCrop(100, 100, { x: -5, y: 90, width: 500, height: 50 })).toEqual({ x: 0, y: 90, width: 100, height: 10 });
    expect(clampCrop(100, 50)).toEqual({ x: 0, y: 0, width: 100, height: 50 });
  });

  it('take JPEG, PNG and WebP up to 8 MB only', () => {
    expect(['image/jpeg', 'image/png', 'image/webp'].map((type) => checkFile(type, 1000))).toEqual([null, null, null]);
    expect(checkFile('application/pdf', 1000)).toBe('unsupported_type');
    expect(checkFile('image/heic', 1000)).toBe('unsupported_type');
    expect(checkFile('image/png', MEDIA_MAX_BYTES + 1)).toBe('too_large');
  });
});

describe('resizeImage on the web', () => {
  it('draws the gallery at 2048 px and the cover crop at 1600 px, as WebP', async () => {
    const gallery = fakeTools(4000, 3000);
    const resized = await web.resizeImage(fileOf('image/jpeg'), 'tournament_gallery', { tools: gallery.tools });
    expect(resized).toMatchObject({ ok: true, data: { mime: 'image/webp', bytes: 1234, width: 2048, height: 1536 } });
    const cover = fakeTools(4000, 3000);
    const crop = centredCrop(4000, 3000);
    expect(await web.resizeImage(fileOf('image/png'), 'tournament_cover', { crop, tools: cover.tools })).toMatchObject({ ok: true, data: { width: 1600, height: 900 } });
    expect(cover.calls).toEqual([{ crop, size: { width: 1600, height: 900 }, mime: 'image/webp' }]);
  });

  it('writes JPEG where the browser cannot write WebP', async () => {
    const old = fakeTools(1000, 1000, ['image/jpeg']);
    expect(await web.resizeImage(fileOf('image/webp'), 'entry_photo', { tools: old.tools })).toMatchObject({ ok: true, data: { mime: 'image/jpeg', width: 1000, height: 1000 } });
    expect(old.calls.map((c) => c.mime)).toEqual(['image/webp', 'image/jpeg']);
  });

  it('refuses a wrong type, a big file and an unreadable one with a typed error, never a throw', async () => {
    const { tools } = fakeTools(10, 10);
    expect(await web.resizeImage(fileOf('application/pdf'), 'tournament_gallery', { tools })).toMatchObject({ ok: false, error: { code: 'unsupported_type' } });
    expect(await web.resizeImage(fileOf('image/png', MEDIA_MAX_BYTES + 1), 'tournament_gallery', { tools })).toMatchObject({ ok: false, error: { code: 'too_large', params: { maxBytes: MEDIA_MAX_BYTES } } });
    const broken = { ...tools, decode: () => Promise.reject(new Error('not an image')) };
    expect(await web.resizeImage(fileOf('image/png'), 'tournament_gallery', { tools: broken })).toMatchObject({ ok: false, error: { code: 'unsupported_type' } });
  });

  it('is a typed not_implemented on native builds', async () => {
    expect(await native.resizeImage(fileOf('image/png'), 'squad_photo')).toMatchObject({ ok: false, error: { code: 'not_implemented' } });
  });
});
