import { describe, expect, it } from 'vitest';
import { normalize } from '../src/recording/normalize.ts';

const startedAt = new Date('2026-12-15T03:00:00Z');
const now = new Date('2026-12-15T03:00:20Z');
const clean = (value: unknown) => normalize(value, { baseUrl: 'http://localhost:6150', startedAt, now });

describe('normalize', () => {
  it('numbers ids per answer, so equal ids stay equal and different ids stay different', () => {
    expect(clean([{ userId: 7 }, { userId: 9 }, { userId: 7 }])).toEqual([
      { userId: '<userId 1>' },
      { userId: '<userId 2>' },
      { userId: '<userId 1>' },
    ]);
  });

  it('keeps deadlines and seeded dates, and drops only the time a run takes', () => {
    expect(
      clean({
        expiresAt: '2026-12-15T03:30:19.500Z',
        dueAt: '2027-01-14T03:00:18Z',
        orderedAt: '2026-10-01T08:00:00Z',
      }),
    ).toEqual({ dueAt: '<now+30d>', expiresAt: '<now+30min>', orderedAt: '2026-10-01' });
  });

  it('leaves money, model codes and scales alone', () => {
    const answer = { total: 1_333_334, name: 'HG 1/144 MNP-XH04', memo: 'H2-05', stock: 3 };
    expect(clean(answer)).toEqual(answer);
  });

  it('hides random codes and the address of the shop, but not the address of a picture', () => {
    const picture = 'https://cdn.example.com/files/1/0834/photo.jpg';
    expect(clean({ link: 'http://localhost:6150/vi/orders/914?order=914', content: 'MUC12', picture })).toEqual({
      content: 'MUC<id>',
      link: '<shop>/vi/orders/<id>?order=<id>',
      picture,
    });
  });
});
