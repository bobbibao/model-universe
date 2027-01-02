import { describe, expect, it } from 'vitest';
import { type IReturnProps, type ISupportTerms, ReturnRequest } from '#modules/sales/returns/domain/return.entity.js';
import { codeOf, stageOf } from '#modules/sales/returns/domain/complaint.policy.js';
import { assertSameReplacement, replacementFrom } from '#modules/sales/returns/domain/support-offer.policy.js';

const ADMIN = 9;
const now = new Date('2026-06-01T00:00:00Z');
const line = { quantity: 1, reason: 'defective', condition: null, refundAmountVnd: null, restockedAt: null } as const;
const returnWith = (props: Partial<IReturnProps> = {}) =>
  ReturnRequest.restore({
    id: 1,
    orderId: 1,
    customerUserId: 1,
    status: 'REQUESTED',
    customerNote: null,
    adminNote: null,
    receivedAt: null,
    processedAt: null,
    processedByUserId: null,
    resolutionVersion: 0,
    resolutionStatus: 'pending',
    resolutionTerms: null,
    isReplacementReserved: false,
    confirmedAt: now,
    confirmedByUserId: ADMIN,
    isOpenedByShop: false,
    evidenceRequest: null,
    createdAt: now,
    lines: [
      { id: 1, orderItemId: 1, ...line },
      { id: 2, orderItemId: 2, ...line },
    ],
    ...props,
  });
const shelfItem = {
  id: 5,
  stock: 2,
  isSellable: true,
  name: 'Shield',
  sku: 'S-1',
  imageUrl: '/s.webp',
  condition: 'new',
  scale: null,
  defects: [],
  includedAccessories: [],
  assemblyState: 'unassembled',
  boxCondition: null,
};
const terms = (more: Partial<ISupportTerms> = {}): ISupportTerms => ({
  outcome: 'repair',
  details: '-',
  refundVnd: 0,
  replacement: null,
  ...more,
});
const accepted = (more: Partial<ISupportTerms> = {}) => {
  const request = returnWith();
  request.offer(terms(more));
  request.answer('accepted');
  return request;
};

describe('the confirmation', () => {
  const fresh = () => returnWith({ confirmedAt: null, confirmedByUserId: null });
  const after = (hours: number) => new Date(now.getTime() + hours * 3_600_000);

  it('gives the complaint its code, and only then an offer or the goods can follow', () => {
    const request = fresh();
    expect([stageOf(request.props, now), codeOf(request.props)]).toEqual(['waiting', null]);
    expect(() => {
      request.offer(terms());
    }).toThrow('Confirm the complaint first');
    expect(() => {
      request.receive([], new Map(), null, ADMIN, now);
    }).toThrow('Confirm the complaint first');
    request.confirm(ADMIN, now);
    expect([stageOf(request.props, now), codeOf(request.props)]).toEqual(['confirmed', 'KN1']);
    expect(request.props).toMatchObject({ confirmedAt: now, confirmedByUserId: ADMIN, resolutionTerms: null });
    for (const again of [
      () => {
        request.confirm(ADMIN, now);
      },
      () => request.askForEvidence('-', now),
    ])
      expect(again).toThrow('confirmed already');
  });

  it('may wait a day for more evidence, and nobody rejects it meanwhile', () => {
    const request = fresh();
    expect(() => {
      request.takeEvidence(now);
    }).toThrow('did not ask');
    expect(request.askForEvidence('The box, please', now)).toEqual({ note: 'The box, please', dueAt: after(24) });
    expect(stageOf(request.props, after(24))).toBe('evidence');
    expect(() => {
      request.reject('-', ADMIN, after(24));
    }).toThrow('still has time');
    request.takeEvidence(after(24));
    expect(stageOf(request.props, after(24))).toBe('waiting');

    request.askForEvidence('Once more', now);
    expect(stageOf(request.props, after(25))).toBe('waiting');
    expect(() => {
      request.takeEvidence(after(25));
    }).toThrow('time to send more evidence is over');
    request.reject('Nothing to see', ADMIN, after(25));
    expect([stageOf(request.props, now), codeOf(request.props)]).toEqual(['rejected', null]);
  });

  it('needs no more evidence once the shop agrees', () => {
    const request = fresh();
    request.askForEvidence('The box, please', now);
    request.confirm(ADMIN, now);
    expect(request.props.evidenceRequest).toBeNull();
  });

  it('counts for cases from before it, by what the shop did then', () => {
    const before = { confirmedAt: null, confirmedByUserId: null };
    const stageAndCode = (props: Partial<IReturnProps>) => {
      const { props: old } = returnWith({ ...before, ...props });
      return [stageOf(old, now), codeOf(old)];
    };
    expect(stageAndCode({ resolutionVersion: 1, resolutionStatus: 'offered' })).toEqual(['offered', 'KN1']);
    expect(stageAndCode({ resolutionVersion: 1, resolutionStatus: 'rejected' })).toEqual(['revise', 'KN1']);
    expect(stageAndCode({ status: 'RECEIVED' })).toEqual(['confirmed', 'KN1']);
    expect(stageAndCode({ status: 'RECEIVED', resolutionStatus: null })).toEqual(['resolved', 'KN1']);
    expect(stageAndCode({ resolutionStatus: null })).toEqual(['waiting', null]);
  });
});

