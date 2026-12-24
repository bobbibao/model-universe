import type { operations } from '@mu/api-client';
import { ApiProblem } from './api-problem';
import { bodyOf } from './api-answer';
import { shopApi } from './shop-api';

type Purpose = operations['UploadController_start_v1']['requestBody']['content']['application/json']['purpose'];

const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PICTURE_ACCEPT = PICTURE_TYPES.join(',');

export const isPicture = ({ type }: File): boolean => PICTURE_TYPES.some((taken) => taken === type);

/** Sends a private picture straight to the storage; the server then checks it and answers with its id. */
export const uploadPrivatePicture = async (file: File, purpose: Purpose): Promise<number> => {
  const mimeType = PICTURE_TYPES.find((taken) => taken === file.type) ?? 'image/jpeg';
  const { uploadId, url, headers } = bodyOf(
    await shopApi.POST('/api/v1/uploads', { body: { purpose, mimeType, sizeBytes: file.size } }),
  );
  const stored = await fetch(url, { method: 'PUT', headers, body: file });
  if (!stored.ok) throw new ApiProblem(stored, undefined);
  const { id } = bodyOf(
    await shopApi.POST('/api/v1/uploads/{uploadId}/complete', {
      params: { path: { uploadId } },
      body: { purpose, originalName: file.name },
    }),
  );
  return id;
};
