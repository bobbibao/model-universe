import { describe, expect, it } from 'vitest';
import {
  knownNumbersOf,
  unknownNumbersIn,
  withoutWrongSentences,
} from '#modules/operations/agent-gateway/domain/assistant/stated-numbers.js';
import { AnswerGate } from '#modules/operations/agent-gateway/application/assistant/queries/answer-customer/answer.gate.js';

const SHOP = {
  observations: [
    { data: { returns: 'A return can be requested within 7 days of delivery.', payment: 'at least 10% upfront' } },
    { data: { total: 1_500_000, discountPercent: 12.5, rankBps: 50, controlDays: 3, leadHours: 48 } },
  ],
  catalog: [{ id: 501, salePrice: 899_000, description: 'Bảo hành 6 tháng.' }],
};
const known = knownNumbersOf(SHOP, ['Tầm 500 thôi, dưới 2tr thì tốt']);
const wrong = (text: string) => unknownNumbersIn(text, known);
const isRight = (text: string) => wrong(text).length === 0;

describe('a number the shop said', () => {
  it.each([
    ...[
      'Bạn có 7 ngày để trả hàng.',
      'You have 7 days.',
      'Trong **7** ngày',
      'trong bảy ngày',
      'một 1 tuần',
      '1-week returns',
    ],
    ...['Giá 1.500.000 đ', 'giá 1.500.000₫.', '1,500,000 VND', '1,5 triệu', '1.5 million', '1tr5', '1 triệu 500 nghìn'],
    ...['1500k', '1.500 nghìn đồng', 'tổng 1500000', '899k', '899.000đ', 'từ 899 nghìn đến 1,5 triệu', '899-1.500k'],
    ...['Cọc 10%', 'cọc 10 phần trăm', 'giảm 12,5%', 'ưu đãi 0,5%', 'sau 3 ngày', 'trước 2 ngày', 'bảo hành 6 tháng'],
    ...['dưới 2 triệu', 'tầm 500.000đ', 'tầm 500k'],
  ])('is fine as "%s"', (text) => {
    expect(wrong(text)).toEqual([]);
  });

  it.each([
    ...[
      'Mẫu MG 1/100 ra năm 2019, mã 5055457',
      'Đơn #1234567 và MU7654321',
      'Giao ngày 24/12/2026',
      'ngày 24 tháng 12',
    ],
    ...[
      'Gọi 0901234567 nhé',
      'Bạn có 12.500 điểm',
      'Còn 3 mẫu, 4,8/5 sao',
      'một ngày đẹp trời',
      'cao 18 cm',
      '60 phút',
    ],
  ])('is not looked for in "%s"', (text) => {
    expect(wrong(text.replace('5055457', 'MG-5055457'))).toEqual([]);
  });
});

describe('a number nobody read', () => {
  it.each([
    ['Bạn có 30 ngày để trả hàng.', ['30 ngày']],
    ['Đổi trả trong ba mươi ngày', ['ba mươi ngày']],
    ['returns within thirty days', ['thirty days']],
    ['a 30-day return', ['30-day']],
    ['trong 2 tuần', ['2 tuần']],
    ['3-5 ngày', ['3-5 ngày']],
    ['Giảm 20% hôm nay', ['20%']],
    // The kinds do not help each other: 7 is a number of days here.
    ['giảm 7%', ['7%']],
    ['Tổng 2.399.000đ', ['2.399.000đ']],
    ['Tổng cộng 2,4 triệu', ['2,4 triệu']],
    ['Còn 601000 nữa', ['601000']],
    ['giá khoảng 1.200.000', ['1.200.000']],
  ])('is found in "%s"', (text, numbers) => {
    expect(wrong(text)).toEqual(numbers);
  });

  it('takes its sentence along and leaves the others', () => {
    const text =
      'Shop nhận trả hàng nhé. Bạn có 30 ngày kể từ khi nhận. Hàng phải còn nguyên.\n\n- Giá 899.000 đ\n- Tổng 2.399.000 đ\n- Cọc 10%';
    expect(withoutWrongSentences(text, isRight)).toBe(
      'Shop nhận trả hàng nhé. Hàng phải còn nguyên.\n\n- Giá 899.000 đ\n\n- Cọc 10%',
    );
    expect(withoutWrongSentences('Bạn có 30 ngày.', isRight)).toBe('');
  });
});

describe('an answer while it is written', () => {
  const written = (...deltas: readonly string[]): string => {
    let shown = '';
    const gate = new AnswerGate((piece) => {
      shown = piece.type === 'answer' ? shown + piece.delta : '';
    }, isRight);
    for (const delta of deltas) {
      if (delta === 'RESTART') gate.pass({ type: 'restart' });
      else gate.pass({ type: 'answer', delta });
    }
    return shown;
  };

  it('is shown word by word, and a sentence with a number once it is right', () => {
    expect(written('Chào', ' bạn')).toBe('Chào bạn');
    expect(written('Trả trong ', '7')).toBe('Trả trong ');
    expect(written('Trả trong ', '7', ' ngày. Nhớ', ' giữ hộp')).toBe('Trả trong 7 ngày. Nhớ giữ hộp');
  });

  it('never shows a wrong number, and nothing after it until it starts again', () => {
    expect(written('Trả trong ', '3', '0 ngày', '. Nhớ giữ hộp. ')).toBe('Trả trong ');
    expect(written('Trả trong 30 ngày. Nhớ', 'RESTART', 'Trả trong 7 ngày. Nhé')).toBe('Trả trong 7 ngày. Nhé');
  });
});
