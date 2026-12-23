import { Controller, Get } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, ModulesContainer, NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { expect, it, vi } from 'vitest';
import { ACCESS_METADATA, Public } from '#platform/auth/access.decorator.js';

/** Nest's key for the path of a route handler. */
const PATH_METADATA = 'path';

const routesWithoutAccess = (discovery: DiscoveryService): string[] =>
  discovery.getControllers().flatMap(({ metatype }) => {
    if (typeof metatype !== 'function') return [];
    const prototype = metatype.prototype as Record<string, object>;
    return new MetadataScanner()
      .getAllMethodNames(prototype)
      .filter((name) => Reflect.hasMetadata(PATH_METADATA, prototype[name]!))
      .filter((name) => !Reflect.hasMetadata(ACCESS_METADATA, prototype[name]!))
      .filter(() => !Reflect.hasMetadata(ACCESS_METADATA, metatype))
      .map((name) => `${metatype.name}.${name}`);
  });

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

/** Loading every module takes longer than any check here, and more with each module; as long as in the db tests. */
const LOAD_TIMEOUT_MS = 30_000;

it('gives every route of the api an access decorator', { timeout: LOAD_TIMEOUT_MS }, async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://unused');
  vi.stubEnv('REDIS_URL', 'redis://unused');
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  const { AppModule } = await import('../src/app.module.js');
  // Preview mode creates no provider, so nothing connects.
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  const discovery = new DiscoveryService(app.get(ModulesContainer, { strict: false }));
  expect(discovery.getControllers()).not.toEqual([]);
  expect(routesWithoutAccess(discovery)).toEqual([]);
});
