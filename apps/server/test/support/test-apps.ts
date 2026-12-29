import type { ModuleMetadata } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule, type TestingModuleBuilder } from '@nestjs/testing';
import { ContractInterceptor } from './contract.interceptor.js';
import { FakeActorResolver } from './fake-actor.resolver.js';
import { prepareEnvironment } from './test-environment.js';

interface ITestAppOptions {
  /** Modules of the test besides the real ones. */
  readonly imports?: NonNullable<ModuleMetadata['imports']>;
  /** The session cookies of the identity module instead of `signedInAs()`. */
  readonly hasRealSessions?: boolean;
  /** Replaces providers with fakes: `(builder) => builder.overrideProvider(PAYMENT_PROVIDER).useValue(fake)`. */
  readonly override?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

/** The api process as `main.ts` builds it, on a free port, with `signedInAs()` instead of real sessions. */
export const startApi = async ({
  imports = [],
  hasRealSessions = false,
  override = (builder) => builder,
}: ITestAppOptions = {}) => {
  await prepareEnvironment();
  const { AppModule } = await import('../../src/app.module.js');
  const { ACTOR_RESOLVER } = await import('#platform/auth/actor-resolver.interface.js');
  const { ApiDocument } = await import('#platform/http/api-document.js');
  const { configureHttpApp } = await import('#platform/http/configure-http-app.js');
  const builder = Test.createTestingModule({ imports: [AppModule, ...imports] });
  if (!hasRealSessions) builder.overrideProvider(ACTOR_RESOLVER).useClass(FakeActorResolver);
  const module = await override(builder).compile();
  const app = module.createNestApplication<NestExpressApplication>();
  configureHttpApp(app);
  app.get(ApiDocument).describe(app);
  app.useGlobalInterceptors(new ContractInterceptor());
  await app.listen(0);
  return app;
};

/** The worker process on the same database and Redis database as `startApi()` in this test file. */
export const startWorker = async ({
  imports = [],
  override = (builder) => builder,
}: ITestAppOptions = {}): Promise<TestingModule> => {
  await prepareEnvironment();
  const { WorkerModule } = await import('../../src/worker.module.js');
  const module = await override(Test.createTestingModule({ imports: [WorkerModule, ...imports] })).compile();
  return module.init();
};
