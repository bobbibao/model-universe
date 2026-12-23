import type { StorageArea } from '#common/application/object-storage.interface.js';

interface IS3Bucket {
  readonly name: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

/** `null`: no storage is set up. */
export type S3Options = {
  readonly endpoint: string;
  /** The host in front of the public bucket, without a trailing slash. */
  readonly publicUrl: string;
  /** Each bucket has keys of its own. */
  readonly buckets: Readonly<Record<StorageArea, IS3Bucket>>;
} | null;

export const S3_OPTIONS = Symbol('S3_OPTIONS');
