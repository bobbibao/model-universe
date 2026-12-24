import { ApiProblem, answerOf, visitorApi } from '@/lib/visitor-api';
import type { EvidenceType } from './return';

const purpose = 'return';

export interface IEvidence {
  readonly id: number;
  readonly name: string;
  readonly mimeType: string;
}

/** The file goes straight to the storage; the server then checks its content and keeps it for this customer. */
export const uploadEvidence = async (file: File, mimeType: EvidenceType): Promise<IEvidence> => {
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
