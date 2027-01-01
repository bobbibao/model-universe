import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '#platform/config/env.schema.js';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { S3_OPTIONS, type S3Options } from './s3-options.interface.js';
import { S3ObjectStorage } from './s3.object-storage.js';

@Module({
  providers: [
    { provide: OBJECT_STORAGE, useClass: S3ObjectStorage },
    {
      provide: S3_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): S3Options => {
        const get = (name: keyof Env) => config.get<string | undefined>(name);
        const endpoint = get('R2_ENDPOINT');
        const publicUrl = get('MEDIA_PUBLIC_URL');
        const bucket = (name: string | undefined, accessKeyId: string | undefined, secret: string | undefined) =>
          name && accessKeyId && secret ? { name, accessKeyId, secretAccessKey: secret } : null;
        const files = bucket(
          get('R2_PRIVATE_BUCKET'),
          get('R2_PRIVATE_ACCESS_KEY_ID'),
          get('R2_PRIVATE_SECRET_ACCESS_KEY'),
        );
        const media = bucket(
          get('R2_PUBLIC_BUCKET'),
          get('R2_PUBLIC_ACCESS_KEY_ID'),
          get('R2_PUBLIC_SECRET_ACCESS_KEY'),
        );
        return endpoint && publicUrl && files && media
          ? { endpoint, publicUrl, buckets: { private: files, public: media } }
          : null;
      },
    },
  ],
  exports: [OBJECT_STORAGE],
})
export class StorageModule {}
