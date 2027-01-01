import type { FilePurpose } from '../../domain/upload.policy.js';

/**
 * Where a browser puts a file before the server has looked at it. The key names the person and the purpose, so nobody
 * else can finish the upload. The bucket deletes what is left there after a day.
 */
export const incomingKey = (
  uploadId: string,
  { uploaderUserId, purpose }: { readonly uploaderUserId: number; readonly purpose: FilePurpose },
): string => `incoming/${uploaderUserId}/${purpose}/${uploadId}`;
