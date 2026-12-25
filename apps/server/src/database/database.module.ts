import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { SequelizeUnitOfWork } from './sequelize-unit-of-work.js';

/** Modules add their models with `SequelizeModule.forFeature()`; only migrations change the schema. */
@Global()
@Module({
  imports: [
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        dialect: 'postgres' as const,
        uri: config.get('DATABASE_URL', { infer: true }),
        pool: { max: config.get('DATABASE_POOL_MAX', { infer: true }) },
        // Compiling a report took PostgreSQL longer than running it: up to a second for 20 ms of work.
        dialectOptions: { options: '-c jit=off' },
        autoLoadModels: true,
        synchronize: false,
        logging: false,
      }),
    }),
  ],
  providers: [{ provide: UNIT_OF_WORK, useClass: SequelizeUnitOfWork }],
  exports: [UNIT_OF_WORK],
})
export class DatabaseModule {}
