import { describe, expect, it } from 'vitest';
import type { IIncident } from '#common/application/incident-log.interface.js';
import { fingerprintOf, newReference, toDetails } from '#platform/audit/incident-facts.js';

const incident = (facts: Partial<IIncident> = {}) =>
  toDetails({ source: 'api', where: 'POST /api/v1/orders/42/payment', message: 'payOS answered 502', ...facts });

describe('what is kept of a failure', () => {
  it('has no email address, phone or account number', () => {
    const { message, detail } = incident({
      message: 'No account mai.tran@example.com, called +84 912 345 678',
      detail: 'at row 0912345678 (orders.ts:120:14)',
    });
    expect(message).toBe('No account [email], called [number]');
    expect(detail).toBe('at row [number] (orders.ts:120:14)');
  });

  it('is cut to a length somebody reads', () => {
    expect(incident({ message: 'x'.repeat(2_000) }).message).toHaveLength(600);
    expect(incident({ detail: 'x'.repeat(2_000) }).detail).toHaveLength(800);
  });
});

describe('the kind of a failure', () => {
  const kind = (facts?: Partial<IIncident>) => fingerprintOf(incident(facts));

  it('is the same whatever the order, the amount or the person', () => {
    expect(kind({ where: 'POST /api/v1/orders/7/payment', userId: 3, detail: 'other' })).toBe(kind());
    expect(kind({ message: 'payOS answered 504' })).toBe(kind());
  });

  it('differs by place, source, code and message', () => {
    const kinds = [
      kind(),
      kind({ where: 'POST /api/v1/orders/42/refund' }),
      kind({ source: 'browser' }),
      kind({ code: 'PAYOS_DOWN' }),
      kind({ message: 'payOS refused the order' }),
    ];
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});

it('makes references of 6 letters and digits nobody mistakes for another', () => {
  for (let index = 0; index < 100; index++) expect(newReference()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
});
