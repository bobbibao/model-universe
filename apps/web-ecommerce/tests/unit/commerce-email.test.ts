import { commerceEmail } from '../../src/core/server/services/CommerceEmailService';

describe('commerceEmail', () => {
  it('gives a held-model deposit email its inbox title and readable Vietnamese rows', () => {
    const { subject, body } = commerceEmail('reservation_confirmed', 7, {
      productName: 'Wing Zero <Ver Ka>',
      confirmedPaidVnd: 500000,
      remainingVnd: 1500000,
      expiresAt: '2026-12-20T10:00:00.000Z',
    });
    expect(subject).toBe('Shop đã nhận cọc và đang giữ mẫu cho bạn');
    expect(body).toContain('Mô hình');
    expect(body).toContain('Wing Zero &lt;Ver Ka&gt;');
    expect(body).not.toContain('<Ver Ka>');
    expect(body).toContain('500.000&nbsp;₫');
    expect(body).toContain('Còn phải trả');
    expect(body).toContain('17:00 20/12/2026');
    expect(body).not.toMatch(/confirmed Paid|remaining Vnd|expires At/);
    // The renderer adds the record number once.
    expect(body.split('Mã đơn giữ hàng').length - 1).toBe(1);
  });

  it('keeps internal keys and staff-typed markup out of the generic email', () => {
    const { subject, body } = commerceEmail('order_support_offered', 919, {
      orderCode: 'MU-919',
      amountVnd: 2900000,
      outcome: 'partial_refund',
      returnId: 80,
      reason: '<a href="https://evil.example">bấm</a>',
    });
    expect(subject).toBe('Shop đề xuất phương án hỗ trợ, chờ bạn đồng ý');
    expect(body).toContain('MU-919');
    expect(body).toContain('2.900.000&nbsp;₫');
    expect(body).not.toContain('partial_refund');
    expect(body).not.toContain('return Id');
    expect(body).not.toContain('<a href="https://evil.example"');
  });

  it('writes the overdue pawn stage in plain words, once', () => {
    const { body } = commerceEmail('pawn_overdue', 3, { stage: 'DUE_GRACE' });
    expect(body).not.toContain('DUE_GRACE');
    expect(body.split('Đang trong thời gian ân hạn').length - 1).toBe(1);
    expect(body.split('Mã hợp đồng').length - 1).toBe(1);
  });

  it('escapes the customer name in a voucher email', () => {
    const { body } = commerceEmail('voucher_expiring', 1, { code: 'MU10' }, { firstName: '<b>An</b>', lastName: 'Lê' });
    expect(body).toContain('Lê &lt;b&gt;An&lt;/b&gt;');
  });
});