describe('the review', () => {
  const found = { condition: 'open_box', refundAmountVnd: 100 } as const;
  const caps = new Map([
    [1, 100],
    [2, 100],
  ]);

  it('says for every line what arrived', () => {
    const request = returnWith();
    const receive = (...findings: Parameters<ReturnRequest['receive']>[0][number][]) => {
      request.receive(findings, caps, null, ADMIN, now);
    };
    expect(() => {
      receive({ lineId: 1, ...found });
    }).toThrow('every line');
    expect(() => {
      receive({ lineId: 1, ...found }, { lineId: 3, ...found });
    }).toThrow('every line');
    expect(() => {
      receive({ lineId: 1, ...found }, { lineId: 2, ...found, refundAmountVnd: 101 });
    }).toThrow('At most 100');
    receive({ lineId: 1, ...found }, { lineId: 2, ...found });
    expect(request.props).toMatchObject({ status: 'RECEIVED', receivedAt: now, processedByUserId: ADMIN });
    expect(() => {
      request.reject('-', ADMIN, now);
    }).toThrow('already reviewed');
  });

  it('cannot reject what the shop promised', () => {
    const request = accepted();
    const reject = () => {
      request.reject('-', ADMIN, now);
    };
    expect(reject).toThrow('accepted an offer');
    // Nor what it has done already.
    request.resolve();
    expect(reject).toThrow('accepted an offer');
    expect(request.props).toMatchObject({ status: 'REQUESTED', resolutionStatus: 'resolved' });
  });
});

describe('the agreement', () => {
  it('goes from an offer over an answer to its end', () => {
    const request = returnWith();
    request.offer(terms());
    request.offer(terms({ details: 'better' }));
    expect(request.props).toMatchObject({ resolutionVersion: 2, resolutionStatus: 'offered' });
    expect(() => {
      request.assertVersion(1);
    }).toThrow('changed');
    expect(request.answer('rejected')).toMatchObject({ details: 'better' });
    expect(request.answer('rejected')).toBeNull();
    expect(() => request.answer('accepted')).toThrow('no open offer');
    expect(() => request.resolve()).toThrow('accept the offer first');
    request.offer(terms({ replacement: replacementFrom(shelfItem, 1) }));
    request.answer('accepted');
    expect(request.props.isReplacementReserved).toBe(true);
    expect(() => {
      request.offer(terms());
    }).toThrow('No other offer');
    request.resolve();
    expect(request.props.resolutionStatus).toBe('resolved');
    expect(() => request.resolve()).toThrow('accept the offer first');
  });

  it('is not possible for a rejected return', () => {
    expect(() => {
      returnWith({ status: 'REJECTED' }).offer(terms());
    }).toThrow('No other offer');
  });
});

describe('the shelf', () => {
  it('gets back only received goods that can be sold, once', () => {
    const received = (condition: 'new' | 'damaged') =>
      returnWith({ status: 'RECEIVED', lines: [{ id: 1, orderItemId: 1, ...line, condition }] });
    expect(() => returnWith().restock(1, now)).toThrow('not arrived');
    expect(() => received('damaged').restock(1, now)).toThrow('Damaged');
    expect(() => received('new').restock(2, now)).toThrow('not found');
    const request = received('new');
    expect(request.restock(1, now)).toMatchObject({ orderItemId: 1, quantity: 1 });
    expect(() => request.restock(1, now)).toThrow('already');
  });

  it('gives a replacement only as it was offered', () => {
    const offered = replacementFrom(shelfItem, 2);
    expect(offered).toMatchObject({ productId: 5, quantity: 2 });
    expect(offered).not.toHaveProperty('stock');
    expect(() => replacementFrom(shelfItem, 3)).toThrow('in stock');
    expect(() => replacementFrom({ ...shelfItem, isSellable: false }, 1)).toThrow('on sale');
    expect(() => replacementFrom(undefined, 1)).toThrow('on sale');
    expect(() => {
      assertSameReplacement(offered, shelfItem);
    }).not.toThrow();
    expect(() => {
      assertSameReplacement(offered, { ...shelfItem, defects: ['scratch'] });
    }).toThrow('changed');
  });
});
