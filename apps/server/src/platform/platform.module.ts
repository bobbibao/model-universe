import { type DynamicModule, Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { DatabaseModule } from '#database/database.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AppConfigModule } from './config/app-config.module.js';
import { ContextModule } from './context/context.module.js';
import { EventsModule } from './events/events.module.js';
import { OwnApiModule } from './http/own-api.module.js';
import { RateLimitModule } from './http/rate-limit.module.js';
import { IdempotentRequestsModule } from './idempotency/idempotent-requests.module.js';

/** What every business module can count on, in both processes. */
@Module({})
export class PlatformModule {
  static register(options: { readonly hasRelay: boolean }): DynamicModule {
    return {
      module: PlatformModule,
      imports: [
        // First, so that its interceptor is the outermost one.
        IdempotentRequestsModule,
        AppConfigModule,
        ContextModule,
        CqrsModule.forRoot(),
        DatabaseModule,
        AuditModule,
        EventsModule.register(options),
        OwnApiModule,
        RateLimitModule,
      ],
    };
  }
}
