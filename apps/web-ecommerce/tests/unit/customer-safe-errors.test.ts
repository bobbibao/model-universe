import type { Response } from 'express';
import ApiBaseController from '@/app/api/ApiBase.Controller';
import SystemIncidentService from '@/core/server/services/SystemIncidentService';
import { SuperAiError } from '@/core/server/services/delivery/SuperAiClient';
import { reasonTerm } from '@/core/server/services/VoucherService';
import HttpError from '@/shared/server/utils/HttpError';
import { looksTechnical } from '@/shared/client/utils/clientErrors';
import { descriptionBlocks } from '@/shared/description-blocks';

// Owner rule of 2026-12-12: customers never see a technical error; the shop is alerted with a reference instead.
describe('customer-safe errors', () => {
  class Probe extends ApiBaseController {
    fail(res: Response, error: unknown) {
      return this.handleError(res, error, 'probe');
    }
  }
  const respond = (role?: 'USER' | 'ADMIN') => {
    const sent: { status?: number; body?: Record<string, unknown> } = {};
    const res = {
      req: {
        headers: {},
        method: 'POST',
        originalUrl: '/api/shipping/communes2?x=1',
        user: role ? { id: 7, role } : undefined,
      },
      status(code: number) {
        sent.status = code;
        return this;
      },
      json(body: Record<string, unknown>) {
        sent.body = body;
        return this;
      },
      send(body: Record<string, unknown>) {
        sent.body = body;
        return this;
      },
    };
    return { res: res as unknown as Response, sent };
  };
  let report: jest.SpyInstance;
  beforeEach(() => {
    report = jest
      .spyOn(SystemIncidentService.prototype, 'report')
      .mockImplementation(async (_incident, ref) => ref ?? 'X');
  });
  afterEach(() => report.mockRestore());

  it('hides a carrier refusal from customers, gives a reference and alerts the shop', () => {
    const { res, sent } = respond('USER');
    new Probe().fail(res, new SuperAiError('Trường province_code không tồn tại.', 400));
    const text = JSON.stringify(sent.body);
    expect(text).not.toMatch(/SuperAI|province_code/);
    expect(text).toMatch(/SYSTEM_ISSUE/);
    expect(report).toHaveBeenCalledTimes(1);
    const [incident, ref] = report.mock.calls[0];
    expect(incident).toMatchObject({ source: 'api', where: 'POST /api/shipping/communes2', userId: 7 });
    expect(incident.message).toContain('province_code');
    expect(text).toContain(ref);
  });

  it('keeps the real message for staff, who fix it', () => {
    const { res, sent } = respond('ADMIN');
    new Probe().fail(res, new SuperAiError('Trường province_code không tồn tại.', 400));
    expect(JSON.stringify(sent.body)).toContain('province_code');
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('shows ordinary business errors as they are, without alerting', () => {
    const { res, sent } = respond('USER');
    new Probe().fail(res, HttpError.conflict('Giỏ hàng chưa đạt giá trị tối thiểu của mã.'));
    expect(JSON.stringify(sent.body)).toContain('giá trị tối thiểu');
    expect(report).not.toHaveBeenCalled();
  });

  it('recognises technical wording on the client', () => {
    expect(looksTechnical('SuperAI: Trường province_code không tồn tại.')).toBe(true);
    expect(looksTechnical('Request failed with status code 500')).toBe(true);
    expect(looksTechnical("TypeError: Cannot read properties of undefined (reading 'x')")).toBe(true);
    expect(looksTechnical('Giỏ hàng chưa đạt giá trị tối thiểu của mã.')).toBe(false);
    expect(looksTechnical('Mã FREESHIP30 đã hết hạn.')).toBe(false);
  });
});

describe('voucher refusal → the term it fails', () => {
  it('points at the condition the cart does not meet', () => {
    expect(reasonTerm('MISSING_DATA', 'x')).toBe('price');
    expect(reasonTerm('MINIMUM_ORDER', 'Mua thêm 10.000 ₫ ... (đơn tối thiểu 500.000 ₫).')).toBe('minimum');
    expect(reasonTerm('CART_TYPE', 'x')).toBe('cart');
    expect(reasonTerm('VOUCHER_TIER', 'Mã dành cho hạng Vàng trở lên')).toBe('tier');
    expect(reasonTerm(null, 'Mã giảm giá đã hết hạn.')).toBe('validity');
    expect(reasonTerm('INSUFFICIENT_PROFIT_80', 'x')).toBe('sale');
    expect(reasonTerm('SOMETHING_ELSE', 'x')).toBeNull();
  });
});

describe('product description blocks', () => {
  it('reads a lead, a fact sheet, a list and the shop note', () => {
    const blocks = descriptionBlocks(
      [
        'Motor Nuclear MNP-XH03 – Ngao Bính, phiên bản màu gốc.',
        'Hãng nổi tiếng với các mecha lấy cảm hứng từ thần thoại.',
        'Tình trạng: hàng 2hand, chưa lắp',
        'Tỉ lệ: 1/100',
        '- Đủ runner',
        '- Có sách hướng dẫn',
        'Model Universe (Gò Vấp, TP.HCM) giao COD toàn quốc.',
      ].join('\n'),
    );
    expect(blocks.map((block) => block.kind)).toEqual(['lead', 'text', 'facts', 'list', 'note']);
    expect(blocks[2]).toEqual({
      kind: 'facts',
      facts: [
        { label: 'Tình trạng', value: 'hàng 2hand, chưa lắp' },
        { label: 'Tỉ lệ', value: '1/100' },
      ],
    });
  });
});
