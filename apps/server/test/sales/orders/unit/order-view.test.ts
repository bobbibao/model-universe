import { expect, it } from 'vitest';
import { toCustomerOrderView } from '#modules/sales/orders/application/queries/order.view.js';
import type { IOrderDetails } from '#modules/sales/orders/application/ports/order.reader.interface.js';
import { order } from '#test/fakes/order.js';

it('shows the customer the appointment, without the staff and their notes', () => {
  const requested = { address: '1 Lê Lợi', city: 'Đà Nẵng', date: '2026-12-08', slot: 'morning' };
  const appointment = {
    status: 'HANDED_OVER',
    requested,
    changeRequest: null,
    confirmedAddress: '1 Lê Lợi, Đà Nẵng',
    confirmedAt: '2026-12-08T03:00:00.000Z',
    handoverAt: '2026-12-08T03:20:00.000Z',
  };
  const meeting = {
    ...appointment,
    confirmedByUserId: 8,
    handoverByUserId: 9,
    history: [{ at: '2026-12-07T03:00:00.000Z', actorUserId: 8, action: 'confirmed', details: { note: 'Call first' } }],
  };
  const details = { meeting, benefitSnapshot: null } as unknown as IOrderDetails;
  expect(toCustomerOrderView({ order: order(), details }).meeting).toEqual({
    ...appointment,
    history: [{ at: '2026-12-07T03:00:00.000Z', action: 'confirmed' }],
  });
});
