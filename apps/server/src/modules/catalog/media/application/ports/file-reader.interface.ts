import type { FilePurpose } from '../../domain/upload.policy.js';

/** How the module that owns a record lets its customer read files somebody else uploaded for it. */
export interface IFileReader {
  readonly purpose: FilePurpose;
  canRead(recordId: number, userId: number): Promise<boolean>;
}
