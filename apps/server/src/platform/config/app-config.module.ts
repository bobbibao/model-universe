import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './env.schema.js';

/** `ConfigService<Env, true>` everywhere; `skipProcessEnv` keeps out what the schema does not declare. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, skipProcessEnv: true, validationSchema: envSchema }),
  ],
})
export class AppConfigModule {}
