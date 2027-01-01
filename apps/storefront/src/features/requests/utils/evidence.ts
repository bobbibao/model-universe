import type { paths } from '@mu/api-client';
import { ApiProblem, answerOf, visitorApi } from '@/lib/api/visitor-api';

type UploadPurpose = NonNullable<
  paths['/api/v1/uploads']['post']['requestBody']
>['content']['application/json']['purpose'];
/** The files a customer gives to the shop. */
export type EvidencePurpose = Exclude<UploadPurpose, 'buyback_inspection' | 'refund_transfer'>;

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
type EvidenceType = (typeof PHOTO_TYPES | typeof VIDEO_TYPES)[number];

const TAKES_VIDEO: ReadonlySet<EvidencePurpose> = new Set(['buyback', 'return', 'review', 'loyalty_claim']);

export const takesVideo = (purpose: EvidencePurpose): boolean => TAKES_VIDEO.has(purpose);

export const evidenceTypes = (purpose: EvidencePurpose): readonly EvidenceType[] =>
  takesVideo(purpose) ? [...VIDEO_TYPES, ...PHOTO_TYPES] : PHOTO_TYPES;

/** `null` for a file the shop does not take. */
export const evidenceTypeOf = (purpose: EvidencePurpose, { type }: File): EvidenceType | null =>
  evidenceTypes(purpose).find((taken) => taken === type) ?? null;

export const isVideo = (mimeType: string): boolean => mimeType.startsWith('video/');

/** Where the owner of a file, and the shop, read it. */
export const evidencePath = (id: number): string => `/api/v1/files/${String(id)}`;

export interface IEvidence {
  readonly id: number;
  readonly name: string;
  readonly mimeType: string;
}

/** A file somebody chose on this page. */
export interface IUploadedFile extends IEvidence {
  /** Shows a photo without loading it again; `null` for a video. */
  readonly previewUrl: string | null;
}

/** The file goes straight to the storage; the server then checks its content and keeps it for this customer. */
export const uploadEvidence = async (
  purpose: EvidencePurpose,
  file: File,
  mimeType: EvidenceType,
): Promise<IEvidence> => {
  const { uploadId, url, headers } = await answerOf(
    visitorApi().POST('/api/v1/uploads', { body: { purpose, mimeType, sizeBytes: file.size } }),
  );
  const stored = await fetch(url, { method: 'PUT', headers, body: file });
  if (!stored.ok) throw new ApiProblem(stored, undefined);
  const { id } = await answerOf(
    visitorApi().POST('/api/v1/uploads/{uploadId}/complete', {
      params: { path: { uploadId } },
      body: { purpose, originalName: file.name },
    }),
  );
  return { id, name: file.name, mimeType };
};
