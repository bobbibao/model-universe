import { z } from 'zod';
import { PICTURE_TYPES, VIDEO_TYPES } from '../../domain/file-type.js';
import { FILE_PURPOSES } from '../../domain/upload.policy.js';

const purpose = z.enum(FILE_PURPOSES);
const mimeType = z.enum([...PICTURE_TYPES, ...VIDEO_TYPES]);
const isoTime = z.iso.datetime();

export const startUploadSchema = z.object({ purpose, mimeType, sizeBytes: z.int().min(1) });
export type StartUploadDto = z.output<typeof startUploadSchema>;

export const startedUploadResponseSchema = z.object({
  uploadId: z.uuid(),
  url: z.url().describe('Send the file there with PUT and exactly these headers.'),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoTime,
});

export const uploadIdSchema = z.uuid();
export const completeUploadSchema = z.object({ purpose, originalName: z.string().max(1000) });
export type CompleteUploadDto = z.output<typeof completeUploadSchema>;

export const privateFileResponseSchema = z.object({
  id: z.int(),
  purpose,
  recordId: z.int().nullable(),
  uploadedByUserId: z.int(),
  originalName: z.string(),
  mimeType,
  sizeBytes: z.int(),
  sha256: z.string(),
  createdAt: isoTime,
});
