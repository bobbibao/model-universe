import { type CanActivate, type ExecutionContext, StandardSchemaValidationPipe, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { providerTransaction } from '../../../../../test/fakes/fake-payment-gateway.js';
import { createPaymentsTestbed } from '../../../../../test/fakes/payments-testbed.js';

/** The access rules and error bodies are the platform's; here, everyone is the admin and customer with id 1. */
class SignedInAsOne implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<{ actor?: object }>().actor = { userId: 1, role: 'ADMIN' };
    return true;
  }
}

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
let app: NestExpressApplication;
beforeAll(async () => {
  bed = await createPaymentsTestbed(inject('databaseUrl'));
  app = bed.module.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalGuards(new SignedInAsOne());
  await app.init();
});
afterAll(() => app.close());
const http = () => request(app.getHttpServer());

it('takes a customer from the QR to the paid order', async () => {
  const id = await bed.orders.add();
  const { body: link } = await http().post(`/api/v1/orders/${id}/payment-link`).send({ locale: 'en' }).expect(200);
  const { providerOrderCode, returnUrl } = bed.gateway.created.at(-1)!;
  expect(returnUrl).toBe(`https://shop.test/en/thank-you?orderId=${id}&payment=return`);
  expect(link).toMatchObject({ amountVnd: 200_000, checkoutUrl: `https://pay.payos.vn/web/${providerOrderCode}` });

  const payment = {
    providerOrderCode,
    amountVnd: 200_000,
    transactions: [providerTransaction(`HTTP${Date.now()}`, 200_000)],
    verifiedBy: 'payos_webhook',
  };
  const webhook = (body: object) => http().post('/api/payments/payos/webhook').send(body).expect(200);
  expect((await webhook({ signature: 'valid', payment })).body).toEqual({ recorded: true });
  expect((await webhook({ signature: 'valid', payment: { ...payment, providerOrderCode: 123 } })).body).toEqual({
    recorded: false,
  });
  expect((await webhook({ signature: 'valid' })).body).toEqual({ recorded: false });

  const { body: status } = await http().get(`/api/v1/orders/${id}/payment`).expect(200);
  expect(status).toMatchObject({ paid: true, prepaidVnd: 200_000, link: null });
  await http()
    .post(`/api/v1/orders/${id}/payment/reconcile`)
    .expect(200, status as object);
});

it('lets an admin record verified money', async () => {
  const id = await bed.orders.add();
  const send = (body: object) => http().post(`/api/v1/admin/orders/${id}/prepayments`).send(body);
  const money = {
    kind: 'receipt',
    amountVnd: 200_000,
    externalReference: ` ft${Date.now()} `,
    reason: 'Bank statement',
    moneyVerified: true,
  };
  for (const wrong of [
    { moneyVerified: false },
    { amountVnd: 200_000.5 },
    { amountVnd: 0 },
    { externalReference: 'short' },
    { reason: ' ' },
    { kind: 'refund' },
  ])
    await send({ ...money, ...wrong }).expect(400);
  expect((await send(money).expect(200)).body).toMatchObject({ paid: true, prepaidVnd: 200_000 });
  await http().get('/api/v1/admin/orders/nonsense/payment').expect(400);
});

it('describes its routes and answers in OpenAPI', () => {
  const { paths } = SwaggerModule.createDocument(app, new DocumentBuilder().build());
  expect(Object.keys(paths).sort()).toEqual([
    '/api/payments/payos/webhook',
    '/api/v1/admin/orders/{orderId}/collection',
    '/api/v1/admin/orders/{orderId}/payment',
    '/api/v1/admin/orders/{orderId}/payment/reconcile',
    '/api/v1/admin/orders/{orderId}/prepayments',
    '/api/v1/orders/{orderId}/payment',
    '/api/v1/orders/{orderId}/payment-link',
    '/api/v1/orders/{orderId}/payment/reconcile',
  ]);
  expect(paths['/api/v1/orders/{orderId}/payment']?.get?.responses['200']).toHaveProperty(
    ['content', 'application/json', 'schema', 'properties', 'paymentDueAt'],
    expect.objectContaining({ type: 'string' }),
  );
});
