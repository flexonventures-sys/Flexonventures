import { docxText, toBase64, unzipEntry } from './files';

/** A zip with one stored (uncompressed) file, as a .docx holds its parts. */
function storedZip(name: string, content: string): Uint8Array {
  const enc = new TextEncoder();
  const n = enc.encode(name);
  const data = enc.encode(content);
  const le = (v: number, size: number) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 0xff);
  const local = [...le(0x04034b50, 4), ...le(20, 2), 0, 0, 0, 0, 0, 0, 0, 0, ...le(0, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), 0, 0, ...n, ...data];
  const central = [...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), 0, 0, 0, 0, 0, 0, 0, 0, ...le(0, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), 0, 0, 0, 0, 0, 0, 0, 0, ...le(0, 4), ...le(0, 4), ...n];
  const end = [...le(0x06054b50, 4), 0, 0, 0, 0, ...le(1, 2), ...le(1, 2), ...le(central.length, 4), ...le(local.length, 4), 0, 0];
  return new Uint8Array([...local, ...central, ...end]);
}

describe('IV-AI files', () => {
  it('reads word/document.xml out of a zip and turns it into lines', async () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>Badminton &amp; squash</w:t></w:r></w:p><w:p><w:r><w:t>Best of 3</w:t><w:tab/><w:t>to 21</w:t></w:r></w:p></w:body></w:document>';
    const part = await unzipEntry(storedZip('word/document.xml', xml), 'word/document.xml');
    expect(part).not.toBeNull();
    expect(docxText(new TextDecoder().decode(part ?? new Uint8Array()))).toBe('Badminton & squash\nBest of 3\tto 21');
    expect(await unzipEntry(storedZip('other.xml', xml), 'word/document.xml')).toBeNull();
    expect(await unzipEntry(new Uint8Array([1, 2, 3]), 'word/document.xml')).toBeNull();
  });

  it('base64 of a large file in chunks', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });
});
