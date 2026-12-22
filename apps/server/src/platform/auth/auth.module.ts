import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard.js';
import { ACTOR_RESOLVER } from './actor-resolver.interface.js';
import { SignedOutActorResolver } from './signed-out.actor-resolver.js';

@Module({
  providers: [
    { provide: ACTOR_RESOLVER, useClass: SignedOutActorResolver },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class AuthModule {}
