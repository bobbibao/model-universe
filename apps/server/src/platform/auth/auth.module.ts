import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { OwnApiModule } from '../http/own-api.module.js';
import { AccessGuard } from './access.guard.js';

/** Guards every route. `identity` is the module that exports `ACTOR_RESOLVER`. */
@Module({})
export class AuthModule {
  static register(identity: Type): DynamicModule {
    return {
      module: AuthModule,
      imports: [identity, OwnApiModule],
      providers: [{ provide: APP_GUARD, useClass: AccessGuard }],
    };
  }
}
