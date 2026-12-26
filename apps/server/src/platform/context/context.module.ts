import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClsModule, ClsService } from 'nestjs-cls';
import { LoggerModule } from 'nestjs-pino';
import type { Env } from '../config/env.schema.js';
import { loggerOptions } from './logger-options.js';
import { requestIdOf } from './request-id.js';

/** The request id, from the HTTP request to every log line and, through the outbox, to the event handlers. */
@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true, generateId: true, idGenerator: requestIdOf },
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService, ClsService],
      useFactory: (config: ConfigService<Env, true>, cls: ClsService) => ({
        pinoHttp: loggerOptions(config.get('LOG_LEVEL', { infer: true }), cls),
      }),
    }),
  ],
})
export class ContextModule {}
