import type { FileType } from './file-type.js';
import type { FilePurpose } from './upload.policy.js';

/** A file only the server hands out. Other modules never learn where it is kept. */
export interface IPrivateFile {
  readonly id: number;
  readonly purpose: FilePurpose;
  /** The record it belongs to, such as a buyback request; `null` until its module attaches it. */
  readonly recordId: number | null;
  readonly uploadedByUserId: number;
  readonly originalName: string;
  readonly mimeType: FileType;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly createdAt: Date;
}

const MAX_NAME_LENGTH = 180;

/** The name a person gave the file, without folders and control characters. */
export const cleanName = (name: string): string =>
  (name.split(/[\\/]/).at(-1) ?? '')
    .replaceAll(/\p{Cc}/gu, '')
    .slice(0, MAX_NAME_LENGTH)
    .trim() || 'file';
