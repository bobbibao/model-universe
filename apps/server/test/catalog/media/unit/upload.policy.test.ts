import { describe, expect, it } from 'vitest';
import { fileTypeOf } from '#modules/catalog/media/domain/file-type.js';
import { cleanName } from '#modules/catalog/media/domain/private-file.js';
import { acceptedType, assertMayUpload, FILE_PURPOSES } from '#modules/catalog/media/domain/upload.policy.js';

const MEGABYTE = 1024 * 1024;

describe('the type of a file', () => {
  it.each([
    ['ffd8ffe000104a46', 'image/jpeg'],
    ['89504e470d0a1a0a', 'image/png'],
    [Buffer.from('RIFF1234WEBP').toString('hex'), 'image/webp'],
    ['1a45dfa3', 'video/webm'],
    [Buffer.from('....ftypisom').toString('hex'), 'video/mp4'],
    [Buffer.from('....ftypqt  ').toString('hex'), 'video/quicktime'],
    [Buffer.from('RIFF1234WAVE').toString('hex'), null],
    [Buffer.from('<svg onload=').toString('hex'), null],
    ['', null],
  ])('of %s is %s', (hex, type) => {
    expect(fileTypeOf(Buffer.from(hex, 'hex'))).toBe(type);
  });
});

describe('what may be uploaded', () => {
  const photo = (sizeBytes: number) => ({ mimeType: 'image/png', sizeBytes }) as const;
  const video = (sizeBytes: number) => ({ mimeType: 'video/mp4', sizeBytes }) as const;

  it('is a photo up to 10 MB for every purpose', () => {
    for (const purpose of FILE_PURPOSES) expect(acceptedType(purpose, photo(10 * MEGABYTE))).toBe('image/png');
    expect(() => acceptedType('pawn', photo(10 * MEGABYTE + 1))).toThrow('at most 10 MB');
    expect(() => acceptedType('pawn', photo(0))).toThrow('at most 10 MB');
  });

  it('is a video up to 100 MB only where goods are shown', () => {
    const withVideo = FILE_PURPOSES.filter((purpose) => {
      try {
        return acceptedType(purpose, video(100 * MEGABYTE));
      } catch {
        return false;
      }
    });
    expect(withVideo).toEqual(['buyback', 'buyback_inspection', 'loyalty_claim', 'return']);
    expect(() => acceptedType('loyalty_claim', video(100 * MEGABYTE + 1))).toThrow('100 MB');
    expect(() => acceptedType('return', video(100 * MEGABYTE + 1))).toThrow('100 MB');
  });

  it('leaves the papers of the shop to an admin', () => {
    const forEverybody = FILE_PURPOSES.filter((purpose) => {
      try {
        assertMayUpload(purpose, false);
        return true;
      } catch {
        return false;
      }
    });
    expect(FILE_PURPOSES.filter((purpose) => !forEverybody.includes(purpose))).toEqual([
      'buyback_inspection',
      'refund_transfer',
    ]);
    for (const purpose of FILE_PURPOSES)
      expect(() => {
        assertMayUpload(purpose, true);
      }).not.toThrow();
  });
});

it.each([
  ['C:\\Ảnh\\máy bay.png', 'máy bay.png'],
  ['../../etc/passwd', 'passwd'],
  ['a\u0000\nb.jpg', 'ab.jpg'],
  ['/', 'file'],
  ['x'.repeat(300), 'x'.repeat(180)],
])('keeps %j as the name %j', (given, kept) => {
  expect(cleanName(given)).toBe(kept);
});
