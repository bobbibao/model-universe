import { describe, expect, it } from 'vitest';
import { PRICE_FILE_TEMPLATE, readPriceFile } from '#modules/growth/market/services/price-file.js';

const HEADER = 'competitor,sku,url,title,price_vnd,observed_at';
const read = (...rows: readonly string[]) => readPriceFile([HEADER, ...rows].join('\n'));

describe('a file of prices', () => {
  it('can be the template', () => {
    expect(readPriceFile(PRICE_FILE_TEMPLATE)).toEqual({
      errors: [],
      rows: [
        {
          number: 2,
          values: {
            competitor: 'Hobby ABC',
            sku: 'SKU123',
            url: 'https://abc.example/san-pham/1',
            title: 'Motor Nuclear MNP-XH01 Bạch Khởi',
            price_vnd: 720_000,
            observed_at: new Date('2026-09-30T12:00:00+07:00'),
          },
        },
      ],
    });
  });

  it.each([
    ['"1.250.000"', 1_250_000],
    ['"1,250,000 ₫"', 1_250_000],
    ['990000đ', 990_000],
    ['990 000 VND', 990_000],
    ['1000000000', 1_000_000_000],
  ])('reads the price %s', (written, priceVnd) => {
    expect(read(`A,S,,,${written},`).rows[0]!.values.price_vnd).toBe(priceVnd);
  });

  it.each(['', 'abc', '-5', '0', '1000000001'])('refuses the price "%s"', (written) => {
    expect(read(`A,S,,,${written},`).errors.map(({ path }) => path)).toEqual(['2.price_vnd']);
  });

  it('names every wrong field by its row', () => {
    const { rows, errors } = read('A,S,,,5000,', 'A,S,ftp://a.example,,x,2026-13-45', 'A,S,,,7000,2026-09-28');
    expect(rows.map(({ number }) => number)).toEqual([2, 4]);
    expect(errors.map(({ path }) => path)).toEqual(['3.url', '3.price_vnd', '3.observed_at']);
  });

  it('leaves empty fields out and cuts a long title', () => {
    const [row] = read(`A,,https://a.example/1,${'x'.repeat(250)},5000,`).rows;
    expect(row!.values).toMatchObject({ sku: null, title: 'x'.repeat(200), observed_at: null });
  });

  it.each([
    ['without a row', HEADER, 'PRICE_FILE_SIZE'],
    ['with 1001 rows', `${HEADER}\n${'A,S,,,5000,\n'.repeat(1001)}`, 'PRICE_FILE_SIZE'],
    ['with other columns', 'ten,gia\nA,1000\n', 'PRICE_FILE_COLUMNS'],
    ['with a broken row', `${HEADER}\nA,S\n`, 'PRICE_FILE_UNREADABLE'],
  ])('is refused %s', (_, csv, reason) => {
    expect(() => readPriceFile(csv)).toThrow(expect.objectContaining({ reason }) as Error);
  });
});
