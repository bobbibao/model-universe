import { Body, Controller, Post, VERSION_NEUTRAL } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { Public, SignedIn } from '#platform/auth/access.decorator.js';
import { createApiDocument } from '#platform/http/api-document.js';
import { configureHttpApp } from '#platform/http/configure-http-app.js';

const orderSchema = z.object({ quantity: z.int().min(1) });

@Controller('orders')
class OrdersController {
  @SignedIn()
  @Post()
  create(@Body({ schema: orderSchema }) order: z.infer<typeof orderSchema>) {
    return order;
  }
}

@Public()
@Controller({ path: 'provider/webhook', version: VERSION_NEUTRAL })
class WebhookController {
  @Post()
  receive() {
    return {};
  }
}

it('describes versions, bodies, errors and the session cookies', async () => {
  const module = await Test.createTestingModule({ controllers: [OrdersController, WebhookController] }).compile();
  const app = module.createNestApplication<NestExpressApplication>();
  configureHttpApp(app);
  const { paths, components } = createApiDocument(app);

  expect(Object.keys(paths)).toEqual(['/api/v1/orders', '/api/provider/webhook']);
  const order = paths['/api/v1/orders']?.post;
  expect(order).toMatchObject({
    security: [{ access_token: [] }, { '__Host-mu_admin': [] }],
    requestBody: { content: { 'application/json': { schema: { properties: { quantity: { type: 'integer' } } } } } },
  });
  expect(JSON.stringify(order?.responses.default)).toContain('#/components/schemas/ApiError');
  expect(components?.schemas).toHaveProperty('ApiError');
  // Explicitly public, not forgotten.
  expect(paths['/api/provider/webhook']?.post?.security).toEqual([{}]);
});
