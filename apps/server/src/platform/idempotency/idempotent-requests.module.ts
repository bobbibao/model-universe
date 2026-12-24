import { Global, Module } from '@nestjs/common';
import { IdempotencyModule } from '@nestjs/idempotency';
import type { IActorRequest } from '../auth/actor-request.interface.js';
import { PostgresIdempotencyStore } from './postgres-idempotency.store.js';

/**
 * `@Idempotent({ required: true })` on every money or stock write; a key belongs to the person who sent it. Public
 * routes share one set of keys, so they set their own `scope`.
 */
@Global()
@Module({
  imports: [
    IdempotencyModule.forRoot({
      scope: { http: (request: IActorRequest) => request.actor?.userId },
      // A refusal changed nothing: its key stays free, so a corrected form can be sent again.
      storeIf: (status) => status < 400,
    }),
  ],
  providers: [PostgresIdempotencyStore],
  exports: [PostgresIdempotencyStore],
})
export class IdempotentRequestsModule {}
