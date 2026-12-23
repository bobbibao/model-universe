import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeActorResolver, signedInAs } from '#test/support/fake-actor.resolver.js';
import { HttpModule } from '#platform/http/http.module.js';
import { Public, RequirePermission, SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { ACTOR_RESOLVER } from '#platform/auth/actor-resolver.interface.js';
import { AuthModule } from '#platform/auth/auth.module.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';

@Controller()
class RoutesController {
  @Public()
  @Get('public')
  open() {
    return {};
  }

  @SignedIn()
  @Get('signed-in')
  own(@CurrentActor() actor: IActor) {
    return actor;
  }

  @RequirePermission('payments:record')
  @Get('staff')
  staff() {
    return {};
  }

  @RequirePermission('refunds:manage')
  @Get('finance')
  finance() {
    return {};
  }

  @Get('forgotten')
  forgotten() {
    return {};
  }
}

const createApp = async (hasSessions: boolean) => {
  const builder = Test.createTestingModule({ imports: [HttpModule, AuthModule], controllers: [RoutesController] });
  if (hasSessions) builder.overrideProvider(ACTOR_RESOLVER).useClass(FakeActorResolver);
  const app = (await builder.compile()).createNestApplication<INestApplication<App>>();
  return app.init();
};

let app: INestApplication<App>;
beforeAll(async () => {
  app = await createApp(true);
});
afterAll(() => app.close());

const customer: IActor = { userId: 7, role: 'USER' };
const admin: IActor = { userId: 1, role: 'ADMIN' };

it.each<[string, IActor | null, number]>([
  ['public', null, 200],
  ['signed-in', null, 401],
  ['signed-in', customer, 200],
  ['staff', null, 401],
  ['staff', customer, 403],
  ['staff', admin, 200],
  ['finance', { userId: 8, role: 'STAFF', scopes: ['finance'] }, 403],
  ['finance', admin, 403],
  ['finance', { ...admin, scopes: ['compliance'] }, 403],
  ['finance', { ...admin, scopes: ['finance'] }, 200],
  ['forgotten', admin, 403],
])('/%s for %o answers %i', async (route, actor, status) => {
  const response = await request(app.getHttpServer())
    .get(`/${route}`)
    .set(actor ? signedInAs(actor) : {});
  expect(response.status).toBe(status);
});

it('tells an admin which scope is missing', async () => {
  const response = await request(app.getHttpServer()).get('/finance').set(signedInAs(admin));
  expect(response.body).toMatchObject({ code: 'forbidden', reason: 'FINANCE_SCOPE_REQUIRED' });
});

it('gives the handler the signed-in person', async () => {
  const response = await request(app.getHttpServer()).get('/signed-in').set(signedInAs(customer));
  expect(response.body).toEqual(customer);
});

it('signs nobody in until the identity module exists', async () => {
  const closed = await createApp(false);
  const response = await request(closed.getHttpServer()).get('/signed-in').set(signedInAs(admin));
  expect(response.status).toBe(401);
  await closed.close();
});
