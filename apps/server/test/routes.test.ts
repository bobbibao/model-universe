import { Controller, Get, RequestMethod } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, ModulesContainer, NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { expect, it, vi } from 'vitest';
import { ACCESS_METADATA, Public } from '#platform/auth/access.decorator.js';
import { REQUEST_LIMIT_METADATA } from '#platform/http/request-limit.guard.js';

/** Nest's key for the path of a route handler. */
const PATH_METADATA = 'path';

const METHOD_METADATA = 'method';

const routesOf = (discovery: DiscoveryService) =>
  discovery.getControllers().flatMap(({ metatype }) => {
    if (typeof metatype !== 'function') return [];
    const prototype = metatype.prototype as Record<string, object>;
    return new MetadataScanner()
      .getAllMethodNames(prototype)
      .filter((name) => Reflect.hasMetadata(PATH_METADATA, prototype[name]!))
      .map((name) => {
        const handler = prototype[name]!;
        const access: unknown =
          Reflect.getMetadata(ACCESS_METADATA, handler) ?? Reflect.getMetadata(ACCESS_METADATA, metatype);
        return {
          name: `${metatype.name}.${name}`,
          access,
          isRead: Reflect.getMetadata(METHOD_METADATA, handler) === RequestMethod.GET,
          isLimited: Reflect.hasMetadata(REQUEST_LIMIT_METADATA, handler),
        };
      });
  });
const routesWithoutAccess = (discovery: DiscoveryService): string[] =>
  routesOf(discovery).flatMap(({ name, access }) => (access === undefined ? [name] : []));

/** Writes without a sign-in that nobody can repeat at will although they have no limit of their own. */
const GUARDED_OTHERWISE = [
  // Wrong passwords and codes are counted for each account and address.
  ...['AdminSessionController.signIn', 'AdminSessionController.beginSetup', 'AdminSessionController.confirmSetup'],
  ...['AdminSessionController.stepUp', 'SessionController.signIn'],
  // Ends the session of whoever asks.
  ...['AdminSessionController.signOut', 'SessionController.signOut'],
  // A signature or a token comes first.
  ...['AgentApiController.apply', 'AgentApiController.revert', 'BankConfirmationController.receive'],
  ...['PayosWebhookController.receive', 'SuperAiWebhookController.receive'],
  // They count for themselves: messages (of everybody, and of the applications of admins and of customers), questions, and reports that are dropped
  // without a word.
  ...[
    'McpController.handle',
    'McpController.handle',
    'McpController.handle',
    'AssistantController.chat',
    'ClientErrorsController.report',
  ],
];

it('finds a route without an access decorator', async () => {
  @Controller()
  class ExampleController {
    @Public()
    @Get('open')
    open() {
      return {};
    }

    @Get('forgotten')
    forgotten() {
      return {};
    }
  }
  const module = await Test.createTestingModule({
    controllers: [ExampleController],
  }).compile();
  expect(routesWithoutAccess(new DiscoveryService(module.get(ModulesContainer, { strict: false })))).toEqual([
    'ExampleController.forgotten',
  ]);
});

/** Loads the whole app, which takes long while other tests run beside it. */
const LOAD_TIMEOUT_MS = 90_000;

it(
  'gives every route of the api an access decorator, and every open write a limit',
  async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://unused');
    vi.stubEnv('REDIS_URL', 'redis://unused');
    vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
    const { AppModule } = await import('../src/app.module.js');
    // Preview mode creates no provider, so nothing connects.
    const app = await NestFactory.create(AppModule, { preview: true, logger: false });
    const discovery = new DiscoveryService(app.get(ModulesContainer, { strict: false }));
    expect(discovery.getControllers()).not.toEqual([]);
    expect(routesWithoutAccess(discovery)).toEqual([]);
    const openWrites = routesOf(discovery).filter(
      ({ access, isRead }) => (access === 'public' || access === 'optional') && !isRead,
    );
    expect(openWrites.flatMap(({ name, isLimited }) => (isLimited ? [] : [name])).sort()).toEqual(
      GUARDED_OTHERWISE.toSorted(),
    );
  },
  LOAD_TIMEOUT_MS,
);
