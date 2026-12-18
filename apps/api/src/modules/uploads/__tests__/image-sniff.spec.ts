import { sniffImageType } from '../image-sniff';

describe('sniffImageType', () => {
  it('recognizes JPEG by its SOI marker', () => {
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))).toBe('image/jpeg');
  });

  it('recognizes PNG by its 8-byte signature', () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe('image/png');
  });

  it('recognizes WebP by RIFF...WEBP', () => {
    const buf = Buffer.alloc(16);
    buf.write('RIFF', 0, 'ascii');
    buf.write('WEBP', 8, 'ascii');
    expect(sniffImageType(buf)).toBe('image/webp');
  });

  it('rejects a script renamed to .jpg (content does not match)', () => {
    expect(sniffImageType(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });

  it('rejects truncated headers instead of matching partial signatures', () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e]))).toBeNull();
    expect(sniffImageType(Buffer.from('RIFF0000WEBP', 'ascii').subarray(0, 8))).toBeNull();
  });

  it('rejects an empty buffer', () => {
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });
});
